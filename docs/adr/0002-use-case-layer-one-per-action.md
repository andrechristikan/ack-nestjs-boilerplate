# One use case per action, its shared logic moved down into services

Each user- or job-facing action is one use case called by one entry point, and logic two use cases share over one module moves down into that module's service. Use cases kept in their feature give the cycle guarantee at the smallest blast.

## Considered Options

- Domains as orchestrators: a rules class that orchestrates other modules is a use case in disguise.
- Domain events for orchestration: in-memory events add a second, non-durable mechanism whose `suppressErrors` default swallows listener failures.
- Grouped multi-method use cases: a use case is one action called by one entry point.
- A separate `src/application/` tier: it gives the same cycle guarantee as use cases kept in their feature at a larger blast, moving the test hook's module mapping, the layout, the router, knip, and every spec mirror.
