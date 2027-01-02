# The browser uploads straight to the storage bucket through a signed URL

The API signs a URL, the browser PUTs the object to the bucket, and the API reads the stored object back; no upload's bytes cross the API.

## Considered Options

- A multipart upload through the API, then a server-side put: the bytes would cross the API, holding its memory and request time for every upload.
