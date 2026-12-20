# A feature's numeric policy lives in its flag's metadata, bounded by zod

A limit, an attempt budget, or a lock duration of one feature is a numeric sub-key of that feature's flag, which an operator changes at runtime, and the admin request schema bounds every value.

## Considered Options

- Config only: an operator changes a limit, an attempt budget, or a lock duration only through a deploy.
- A config key as the fallback for a missing number: one value would have two sources.
- A bound constant checked in the service: the metadata keys are unique across flags, so the request schema holds every bound.
- A reader that clamps: the stored value and the applied one differ, and the admin is not told.
