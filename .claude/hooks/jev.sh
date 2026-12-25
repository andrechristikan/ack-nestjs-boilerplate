#!/usr/bin/env bash
# Jev, TypeSafe's decision model, answers yes-or-no questions (Nouls, worded in jev.json); this script holds every route.
# Run by the ack-* skills, never as a hook. Each mode prints one <jev_<mode>> block, its route on the first line:
#   decision <ticket> <decision.json>  { question, options, recommendation }: advisor. when Jev is sure the item is how to
#                                      build, else owner (<reason>).
#   guard <pin>                        code reads the pin's Files (schema, wire, cross) first: any yes prints design. with no
#                                      Jev call; else Jev the flow Nouls over the pin: quick., design., or owner (<reason>).
#   phase <orchestration.md> <N>       the seven Nouls over the phase's table row: /ack-quick when every one is no, else /ack-design.
#   answer <ticket> <answer.json>      { question, answer }: apply. when no consumer-visible Noul is above no, else
#                                      owner (<flagged Nouls, unsure, or reason>).
#   claims <document> <compare>        pairs each claim with its candidate hunks of git diff <compare> and prints
#                                      unsupported: <claim> for each claim no hunk shows, or every claim supported.; else off.
#                                      or unavailable (<reason>).
#   eval                               sends each case of .claude/evals/jev.jsonl again with the current questions and model,
#                                      and prints its expected route, its new route, and the mismatch count, or off.; it
#                                      decides nothing.
# A failed call is never an answer: it routes like off. Each call that sends a request, eval aside, appends one JSON line
# to jev.jsonl in the folder of the file it reads. TYPESAFE_API_KEY and JEV_ROUTER_ENABLED come from the environment, else
# from the root .env.harness (NAME=value lines, the owner's, gitignored); without the key or with JEV_ROUTER_ENABLED=false,
# Jev is off.
set -uo pipefail

root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
harness_env="$root/.env.harness"
from_harness() {
    [ -f "$harness_env" ] || return 0
    sed -n "s/^$1=//p" "$harness_env" | tail -n 1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"
}
: "${TYPESAFE_API_KEY:=$(from_harness TYPESAFE_API_KEY)}"
: "${JEV_ROUTER_ENABLED:=$(from_harness JEV_ROUTER_ENABLED)}"
export TYPESAFE_API_KEY

state=on
[ -n "${TYPESAFE_API_KEY:-}" ] || state=off
[ "${JEV_ROUTER_ENABLED:-true}" = "false" ] && state=off

config="$root/.claude/hooks/jev.json"
[ -f "$config" ] || exit 0

JEV_STATE="$state" JEV_CONFIG="$config" JEV_ROOT="$root" python3 - "$@" <<'PY'
import json, os, re, subprocess, sys, urllib.error, urllib.request

cfg = json.load(open(os.environ["JEV_CONFIG"]))
yes, no = cfg["thresholds"]["yes"], cfg["thresholds"]["no"]
root = os.environ["JEV_ROOT"]
off = os.environ["JEV_STATE"] == "off"
debug = os.environ.get("JEV_ROUTER_DEBUG") == "1"
mode, args = (sys.argv[1:2] or [""])[0], sys.argv[2:] + ["", ""]
sent, log_dir = [], None


def read(path, log=False):
    """The file's text, or None; the file a mode reads with log=True names the folder of jev.jsonl."""
    global log_dir
    if path and not os.path.isfile(path):
        path = os.path.join(root, path)
    if not path or not os.path.isfile(path):
        return None
    if log:
        log_dir = os.path.dirname(os.path.abspath(path))
    return open(path, encoding="utf-8").read()


def read_json(path, keys):
    try:
        data = json.loads(read(path, log=True) or "")
        return data if all(k in data for k in keys) else None
    except (ValueError, TypeError):
        return None


def ask(state, questions):
    """One Jev request over the repository and state: {key: noul}, or the failure reason as a string."""
    if off:
        return "off"
    state = {"repository": cfg["repository"], **state}
    body = {"model": cfg["model"], "state": state, "questions": questions}
    entry = {"state": state, "questions": questions}
    sent.append(entry)
    endpoint = os.environ.get("TYPESAFE_ENDPOINT", "https://api.typesafe.ai").rstrip("/") + "/v1/systemone"
    req = urllib.request.Request(endpoint, data=json.dumps(body).encode(), headers={
        "Authorization": f"Bearer {os.environ['TYPESAFE_API_KEY']}",
        "Content-Type": "application/json",
    })
    if debug:
        print(json.dumps(body, indent=2), file=sys.stderr)
    try:
        with urllib.request.urlopen(req, timeout=cfg["timeout_seconds"]) as res:
            entry["answers"] = json.load(res)["answers"]
        if debug:
            print(json.dumps(entry["answers"], indent=2), file=sys.stderr)
        return {k: float(entry["answers"][k]["noul"]) for k in questions}
    except urllib.error.HTTPError as e:
        entry["error"] = f"HTTP {e.code}"
    except Exception as e:
        entry["error"] = type(e).__name__
    return entry["error"]


