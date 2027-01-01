---
paths:
    - 'src/common/aws/**'
    - 'src/common/storage/**'
    - 'src/common/firebase/**'
    - 'src/modules/health/indicators/**'
    - 'src/modules/health/use-cases/**'
---

# Provider adapters and health

- `StorageObjectService` and `AwsSesService` hold no uninitialized state, and their health indicators always probe the provider.
- An optional adapter (`FirebaseService`) with unset credentials logs one `warn` in `onModuleInit` and stays uninitialized (`isInitialized()`): each method warns and returns an empty result. Firebase set but broken fails boot. An optional integration's health indicator reports `down` with `'<Name> is not configured'` when unset.
- An adapter never checks reachability at boot. `FirebaseService` throws `FirebaseUnavailableException` when the `sendEachForMulticast` call of every chunk rejects.
- `StorageObjectService` maps every library error once, through `StorageErrorUtil`: a not-found that is the method's own answer becomes `null`, an invalid key `StorageKeyInvalidException`, a body whose length is not the declared one `StorageSizeInvalidException`, any other client fault `AppUnknownException`, and a server or network fault `StorageUnavailableException`. Each method returns an `IStorage*` shape (`src/common/storage/interfaces/`), a primitive, or `void`, never a library result, and no signature of the kit names a library type.
- `AwsSesService` maps every SDK error once, inside the kit: a not-found that is the method's own answer becomes its result (`null` or `false`), any other client fault (`Throttling`, `AccessDenied`, `InvalidClientTokenId`) `AppUnknownException`, and a server or network fault `AwsUnavailableException`. Each method returns an `IAwsSes*` shape (`src/common/aws/interfaces/`), a primitive, or `void`, never an SDK command output or its `$metadata`. A caller reads no SDK output field (`Status`, `MessageId`, `TemplatesMetadata`) and matches no SDK error.
- `/system/health/database` answers 503 while MongoDB, the cache Redis, or the queue is down, with the body its 200 carries; `/storage`, `/aws`, `/third-party`, and `/instance` answer 200. `HealthRedisIndicator` reports `down` while Redis is unreachable.
