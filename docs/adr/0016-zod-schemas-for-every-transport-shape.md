# Every DTO is a zod schema and its inferred type

Each transport shape is one zod schema and the type inferred from it, so one declaration yields the runtime check, the static type, the response strip, and the OpenAPI shape.

## Considered Options

- DTO classes with class-validator, class-transformer, and `@nestjs/swagger` property decorators: the runtime check, the static type, the response strip, and the OpenAPI shape would be parallel declarations that drift, where one schema yields all four.
