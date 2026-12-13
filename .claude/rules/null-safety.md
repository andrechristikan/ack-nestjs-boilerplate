# Strict null types

`tsconfig.json` runs `strict`, `exactOptionalPropertyTypes`, and `noUncheckedIndexedAccess`. Two rules carry the weight:

1. `undefined` is legal only at the input boundary, request DTO body and query DTO, and in the rows of the table below that write `?`. Every other layer speaks `null`.
2. Never write `field?: Type | null`: a caller cannot tell whether omitting the field and passing `null` mean the same thing. Pick one.

## Where each convention applies

| Layer | Convention |
| --- | --- |
| request or query DTO | `field?: Type`, except an update request DTO (Update and create) |
| response schema | `.optional()` when genuinely absent; `.nullable()` when present-or-null |
| module `I*` data shape | `field: Type \| null` |
| update shape (`I<Module>Update`) | `field: Type` for a required column; `field: Type \| null` for a nullable one, `null` clearing it |
| `I*` for a request lifecycle or an external spec (JWT, Prisma) | `field?: Type` |
| exception options, option bag | `field?: Type` |
| config interface (`src/configs/`) | `field: Type \| null` for an optional environment key, `field: Type` otherwise |
| service / use case / repository data param | `param: Type \| null` |
| filter param | `param: Type \| null`; an additive service-level filter may use `?` |
| Prisma return | `Type \| null` |

## The controller and the boundary

Pass the whole request DTO into the use case. Normalize `undefined → null` only when a service or use-case method takes a discrete `T | null` param and the DTO field is optional: `const field = dto.field ?? null`.

## Update and create

An update is a full replace; no field has an unchanged state, except a settings group's write-only field (below).

- The update request DTO requires every editable field; a nullable column takes `null` to clear it.
- A settings group's write-only field is the one optional field of an update, absent keeping its stored value (`http.md`, Controllers). The update shape carries its ciphertext column inside one object or `null`: the object `null` keeps the column, and the column `null` inside it clears it when the group's rule does (`aiEnabled: false`).
- The repository writes the values as given, `data: { name, description }` (`src/modules/workspace/repositories/workspace.repository.ts`), with no conditional spread on an update field except that object, spread when it is not `null`.
- A create shape (`I<Module>Create`) stores `null` as given.
- A conditional spread, `...(x !== null && { x })`, fills a Prisma `where` filter (`...(cursor !== null && { id: { gt: cursor } })`) and an internal write whose input is genuinely optional.

## Consequences

- Every public method on a controller, use case, service, or repository names its shape: an `I*` interface, a Prisma model, a primitive, or a DTO type. `Promise<unknown>` and `Record<string, unknown>` are not stand-ins for an owned payload; map a Prisma `groupBy` or aggregate into the named type inside the repository.
- `unknown` is a narrowing input only: a `catch` binding before a type guard, a third-party callback value before it is narrowed into a type we own, or a generic bound (`TArgs extends unknown[]` in `IAppUseCase`). `rawError` (`IAppBaseExceptionOptions`), the caught error an exception carries untouched, is the one `unknown` field; otherwise not a field on an `I*`, not a way to silence typecheck, and a return type only where a function hands back its own `unknown` input untouched: an error mapper returns an unmatched error as it came (`FileUploadErrorInterceptor.mapError`, `src/common/file/interceptors/file.upload-error.interceptor.ts`).
- A non-null assertion (`!`) is permitted only where the value is structurally guaranteed and the compiler cannot see it; `ConfigService.get` for a key `AppEnvSchema` requires is the canonical case (`email.noReplyAddress`). Anywhere else, handle the null.
- No `as` between two types we own to silence a mismatch; the mismatch is the finding. An `as` that narrows a value a third party hands in untyped is legitimate.
- No literal `undefined` in our own logic, in every tree: no `= undefined` or `T | undefined` on a signature we own; write `null`. `undefined` stays where it is a contract we do not own: a Prisma `where`, `data`, `select`, or `cursor` arg (`undefined` skips, `null` matches null), filled by a conditional spread; zod `.optional()`; and a third-party type, normalized with `?? null` where it enters our types.
- `||` is boolean logic only, on a non-nullable operand too, and `??` never replaces it on a boolean operand: `a ?? b` with `a` false answers `false`. Where `''` or `0` must also fall back, write the comparison (`name === '' ? fallback : name`).
