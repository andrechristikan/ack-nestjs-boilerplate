# Every user owns one personal workspace, marked by a stored field

An invited sign-up that only joins the inviting workspace leaves the user with none of their own, and with none at all once they leave it, are removed, or it is deleted; an owner who deletes or transfers their last one also ends with none of their own. Nothing in the data says which workspace is the user's own. A field stored at creation names it, so a check reads the mark on a row it already holds and refuses with no query of its own.

## Considered Options

- Counting the workspaces a user owns: a deletion runs in a job, so two close requests both pass the count, and each check costs a query.
- A personal workspace closed to other members: a new user could not invite a team into their first workspace.
- Refusing the admin transfer always: the members of a blocked owner's workspace would keep no owner.
