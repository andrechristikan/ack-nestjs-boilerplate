import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    GetSMSAttributesCommand,
    PublishCommand,
    SNSClient,
    SNSServiceException,
} from '@aws-sdk/client-sns';
import type {
    GetSMSAttributesCommandInput,
    GetSMSAttributesCommandOutput,
    PublishCommandInput,
    PublishCommandOutput,
    SNSClientResolvedConfig,
    ServiceInputTypes,
    ServiceOutputTypes,
} from '@aws-sdk/client-sns';
import type { Command } from '@smithy/types';
import type {
    IAwsSnsSendSms,
    IAwsSnsSendSmsResult,
} from '@common/aws/interfaces/aws.sns.interface';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { AwsUnavailableException } from '@common/aws/exceptions/aws.unavailable.exception';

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

    private snsClient: SNSClient | null = null;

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
    ): AppUnknownException | AwsUnavailableException {
        const isClientFault =
            error instanceof SNSServiceException && error.$fault === 'client';

        return isClientFault
            ? new AppUnknownException(error)
            : new AwsUnavailableException(error);
    }

    private async sendCommand<
        TInput extends ServiceInputTypes,
        TOutput extends ServiceOutputTypes,
    >(
        command: Command<
            ServiceInputTypes,
            TInput,
            ServiceOutputTypes,
            TOutput,
            SNSClientResolvedConfig
        >
    ): Promise<TOutput> {
        try {
            return await this.snsClient!.send<TInput, TOutput>(command);
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    onModuleInit(): void {
        if (!this.accessKeyId || !this.secretAccessKey || !this.region) {
            this.logger.warn(
                'SNS credentials not configured. SMS delivery will be disabled.'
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
            requestHandler: {
                requestTimeout: this.timeoutInMs,
            },
            ...(this.endpoint ? { endpoint: this.endpoint } : {}),
        });
    }

    isInitialized(): boolean {
        return this.snsClient !== null;
    }

    async checkConnection(): Promise<boolean> {
        const isInitialized = this.isInitialized();
        if (!isInitialized) {
            return false;
        }

        try {
            await this.sendCommand<
                GetSMSAttributesCommandInput,
                GetSMSAttributesCommandOutput
            >(new GetSMSAttributesCommand({}));

            return true;
        } catch {
            return false;
        }
    }

    /** Publishes one transactional SMS; `messageId` is `null` when SNS answers no id or SNS is not configured, which sends nothing. */
    async sendSms({
        phoneNumber,
        message,
    }: IAwsSnsSendSms): Promise<IAwsSnsSendSmsResult> {
        const isInitialized = this.isInitialized();
        if (!isInitialized) {
            this.logger.warn('SNS not initialized, skipping SMS');

            return { messageId: null };
        }

        const command: PublishCommand = new PublishCommand({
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
        });

        const publish = await this.sendCommand<
            PublishCommandInput,
            PublishCommandOutput
        >(command);

        return { messageId: publish.MessageId ?? null };
    }
}
