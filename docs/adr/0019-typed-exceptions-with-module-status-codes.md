# A service throws a typed exception class with a module status code

Each failure is its own exception class, carrying its module, a status code from that module's block, and one i18n path.

## Considered Options

- NestJS's built-in `HttpException` family with a message string: it carries an HTTP status and a string only, where a class per failure gives a client a stable `module` and `statusCode` pair and one i18n path.
