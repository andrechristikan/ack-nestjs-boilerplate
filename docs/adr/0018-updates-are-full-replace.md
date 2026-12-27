# An update is a full replace

An update request carries every editable field, and a nullable column takes `null` to clear it.

## Considered Options

- PATCH semantics (optional fields, an omitted field left unchanged): a partial update needs a third "unchanged" state beside a value and `null`, the omit-or-null ambiguity the null rules remove.
