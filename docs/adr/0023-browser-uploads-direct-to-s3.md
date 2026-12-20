# The browser uploads straight to S3 through a presigned URL

The API signs a presigned URL, the browser PUTs the object to S3, and the API reads the stored object back; no upload's bytes cross the API.

## Considered Options

- A multipart upload through the API, then a server-side put: the bytes would cross the API, holding its memory and request time for every upload.
