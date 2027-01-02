# The workspace id travels in the `x-workspace-id` header

A workspace-scoped route reads its workspace from the `x-workspace-id` header, never from its path.

## Considered Options

- A `:workspaceId` route param: every workspace-scoped path would carry the id, where a header lets a client switch its active workspace without rewriting a path.
