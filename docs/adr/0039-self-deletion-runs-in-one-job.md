# Self-deletion validates in the request, and one job deletes

Self-deletion validates in the request, refused while the user owns a workspace with other members, and queues one job. The job's one transaction deletes the account and what it owns, and the projects of its deleted workspaces are paged after that commit.

## Considered Options

- The account scrubbed and its sessions revoked in the request, the rest in a job: the scrub and the job are two transactions, so a failed job leaves the account half deleted (scrubbed and signed out while its workspaces and memberships stay live).
- An automatic ownership transfer to another member: the owner chooses the new owner.
