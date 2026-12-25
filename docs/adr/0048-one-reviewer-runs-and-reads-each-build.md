# One `reviewer` runs and reads a build, dispatched by `/ack-build`

One `reviewer` dispatch runs the gates and the boot of a build and then reads it against the spec and the rules.

## Considered Options

- Named depths: three labels for three call sites of one job.
- The session running the gates and the boot: their output lands in the context every later call re-reads.
- A run-only dispatch in the build and a read-only one in the review: two agents orient on the same diff.
