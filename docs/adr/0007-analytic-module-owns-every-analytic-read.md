# Every analytic read lives in the analytic module

The analytic module reads every feature's models in its own repositories, read-only, the one exception to model ownership, and no other module has an analytic service or repository.

## Considered Options

- A per-module analytic service and repository: a metric is spread over fourteen modules, and a cross-collection pipeline has no owner.
- The root collection's module owning a cross-collection pipeline: the risk score would sit in the user module.
