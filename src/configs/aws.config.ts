import { registerAs } from '@nestjs/config';
import ms from 'ms';

export interface IConfigAws {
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
    return {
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
