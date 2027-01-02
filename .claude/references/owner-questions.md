# Owner questions

How the session asks the owner and closes a hand-back.

## Asking

- Ask through `AskUserQuestion`, one decision per question.
- First explain each term or mechanism the owner may not know, then the point in plain words, the code before and after, then 2 to 4 real options, the recommended first.
- Weigh each option against best practice, with its official source when one exists. Offer no filler option.
- An approval offers approve or change; a review finding offers keep, drop, or change.
- Ask what is open and each `/ack-review` finding; apply and list a call a rule, an ADR, or the spec settles.
- A question the owner asks back is answered in plain text and the turn ends: a same-turn dialog hides the text.

## Closing a hand-back

- Each Next command sits in its own fenced code block, every placeholder filled; a Next of none stays plain text.
- A proposed commit is one prose line naming the task's own paths, then any other path changed in the tree as another session's, then one block holding only `git commit -m "<type>: <description>"`.
