---
title: Status Code Guide
description: Allocate a status code, write the typed exception, add its message in every language, throw it from a service, and remove one.
---

# Status Code Guide

Add a typed error to a module, or remove one, when you change which failures a flow reports. The steps are easier to follow once you know how an exception becomes a response.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
    - [Add a status code](#add-a-status-code)
    - [Remove a status code](#remove-a-status-code)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Error Handling][ref-doc-concept-error-handling]: how an exception becomes a response
- [Status Codes Reference][ref-doc-reference-status-codes]: every block and member
- [I18n][ref-doc-concept-i18n]: how the message path resolves
- [I18n Guide][ref-doc-guide-i18n]: the message files in detail
- [Dependencies][ref-doc-dependencies]: the unavailable and not-configured exceptions that already exist

## Prerequisites

- To add a code: the failure is a request failure with its own meaning. A failure that no client acts on takes an existing member.
- To add a code: the module that owns the failed subject. A missing workspace is a `workspace` exception wherever the check runs, and no other module allocates a code for it.
- A checkout where `pnpm typecheck` passes.

## Steps

### Add a status code

1. Scan the registry before you allocate. The enum files are the source of every code, and the command prints the lowest and highest member of each owner:

    ```bash
    find src -name '*.status-code.enum.ts' | sort | while read -r f; do
      echo "== $f"
      grep -oE '= [0-9]+' "$f" | tr -d '= ' | sort -n | sed -n '1p;$p'
    done
    ```

2. Look for a member that already means what you need in the enum of the owner, reuse it, and go to step 8. Add a member only when nothing fits.
3. Name the failure by its descriptor. The descriptor is kebab-case in the exception file name (`role.has-policies.exception.ts`) and camelCase in the enum member (`hasPolicies`) and in the message key (`role.error.hasPolicies`). Add the member at the end of the owner's block, at the next number, with no gap (`src/modules/role/enums/role.status-code.enum.ts`):

    ```typescript
    export enum EnumRoleStatusCodeError {
        notFound = 50500,
        // ...
        hasPolicies = 50507,
    }
    ```

    - A block holds a hundred codes, so check that the next number stays inside it. When it does not, the block is full and takes no member: reuse a member that fits, or raise it with the maintainers, because an owner holds one block only.
    - A module with no enum yet takes the lowest free hundred from `50000` up, one that no owner's range from the step 1 scan touches, and creates `src/modules/<module>/enums/<module>.status-code.enum.ts` with its first member at the base. The Block map of [Status Codes Reference][ref-doc-reference-status-codes] names the lowest free hundred.

4. Create `src/modules/<module>/exceptions/<module>.<descriptor>.exception.ts` with one class that extends `AppBaseException`. The `module` field is the module name in camelCase, so `api-key` is `apiKey`. The `statusCodeKey` is the reverse lookup of the same member (`src/modules/role/exceptions/role.has-policies.exception.ts`):

    ```typescript
    export class RoleHasPoliciesException extends AppBaseException {
        readonly module = 'role';
        readonly statusCode = EnumRoleStatusCodeError.hasPolicies;
        readonly statusCodeKey = EnumRoleStatusCodeError[this.statusCode];
        readonly httpStatus = HttpStatus.BAD_REQUEST;

        constructor() {
            super('role.error.hasPolicies');
        }
    }
    ```

5. Choose the `httpStatus`. A new exception takes one of these statuses, each used as the existing exceptions use it:
    - 400 for a request the application understood that breaks a business rule or conflicts with the subject's state, such as a role that still holds policies.
    - 401 for an identity that is missing, invalid, or expired.
    - 403 for a caller who is known and not allowed.
    - 404 for a subject that does not exist.
    - 409 for a request that collides with existing data, such as a name that is already taken.
    - 413, 415, and 429 for a payload over its limit, a media type the route refuses, and a limit reached, as `UserPhotoContentInvalidException` (415) and `UserReauthenticationOtpResendLimitException` (429) do.
    - 422 for request validation, pagination, file refusals, and a storage size or multipart refusal. Only the request, pagination, file, and storage kits use it.
    - 500, 501, and 503 each keep one meaning, and a new exception, a feature module's included, takes one only for that meaning: 500 for an unknown error or a bug the code detects, 503 for an unreachable dependency, and 501 for a request that needs an optional integration whose credentials are unset ([Dependencies][ref-doc-dependencies]). Every other failure takes a 4xx from the list above.
6. Add the message under `error.<descriptor>` in `src/languages/<language>/<module>.json`, in every language directory. The file name is the module name in camelCase, so `term-policy` is `termPolicy.json`, and a module with no language file yet gets a new one holding `{ "error": { ... } }`. The path in `super(...)` is `<module>.error.<descriptor>`. A generic transport failure reuses an `http.*` path. These are the last two members of the `error` object in `src/languages/en/role.json`:

    ```json
    "immutable": "This role is protected. You can't delete it or change its type.",
    "hasPolicies": "This role still has policies. Remove them before you change its type to user."
    ```

    - The reader of a request message is the end user. Write it in the second person, saying what happened and what to do next, in one or two sentences. A queue message keeps its internal voice.

7. For a message with a placeholder, take named constructor parameters and map them to `messageProperties`. The `{period}` of the message `Choose a password you haven't used in the last {period} days.` is filled this way (`src/modules/password-history/exceptions/password-history.must-new.exception.ts`):

    ```typescript
    constructor(readonly period: number) {
        super('passwordHistory.error.mustNew', {
            messageProperties: { period },
        });
    }
    ```

8. Throw the exception where the check runs: `throw new RoleHasPoliciesException();`. The exception belongs to the subject that failed, so a service or a use case of another module that finds a missing workspace throws `WorkspaceNotFoundException` and allocates no code of its own. Throw a typed exception only, never a NestJS `HttpException` or an `Error`. In a `catch`, rethrow an `AppBaseException` as it is and wrap any other error in `new AppUnknownException(error)`, so the cause rides in `rawError`. This is the check that throws it, after `dropsToUser` is computed (`src/modules/role/services/role.service.ts`):

    ```typescript
    if (dropsToUser && role._count.policies > 0) {
        throw new RoleHasPoliciesException();
    }
    ```

9. Add a case for the check that throws the exception to the spec of the service or use case that runs it. Add a unit spec for the class in `test/unit/modules/<module>/exceptions/<module>.<descriptor>.exception.spec.ts`. It asserts that the exception extends `AppBaseException` and carries the `module`, `statusCode`, `statusCodeKey`, `httpStatus`, and `messagePath` (`test/unit/modules/role/exceptions/role.has-policies.exception.spec.ts`):

    ```typescript
    describe('RoleHasPoliciesException', () => {
        describe('constructor', () => {
            it('declares the role module contract for a role holding policies', () => {
                const exception = new RoleHasPoliciesException();

                expect(exception).toBeInstanceOf(AppBaseException);
                expect(exception).toMatchObject({
                    module: 'role',
                    statusCode: EnumRoleStatusCodeError.hasPolicies,
                    statusCodeKey:
                        EnumRoleStatusCodeError[
                            EnumRoleStatusCodeError.hasPolicies
                        ],
                    httpStatus: HttpStatus.BAD_REQUEST,
                    messagePath: 'role.error.hasPolicies',
                });
            });
        });
    });
    ```

10. Add the member to the module table of [Status Codes Reference][ref-doc-reference-status-codes], and update the `Range` and `Members` of its row in the Block map. For a module with no block yet, add its row to the Block map and a module table of its own, and correct the free hundreds listed under the Block map.

### Remove a status code

1. Delete the enum member, its exception class, the spec of that class, every `throw` of the class, and the spec cases that expect it. `pnpm typecheck` covers `src/` and `test/`, so it names each reference that is left.
2. Renumber the later members so the block stays contiguous. The integer is client-visible. A client that branches on `module` with `statusCodeKey` is not affected, because the key is the member's name.
3. Remove `error.<descriptor>` from `src/languages/<language>/<module>.json` in every language directory. An exception on an `http.*` path has no key to remove.
4. Delete the row from the module table of [Status Codes Reference][ref-doc-reference-status-codes], renumber the later rows, and update the `Range` and `Members` of the block in the Block map.
5. Search `docs/` for the removed code and the old number of each renumbered member, and correct every page that quotes one. This command searches for one number:

    ```bash
    grep -rnw '<code>' docs/
    ```

## Check the result

After a removal, run checks 1 and 2 as they are. Check 3 then finds nothing in the module's enum, exceptions, and language files, and check 4 does not apply.

1. Run the typecheck and the unit specs of the module:

    ```bash
    pnpm typecheck
    pnpm test <module>
    ```

2. Check that no class writes a literal code. This search prints nothing:

    ```bash
    grep -rn 'statusCode = [0-9]' src/
    ```

3. Search for the camelCase descriptor and confirm it appears in the enum, the exception, and every language directory:

    ```bash
    grep -rn '<descriptor>' src/modules/<module>/ src/languages/
    ```

4. Trigger the failure on a running API and read the error envelope: `statusCode`, `statusCodeKey`, `module`, and the localized `message` match the new member. For `RoleHasPoliciesException` the body reads as follows, its `metadata` values filled by the request (`ResponseErrorSchema`, `src/common/response/dtos/response.error.dto.ts`):

    ```json
    {
        "statusCode": 50507,
        "statusCodeKey": "hasPolicies",
        "module": "role",
        "message": "This role still has policies. Remove them before you change its type to user.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        }
    }
    ```

## Related tasks

- [I18n Guide][ref-doc-guide-i18n]: add the message and a language.
- [Schema Guide][ref-doc-guide-schema]: write the request schema whose failure the route reports.
- [API Documentation Guide][ref-doc-guide-api-documentation]: publish the error of a new guard decorator.

<!-- REFERENCES -->

[ref-doc-concept-error-handling]: ../concepts/error-handling.md
[ref-doc-reference-status-codes]: ../reference/status-codes.md
[ref-doc-concept-i18n]: ../concepts/i18n.md
[ref-doc-guide-i18n]: i18n.md
[ref-doc-guide-schema]: schema.md
[ref-doc-guide-api-documentation]: api-documentation.md
[ref-doc-dependencies]: ../concepts/dependencies.md
