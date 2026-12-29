# A new `reviewer` reads each ticket in `/ack-build`, and `/ack-review` runs the feature end to end

Each ticket is reviewed by a new agent before the next one starts, so no ticket is built on an unfixed defect of the one before it, at the price of a longer build. The boot, the routes, and the flows wait for `/ack-review`, because a route works only once every ticket it crosses is built.

## Considered Options

- One `reviewer` after the last ticket: a defect of an early ticket surfaces after the later ones are built on it.
- The boot at the end of `/ack-build`, with `/ack-review` optional: a skipped `/ack-review` leaves no one reading the flows across tickets.
- Every finding waiting for the owner: the next ticket builds on code not yet fixed.
- The whole unit suite on each ticket: the last ticket's run proves the same.
- The session running the gates and the boot: their output lands in the context every later call re-reads.
