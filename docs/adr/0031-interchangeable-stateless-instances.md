# The application runs as several interchangeable instances

Every instance shares MongoDB and both Redis instances, and no state another instance needs lives in process memory or on local disk.

## Considered Options

- One instance assumed: process memory or local disk would hold state a second instance misses, and scaling out would need a code change.
