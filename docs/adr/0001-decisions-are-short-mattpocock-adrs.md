# Decisions are short numbered ADRs, written for a choice that passes the bar or on the owner's word

A choice that is hard to reverse, surprising without context, and the result of a real trade-off is one numbered file in `docs/adr/`, and a choice that fails a test gets one when the owner asks. The rule that owns the concept states the choice, and each rejected option the chosen sentence does not already make wrong is a prohibition there; the ADR keeps the reasons. A changed decision gets a new ADR, and the old one is deleted.

## Considered Options

- One file per scope with reasons only: reading one choice loaded a whole topic, and most of its 268 entries were easy to reverse or restated a rule's own sentence.
- Every entry one ADR: most entries fail the bar.
- The topic files kept under `docs/adr/`: not the shape the engineering skills read.
- A superseded record kept and marked: an agent reads a stale choice as live.
