#!/usr/bin/env bash
# Jev, TypeSafe's decision model, answers yes-or-no questions (Nouls, worded in jev.json); this script holds every route.
# Run by the ack-* skills, never as a hook. Each mode prints one <jev_<mode>> block, its route on the first line:
#   decision <ticket> <decision.json>  { question, options, recommendation }: advisor. when Jev is sure the item is how to
#                                      build, else owner (<reason>).
#   guard <pin>                        code alone reads the pin's Files (schema, wire, cross, flow), Jev on or off: design. when
#                                      any is yes, else quick., or owner (<reason>) with no pin or no path in its Files.
#   phase <orchestration.md> <N>       the seven Nouls over the phase's table row: /ack-quick when every one is no, else /ack-design.
#   answer <ticket> <answer.json>      { question, answer }: apply. when no consumer-visible Noul is above no, else
#                                      owner (<flagged Nouls, unsure, or reason>).
#   eval                               sends each case of .claude/evals/jev.jsonl again with the current questions and model,
#                                      and prints its expected route, its new route, and the mismatch count, or off.; a
#                                      case whose call failed is counted apart and exits 1; it decides nothing.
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
import json, os, re, sys, urllib.error, urllib.request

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
    pin = read(args[0])
    if pin is None:
        return done("owner (no pin given).")
    m = re.search(r"^##[ \t]+Files[ \t]*$(.*?)(?=^##[ \t]|\Z)", pin, re.M | re.S)
    files = m.group(1) if m else "\n".join(b.group(0) for b in re.finditer(r"^([ \t]*)- Files\b.*(?:\n(?:[ \t]*\n)*\1[ \t]+\S.*)*", pin, re.M))
    if not re.search(r"`|\w[/.]\w", files):
        return done("owner (no Files in the pin).")
    paths = [p for p in re.findall(r"[^\s`]+", files) if not p.startswith("test/")]
    src = " ".join(paths)
    code = {
        "schema": "schema.prisma" in src,
        # The environment schema and a cache, pipeline, or snapshot schema are no transport shape.
        "wire": any(re.search(r"dtos/|\.dto\.ts", p) and not re.search(r"\.env\.dto\.ts|(cache|pipeline|snapshot)[\w-]*\.dto\.ts", p) for p in paths),
        # A glob, a brace, or nothing in place of a module's name stands for several.
        "cross": len(set(re.findall(r"src/modules/([\w-]+)", src))) > 1 or bool(re.search(r"src/modules/(?![\w-])", src)),
        "flow": bool(re.search(r"use-cases/|\.use-case\.ts", src)),
    }
    done("design." if any(code.values()) else "quick.", signals({k: "yes" if v else "no" for k, v in code.items()}))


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


def evaluate():
    if off:
        return done("off.")
    judges = {"decision": judge_decision, "phase": judge_phase, "answer": judge_answer}
    lines, missed, total, unavailable = [], {False: 0, True: 0}, {False: 0, True: 0}, 0
    for n, line in enumerate(open(os.path.join(root, ".claude/evals/jev.jsonl"), encoding="utf-8"), 1):
        case = json.loads(line)
        got = judges[case["mode"]](case["state"])
        miss = re.match(r"[^ (.]+", got[0]).group(0) != case["expected"]
        held = bool(case.get("held_out"))
        mark = " MISMATCH" if miss else ""
        if "unavailable: " in " ".join(got):
            unavailable += 1
            mark = " UNAVAILABLE"
        else:
            total[held] += 1
            missed[held] += miss
        lines.append(f"{n} {case['mode']}{' held-out' if held else ''}: expected {case['expected']}, got {' '.join(got)}{mark}")
    done(*lines, f"Mismatches: {missed[False]} of {total[False]} tuned, {missed[True]} of {total[True]} held out. Unavailable: {unavailable}.")
    sys.exit(1 if unavailable else 0)


modes = {"decision": decision, "guard": guard, "phase": phase, "answer": answer, "eval": evaluate}
modes.get(mode, lambda: print(f"usage: jev.sh {'|'.join(modes)} <file> [<file or phase>]", file=sys.stderr))()
PY
