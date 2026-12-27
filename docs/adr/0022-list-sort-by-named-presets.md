# A list sorts by a named preset the backend defines

A client sorts a list by naming one preset of the list's order-by enum, the backend maps each preset to its order terms, and the list's default is one named preset.

## Considered Options

- `field:direction` from the client: the client must know the backend's fields and directions, and a default must be kept inside an allow-list beside it.
- A `defaultOrderBy` of terms kept inside a field allow-list: two constants to keep in step where one constant names the presets.
- A required `default` key in every constant: its name says nothing about the order, and the same terms under a second name (`latest`) duplicate it.
- Preset names as plain keys of the constant: each name is a magic string, and the request DTO reaches the names only through a cast of `Object.keys`.
- A metadata fallback (`''`, `[]`) when a paginated route left no store entry: it hides the route's missing store merge and answers a sort that never ran.
- A runtime check of the default: a wrong default shows only on a request, as a 500.
