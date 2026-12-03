import { registerAs } from '@nestjs/config';
import {
    AwsS3ChinaDomain,
    AwsS3ChinaRegionPrefix,
    AwsS3GlobalDomain,
} from '@common/aws/constants/aws.constant';
import ms from 'ms';

export interface IConfigAws {
    s3: {
        multipartExpiresInDays: number;
        temporaryPath: string;
        temporaryExpiresInDays: number;
        presignExpiresInSeconds: number;
        corsMaxAgeLongInSeconds: number;
        corsMaxAgeShortInSeconds: number;
        maxAttempts: number;
        timeoutInMs: number;
        deleteDirMaxIterations: number;
        listMaxKeys: number;
        region: string;
        endpoint: string | null;
        baseUrlPattern: string;
        objectUrlPattern: string;
        cdnUrlPattern: string;
        accessKeyId: string;
        secretAccessKey: string;
        iamPrincipalArn: string | null;
        public: {
            bucket: string;
            arn: string;
            cdnUrl: string | null;
        };
        private: {
            bucket: string;
            arn: string;
            cdnUrl: string | null;
        };
    };
    ses: {
        accessKeyId: string;
        secretAccessKey: string;
        identityArn: string | null;
        region: string;
        endpoint: string | null;
        maxAttempts: number;
        timeoutInMs: number;
        templateIntervalInMs: number;
    };
}

export default registerAs('aws', (): IConfigAws => {
    const s3Endpoint =
        process.env.AWS_S3_ENDPOINT === ''
            ? null
            : (process.env.AWS_S3_ENDPOINT ?? null);
    const publicCdnUrl =
        process.env.AWS_S3_PUBLIC_CDN_URL === ''
            ? null
            : (process.env.AWS_S3_PUBLIC_CDN_URL ?? null);
    const privateCdnUrl =
        process.env.AWS_S3_PRIVATE_CDN_URL === ''
            ? null
            : (process.env.AWS_S3_PRIVATE_CDN_URL ?? null);

    const s3Domain = process.env.AWS_S3_REGION!.startsWith(
        AwsS3ChinaRegionPrefix
    )
        ? AwsS3ChinaDomain
        : AwsS3GlobalDomain;

    return {
        s3: {
            multipartExpiresInDays: ms('3d') / ms('1d'),
            temporaryPath: 'temporary',
            temporaryExpiresInDays: ms('1d') / ms('1d'),
            presignExpiresInSeconds: ms('30m') / 1000,
            corsMaxAgeLongInSeconds: ms('1d') / 1000,
            corsMaxAgeShortInSeconds: ms('1h') / 1000,
            maxAttempts: 3,
            timeoutInMs: ms('30s'),
            deleteDirMaxIterations: 100,
            listMaxKeys: 100,
            region: process.env.AWS_S3_REGION!,
            endpoint: s3Endpoint,
            baseUrlPattern: s3Endpoint
                ? '{endpoint}/{bucket}'
                : `https://{bucket}.s3.{region}.${s3Domain}`,
            objectUrlPattern: '{baseUrl}/{key}',
            cdnUrlPattern: '{cdnUrl}/{key}',
            accessKeyId: process.env.AWS_S3_ACCESS_KEY_ID!,
            secretAccessKey: process.env.AWS_S3_SECRET_ACCESS_KEY!,
            iamPrincipalArn:
                process.env.AWS_S3_IAM_PRINCIPAL_ARN === ''
                    ? null
                    : (process.env.AWS_S3_IAM_PRINCIPAL_ARN ?? null),
            public: {
                bucket: process.env.AWS_S3_PUBLIC_BUCKET!,
                arn: process.env.AWS_S3_PUBLIC_ARN!,
                cdnUrl: publicCdnUrl,
            },
            private: {
                bucket: process.env.AWS_S3_PRIVATE_BUCKET!,
                arn: process.env.AWS_S3_PRIVATE_ARN!,
                cdnUrl: privateCdnUrl,
            },
        },
        ses: {
            accessKeyId: process.env.AWS_SES_ACCESS_KEY_ID!,
            secretAccessKey: process.env.AWS_SES_SECRET_ACCESS_KEY!,
            identityArn:
                process.env.AWS_SES_IDENTITY_ARN === ''
                    ? null
                    : (process.env.AWS_SES_IDENTITY_ARN ?? null),
            region: process.env.AWS_SES_REGION!,
            endpoint:
                process.env.AWS_SES_ENDPOINT === ''
                    ? null
                    : (process.env.AWS_SES_ENDPOINT ?? null),
            maxAttempts: 1,
            timeoutInMs: ms('30s'),
            templateIntervalInMs: ms('1s'),
        },
    };
});
