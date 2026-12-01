import {
    GetSMSAttributesCommand,
    PublishCommand,
    SNSClient,
    SNSServiceException,
} from '@aws-sdk/client-sns';
import type { PublishCommandOutput } from '@aws-sdk/client-sns';
import type { IAwsSnsSendSms } from '@common/aws/interfaces/aws.sns.interface';
import { AwsUnavailableException } from '@common/aws/exceptions/aws.unavailable.exception';
import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AwsSnsService implements OnModuleInit {
    private readonly logger = new Logger(AwsSnsService.name);

    private readonly accessKeyId: string | null;
    private readonly secretAccessKey: string | null;
    private readonly region: string | null;
    private readonly endpoint: string | null;
    private readonly senderId: string | null;
    private readonly maxAttempts: number;
    private readonly timeoutInMs: number;

    private snsClient: SNSClient;

    constructor(private readonly configService: ConfigService) {
        const accessKeyId = this.configService.get<string | null>(
            'aws.sns.accessKeyId'
        );
        this.accessKeyId = accessKeyId ?? null;
        const secretAccessKey = this.configService.get<string | null>(
            'aws.sns.secretAccessKey'
        );
        this.secretAccessKey = secretAccessKey ?? null;
        const region = this.configService.get<string | null>('aws.sns.region');
        this.region = region ?? null;
        const endpoint = this.configService.get<string | null>(
            'aws.sns.endpoint'
        );
        this.endpoint = endpoint ?? null;
        const senderId = this.configService.get<string | null>(
            'aws.sns.senderId'
        );
        this.senderId = senderId ?? null;
        this.maxAttempts = this.configService.get<number>(
            'aws.sns.maxAttempts'
        )!;
        this.timeoutInMs = this.configService.get<number>(
            'aws.sns.timeoutInMs'
        )!;
    }

    private toException(
        error: unknown
    ): SNSServiceException | AwsUnavailableException {
        const isClientFault =
            error instanceof SNSServiceException && error.$fault === 'client';

        return isClientFault ? error : new AwsUnavailableException(error);
    }

    onModuleInit(): void {
        if (!this.accessKeyId || !this.secretAccessKey || !this.region) {
            this.logger.warn(
                'AWS SNS credentials not configured. SMS functionalities will be disabled.'
            );

            return;
        }

        this.snsClient = new SNSClient({
            credentials: {
                accessKeyId: this.accessKeyId,
                secretAccessKey: this.secretAccessKey,
            },
            region: this.region,
            maxAttempts: this.maxAttempts,
            requestHandler: { requestTimeout: this.timeoutInMs },
            ...(this.endpoint ? { endpoint: this.endpoint } : {}),
        });
    }

    isInitialized(): boolean {
        return !!this.snsClient;
    }

    async checkConnection(): Promise<boolean> {
        const isInitialized = this.isInitialized();
        if (!isInitialized) {
            this.logger.warn(
                'AWS SNS credentials not configured. SMS functionalities will be disabled.'
            );

            return false;
        }

        try {
            await this.snsClient.send(new GetSMSAttributesCommand({}));

            return true;
        } catch {
            return false;
        }
    }

    async sendSms({
        phoneNumber,
        message,
    }: IAwsSnsSendSms): Promise<PublishCommandOutput> {
        const isInitialized = this.isInitialized();
        if (!isInitialized) {
            this.logger.warn(
                'AWS SNS credentials not configured. SMS functionalities will be disabled.'
            );

            return { $metadata: {} };
        }

        try {
            return await this.snsClient.send(
                new PublishCommand({
                    PhoneNumber: phoneNumber,
                    Message: message,
                    MessageAttributes: {
                        'AWS.SNS.SMS.SMSType': {
                            DataType: 'String',
                            StringValue: 'Transactional',
                        },
                        ...(this.senderId
                            ? {
                                  'AWS.SNS.SMS.SenderID': {
                                      DataType: 'String',
                                      StringValue: this.senderId,
                                  },
                              }
                            : {}),
                    },
                })
            );
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }
}
