# Each module owns its request context, passed per parameter, its row used whole

A module's guard loads its subject into that module's context, and every receiver takes the contexts as parameters and uses the row whole. The guard read the row on this request, so it is fresh, and a parameter holds in a job where a request store is empty.

## Considered Options

- Ids only from the context: every guarded request would read its row twice.
- The database for a displayed resource: the guard read the row on this request, so it is fresh.
- One context type family in the kit, passed whole: the kit must know every feature.
- One store object every guard merges into: the same feature knowledge in the kit, and one type holding every feature.
- An activity-log input shape each caller assembles: every caller repeats the same mapping.
- Services read the CLS store: the store is empty in a job, and the failure surfaces only at runtime.
- A job rebuilds the CLS store from its payload (`ClsService.run`): hidden state another job can forget to set.
- A context dropped from a receiver that reads none of its fields today: the receiver picks what it reads, and with every receiver taking the same contexts a later reader needs no new parameter at every call site.
- The full context in a job payload: a delayed or retried job decides on rows copied at request time.
- Identity on `request.user`: the request object would mix transport with authentication and authorization, which belong to the context.
