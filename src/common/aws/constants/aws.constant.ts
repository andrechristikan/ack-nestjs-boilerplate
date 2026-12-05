/** @public */
export const AwsS3MaxPartNumber = 10000;

/** @public */
export const AwsS3ChinaRegionPrefix = 'cn-';
/** @public */
export const AwsS3ChinaDomain = 'amazonaws.com.cn';
/** @public */
export const AwsS3GlobalDomain = 'amazonaws.com';

/** @public */
export const AwsSesRateLimitPerDuration = 10;
/** @public */
export const AwsSesRateLimitDurationInMs = 1000;

/** @public */
export const AwsS3ObjectKeyRegex =
    /^(?!\/)(?!.*\/\/)(?!.*\.\.)[A-Za-z0-9._/-]+$/;

/** @public */
export const AwsS3BucketArnRegex = /^arn:aws[a-z-]*:s3:::[a-z0-9.-]+$/;

/** @public */
export const AwsSesIdentityArnRegex =
    /^arn:aws[a-z-]*:ses:[a-z0-9-]+:\d{12}:identity\/.+$/;
