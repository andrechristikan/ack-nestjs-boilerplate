# S3 and SES are required, their keys following AWS's own required set plus both bucket ARNs

The application boots only with the S3 and SES keys set: the keys AWS itself requires, and the ARN of each bucket.

## Considered Options

- Keeping them optional: every account with MFA off needs the email code for each reauthenticated action, so without SES no such account completes one, and the mandatory `changeMfa` alert sends nothing.
- Keeping them optional, read from the code: an optional S3 and SES hide from someone reading the code that the application depends on them.
- Making every AWS key required: an endpoint, a CDN URL, and the SES identity ARN are overrides or additions in AWS itself.
- Deriving the bucket ARN from the bucket name (`arn:aws:s3:::<bucket>`): the `aws-cn` and `aws-us-gov` partitions use another prefix.
- LocalStack in compose for local development: each developer uses their own AWS dev account; a random value boots the application, and a template seed, an upload, or an email then fails.
