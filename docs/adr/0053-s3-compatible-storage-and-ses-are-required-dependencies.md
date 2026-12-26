# Storage on S3-compatible buckets and SES are required, with provider-neutral keys and no bucket ARN

The application boots only with the storage keys and the SES keys set. Storage speaks the S3 API through `@nestjs/storage`, so AWS S3, Cloudflare R2, or another S3-compatible provider is a change of environment values. The application holds no bucket ARN and sets up no bucket: the deployer does.

## Considered Options

- Storage and SES optional: every account with MFA off needs the email code for each reauthenticated action, so without SES no such account completes one, and the mandatory `changeMfa` alert sends nothing.
- Storage and SES optional, read from the code: an optional dependency hides from someone reading the code that the application depends on it.
- A local disk driver: its routes carry file bytes through the API with no use case, several instances need a shared volume, and temporary files never expire.
- An S3-compatible emulator in Compose: each developer uses their own buckets.
- Every storage and SES key required: an endpoint is an override, and the SES identity ARN an addition.
- Bucket ARNs with a setup seed: the seed needs the AWS bucket SDK beside `@nestjs/storage`, and a provider such as R2 has no ARN.
- Provider-named keys such as `STORAGE_S3_*`: a move to another provider would rename keys.