def done(*lines):
    print(f"<jev_{mode}>\n" + "\n".join(lines) + f"\n</jev_{mode}>")
    if log_dir and sent:
        line = {"mode": mode, "model": cfg["model"], "requests": sent, "printed": list(lines)}
        with open(os.path.join(log_dir, "jev.jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps(line) + "\n")


def signals(s):
    return "Signals: " + " ".join(f"{k}={v:.2f}" if isinstance(v, float) else f"{k}={v}" for k, v in s.items()) + "."


def decision():
    ticket, item = read(args[0]), read_json(args[1], ("question", "options", "recommendation"))
    if off:
        return done("owner (off).")
    if ticket is None or item is None:
        return done("owner (no question given).")
    done(*judge_decision({"ticket": ticket, **{k: item[k] for k in ("question", "options", "recommendation")}}))


def judge_decision(state):
    s = ask(state, cfg["decision_questions"])
    if isinstance(s, str):
        return [f"owner (unavailable: {s})."]
    if s["build"] > yes and s["product"] < no:
        route = "advisor."
    elif s["product"] > yes and s["build"] < no:
        route = "owner."
    else:
        route = "owner (unsure)."
    return [route, signals(s)]


def guard():
    pin = read(args[0], log=True)
    if pin is None:
        return done("owner (no pin given).")
    done(*judge_guard({"change": pin}))


def judge_guard(state):
    pin = state["change"]
    m = re.search(r"^##[ \t]+Files[ \t]*$(.*?)(?=^##[ \t]|\Z)", pin, re.M | re.S)
    files = m.group(1) if m else "\n".join(b.group(0) for b in re.finditer(r"^([ \t]*)- Files\b.*(?:\n\1[ \t]+\S.*)*", pin, re.M))
    if not files:
        return ["owner (no Files in the pin)."]
    code = {
        "schema": "prisma/schema.prisma" in files,
        "wire": bool(re.search(r"\.(request|response)\.dto\.ts", files)),
        "cross": len(set(re.findall(r"src/modules/([\w-]+)/", files))) > 1,
    }
    code = {k: "yes" if v else "no" for k, v in code.items()}
    if "yes" in code.values():
        return ["design.", signals(code)]
    if off:
        return ["owner (off)."]
    s = ask(state, cfg["flow_questions"])
    if isinstance(s, str):
        return [f"owner (unavailable: {s}).", signals(code)]
    if all(v < no for v in s.values()):
        route = "quick."
    else:
        route = "design." if any(v > yes for v in s.values()) else "owner (unsure)."
    return [route, signals({**code, **s})]


def phase():
    text = read(args[0], log=True)
    if off:
        return done("/ack-design", "Reason: off.")
    n = re.escape(args[1])
    row = next((l for l in (text or "").splitlines() if re.match(rf"\|\s*(?:p|phase\s*)?{n}\s*\|", l, re.I)), None)
    if row is None:
        return done("/ack-design", f"Reason: no row for phase {args[1]}.")
    done(*judge_phase({"change": row}))


def judge_phase(state):
    s = ask(state, {**cfg["phase_questions"], **cfg["flow_questions"]})
    if isinstance(s, str):
        return ["/ack-design", f"Reason: unavailable: {s}."]
    return ["/ack-quick" if all(v < no for v in s.values()) else "/ack-design", signals(s)]


def answer():
    ticket, item = read(args[0]), read_json(args[1], ("question", "answer"))
    if off:
        return done("owner (off).")
    if ticket is None or item is None:
        return done("owner (no answer given).")
    done(*judge_answer({"ticket": ticket, "question": item["question"], "answer": item["answer"]}))


def judge_answer(state):
    s = ask(state, cfg["answer_questions"])
    if isinstance(s, str):
        return [f"owner (unavailable: {s})."]
    flagged = [k for k, v in s.items() if v > yes]
    if flagged:
        route = f"owner ({', '.join(flagged)})."
    else:
        route = "apply." if all(v < no for v in s.values()) else "owner (unsure)."
    return [route, signals(s)]


# A section the diff cannot show: an issue link, the template's checkboxes, the test runs, the scope left out.
UNCLAIMED = {"related issue", "type of change", "module(s)", "out of scope", "how has this been tested?", "tests",
             "how to run", "checklist", "upgrade notes"}
STOP = {"that", "this", "with", "from", "each", "every", "when", "then", "have", "into", "only", "stays", "which", "their",
        "also", "does", "none", "after", "before", "they", "them", "more", "than", "other", "under", "over", "keeps",
        "pull", "request", "change", "changes", "gets"}


def words(text):
    return {w.lower() for w in re.findall(r"[A-Za-z][A-Za-z0-9]{3,}", text)} - STOP


def split_claims(doc):
    claims, skip, fence = [], False, False
    for line in re.sub(r"<!--.*?-->", "", doc, flags=re.S).splitlines():
        if line.lstrip().startswith("```"):
            fence = not fence
        if fence or line.lstrip().startswith("```"):
            continue
        heading = re.match(r"#+\s+(.*)", line)
        if heading:
            skip = heading.group(1).strip().lower() in UNCLAIMED
            continue
        if skip or re.match(r"\s*[-*]\s+\[[ xX]\]", line) or re.match(r"\s*\|?[\s:|-]+\|?\s*$", line):
            continue
        body = re.sub(r"^\s*(?:[-*+]|\d+\.)\s+", "", line).strip()
        # A sentence naming an issue or a pull request (#703) states history, which no hunk shows.
        claims += [c for c in re.split(r"(?<=[.!?])\s+(?=[A-Z`@#(])", body) if len(c.split()) >= 4 and not re.search(r"#\d", c)]
    return claims


def split_hunks(diff):
    hunks, path = [], ""
    for part in re.split(r"^(?=diff --git |@@ )", diff, flags=re.M):
        if part.startswith("diff --git "):
            path = part.split("\n", 1)[0].split(" b/", 1)[-1]
        elif part.startswith("@@ "):
            hunks.append(f"{path}\n{part[:2500]}")
    return hunks


def claims():
    doc = read(args[0], log=True)
    if off:
        return done("off.")
    if doc is None or not args[1] or args[1].startswith("-"):
        return done("unavailable (no document or compare ref given).")
    diff = subprocess.run(["git", "diff", args[1]], cwd=root, capture_output=True, text=True)
    if diff.returncode:
        return done(f"unavailable (git diff {args[1]} failed).")
    if ".." not in args[1]:
        # git diff <ref> omits untracked files, which a single-ref description counts as uncommitted work.
        new = subprocess.run(["git", "ls-files", "-z", "--others", "--exclude-standard"], cwd=root, capture_output=True, text=True)
        for p in filter(None, new.stdout.split("\0")):
            diff.stdout += subprocess.run(["git", "diff", "--no-index", "--", "/dev/null", p], cwd=root, capture_output=True, text=True).stdout
    # A hunk scores on its path and changed lines; a markdown hunk restates prose, so it takes one of the three seats.
    hunks = [(h, words("\n".join(l for l in h.splitlines() if l[:1] in "+-") + h.split("\n", 1)[0]), h.split("\n", 1)[0].endswith(".md"))
             for h in split_hunks(diff.stdout)]
    unsupported = []
    for claim in split_claims(doc):
        code = {w for span in re.findall(r"`([^`]+)`", claim) for w in words(span)}
        scored = sorted(((sum(2 if w in code else 1 for w in words(claim) & hw), h, md) for h, hw, md in hunks), key=lambda x: -x[0])
        candidates = [h for score, h, md in scored if score >= 2 and not md][:2] + [h for score, h, md in scored if score >= 2 and md][:1]
        route = judge_claim({"claim": claim, **{f"hunk_{i}": h for i, h in enumerate(candidates, 1)}})[0]
        if route.startswith("unavailable"):
            return done(route)
        if route == "unsupported.":
            unsupported.append(claim)
    done(*([f"unsupported: {c}" for c in unsupported] or ["every claim supported."]))


def judge_claim(state):
    names = [k for k in state if k.startswith("hunk_")]
    if not names:
        return ["unsupported."]
    q = cfg["claim_question"]
    s = ask(state, {n: {**q, "instructions": q["instructions"].format(hunk=n)} for n in names})
    if isinstance(s, str):
        return [f"unavailable ({s})."]
    return ["supported." if any(v > yes for v in s.values()) else "unsupported.", signals(s)]


def evaluate():
    if off:
        return done("off.")
    judges = {"decision": judge_decision, "guard": judge_guard, "phase": judge_phase, "answer": judge_answer, "claims": judge_claim}
    lines, missed, total = [], {False: 0, True: 0}, {False: 0, True: 0}
    for n, line in enumerate(open(os.path.join(root, ".claude/evals/jev.jsonl"), encoding="utf-8"), 1):
        case = json.loads(line)
        got = judges[case["mode"]](case["state"])
        miss = re.match(r"[^ (.]+", got[0]).group(0) != case["expected"]
        held = bool(case.get("held_out"))
        total[held] += 1
        missed[held] += miss
        lines.append(f"{n} {case['mode']}{' held-out' if held else ''}: expected {case['expected']}, got {' '.join(got)}{' MISMATCH' if miss else ''}")
    done(*lines, f"Mismatches: {missed[False]} of {total[False]} tuned, {missed[True]} of {total[True]} held out.")


modes = {"decision": decision, "guard": guard, "phase": phase, "answer": answer, "claims": claims, "eval": evaluate}
modes.get(mode, lambda: print(f"usage: jev.sh {'|'.join(modes)} <file> [<file or ref>]", file=sys.stderr))()
PY
