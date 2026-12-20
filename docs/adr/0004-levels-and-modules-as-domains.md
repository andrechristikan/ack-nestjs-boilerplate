# Modules sit on ordered levels, and a module is a domain

A level imports only the levels below it (the kit, the `@Global()` feature modules, every other feature module, then use cases, controllers, and processors), a queue class aside, and a service injects no service of a module on its own level: what two modules do together is a use case's sequence, sequenced by each use case. Another module's util logic a service needs is a method of the owner's service on a lower level, else a value its use case passes in. Only a repository queries the database client, and the kit imports no feature code or type.

## Considered Options

- A dependency order ranking every feature module, a service injecting any module below it: every new module renegotiates the list, and a service reaching a sibling's service couples two domains below the use case.
- A side effect reached through the owning module's service: the caller then injects a sibling's service; the queue class is the module's side-effect entry.
- A feature util exported to another module's service: the util's rule then changes under a caller its module does not own.
- Two-factor kept in `user` and `auth`: the pieces in `auth` had no caller there, and one factor's logic sat in two modules.
- A `@Global()` module's service injecting another `@Global()` module's service: two domains of one level then couple below the use case.
- No service injecting any other module's service, a lower level included: a shared piece then has no lower service to move down into.
- A shared sequence in one participating module's service: it puts another domain's subject into that module's service, `WorkspaceService` creating users.
- A module's statements copied per use case: logic left unshared becomes duplicated code.
- A shared use case: a use case calling another use case brings the private-helper problem back one layer up.
- The service of the module that owns the subject calling the other module's `*InTx`: a service then reaches a module on its own level, and two domains are coupled below the use case.
- The use case always passing another module's util value in: every use case repeats a step a lower module's service, which the service may inject, already holds.
- The util logic moved into `src/common/` (`AuthPasswordUtil` in the kit): it is auth-specific, and the kit takes only a module-agnostic concept with three callers or more.
- `databaseService.client` in a service or use case: outside `withTransaction` every statement belongs to the repository that owns the model.
- `import type` from a feature into the kit: the kit still changes with a feature's shape.
- Kit-owned copies a feature extends (`IUser extends IRequestUser`): the kit then holds feature shapes.
- A generic bound at every call site: every annotation repeats one binding.
