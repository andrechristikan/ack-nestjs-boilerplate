# A route is an action path under a scope prefix

Every route sits under its scope prefix (`/public`, `/system`, `/admin`, `/user`, `/shared`) and names its action in the path.

## Considered Options

- REST resource routes with the scope decided by guards (`PATCH /users/:id`): an action segment keeps several writes on one resource apart, and a scope prefix lets one router module mount one guard family.
