# Uploads pass no antivirus scanner

An upload is checked by its size and its content signature, and no scanner runs on it.

## Considered Options

- A ClamAV container with a scan job and a quarantine state: it adds a container to both compose files, a queue, and a photo state every client must handle, for files that are already signature-checked images and text templates.
