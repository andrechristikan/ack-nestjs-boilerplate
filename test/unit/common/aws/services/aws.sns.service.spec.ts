import { Logger } from '@nestjs/common';
import {
    GetSMSAttributesCommand,
    PublishCommand,
    SNSClient,
    SNSServiceException,
} from '@aws-sdk/client-sns';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { AwsUnavailableException } from '@common/aws/exceptions/aws.unavailable.exception';
import {
    createAwsSnsService,
    createInitializedAwsSnsService,
} from '@test/unit/helpers/test.unit.aws.helper';

vi.mock('@aws-sdk/client-sns', async importOriginal => {
    const actual = await importOriginal<typeof import('@aws-sdk/client-sns')>();

    return { ...actual, SNSClient: vi.fn() };
});

describe('AwsSnsService', () => {
    const send = vi.fn();

    const configValues: Record<string, unknown> = {
        'aws.sns.accessKeyId': 'sns-key',
        'aws.sns.secretAccessKey': 'sns-secret',
        'aws.sns.region': 'us-east-1',
        'aws.sns.endpoint': null,
        'aws.sns.senderId': 'ACK',
        'aws.sns.maxAttempts': 1,
        'aws.sns.timeoutInMs': 30000,
    };

    const unsetKeys = {
        'aws.sns.accessKeyId': null,
        'aws.sns.secretAccessKey': null,
        'aws.sns.region': null,
    };

    const sms = { phoneNumber: '+15550100', message: 'hello' };

    const clientFaultError = new SNSServiceException({
        name: 'InvalidParameter',
        $fault: 'client',
        $metadata: {},
        message: 'invalid phone number',
    });
    const serverFaultError = new SNSServiceException({
        name: 'InternalError',
        $fault: 'server',
        $metadata: {},
        message: 'provider unavailable',
    });
    const networkError = Object.assign(new Error('connect ECONNREFUSED'), {
        code: 'ECONNREFUSED',
    });

    beforeEach(() => {
        vi.mocked(SNSClient).mockImplementation(function AwsSnsClientDouble() {
            return { send } as unknown as InstanceType<typeof SNSClient>;
        });
    });

    describe('onModuleInit', () => {
        it('creates the client with the configured credentials and region', async () => {
            const service = await createAwsSnsService(configValues, {});

            service.onModuleInit();

            expect(SNSClient).toHaveBeenCalledWith({
                credentials: {
                    accessKeyId: 'sns-key',
                    secretAccessKey: 'sns-secret',
                },
                region: 'us-east-1',
                maxAttempts: 1,
                requestHandler: { requestTimeout: 30000 },
            });
        });

        it('logs one warning and creates no client when the keys are unset', async () => {
            const warn = vi.spyOn(Logger.prototype, 'warn');
            const service = await createAwsSnsService(configValues, unsetKeys);

            service.onModuleInit();

            expect(warn).toHaveBeenCalledTimes(1);
            expect(SNSClient).not.toHaveBeenCalled();
            expect(service.isInitialized()).toBe(false);
        });

        it('builds the client with endpoint when aws.sns.endpoint is set', async () => {
            const service = await createAwsSnsService(configValues, {
                'aws.sns.endpoint': 'http://localhost:4566',
            });

            service.onModuleInit();

            expect(SNSClient).toHaveBeenCalledWith(
                expect.objectContaining({ endpoint: 'http://localhost:4566' })
            );
        });
    });

    describe('isInitialized', () => {
        it('returns true once the client is created', async () => {
            const service = await createInitializedAwsSnsService(
                configValues,
                {}
            );

            expect(service.isInitialized()).toBe(true);
        });

        it('returns false before onModuleInit runs', async () => {
            const service = await createAwsSnsService(configValues, {});

            expect(service.isInitialized()).toBe(false);
        });
    });

    describe('checkConnection', () => {
        it('returns false and sends nothing when the keys are unset', async () => {
            const service = await createInitializedAwsSnsService(
                configValues,
                unsetKeys
            );

            await expect(service.checkConnection()).resolves.toBe(false);
            expect(send).not.toHaveBeenCalled();
        });

        it('reads the SMS attributes and returns true', async () => {
            const service = await createInitializedAwsSnsService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({});

            await expect(service.checkConnection()).resolves.toBe(true);
            expect(send).toHaveBeenCalledWith(
                expect.any(GetSMSAttributesCommand)
            );
        });

        it.each([
            ['an Error', new Error('down')],
            ['a server fault', serverFaultError],
            ['a client fault', clientFaultError],
            ['a network error', networkError],
        ])('returns false on %s', async (_label, error) => {
            const service = await createInitializedAwsSnsService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(error);

            await expect(service.checkConnection()).resolves.toBe(false);
        });
    });

    describe('sendSms', () => {
        it('returns a null message id, warns, and sends nothing when the keys are unset', async () => {
            const service = await createInitializedAwsSnsService(
                configValues,
                unsetKeys
            );
            const warn = vi.spyOn(Logger.prototype, 'warn');

            await expect(service.sendSms(sms)).resolves.toEqual({
                messageId: null,
            });
            expect(warn).toHaveBeenCalledWith(
                'SNS not initialized, skipping SMS'
            );
            expect(send).not.toHaveBeenCalled();
        });

        it('publishes a transactional message with the sender id and returns the message id', async () => {
            const service = await createInitializedAwsSnsService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({
                MessageId: 'message-id',
                $metadata: {},
            });

            await expect(service.sendSms(sms)).resolves.toEqual({
                messageId: 'message-id',
            });
            expect(send).toHaveBeenCalledWith(expect.any(PublishCommand));
            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({
                    input: {
                        PhoneNumber: '+15550100',
                        Message: 'hello',
                        MessageAttributes: {
                            'AWS.SNS.SMS.SMSType': {
                                DataType: 'String',
                                StringValue: 'Transactional',
                            },
                            'AWS.SNS.SMS.SenderID': {
                                DataType: 'String',
                                StringValue: 'ACK',
                            },
                        },
                    },
                })
            );
        });

        it('omits the sender id attribute when none is configured', async () => {
            const service = await createInitializedAwsSnsService(configValues, {
                'aws.sns.senderId': null,
            });
            send.mockResolvedValueOnce({
                MessageId: 'message-id',
                $metadata: {},
            });

            await service.sendSms(sms);

            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({
                    input: expect.objectContaining({
                        MessageAttributes: {
                            'AWS.SNS.SMS.SMSType': {
                                DataType: 'String',
                                StringValue: 'Transactional',
                            },
                        },
                    }),
                })
            );
        });

        it('returns a null message id when SNS answers none', async () => {
            const service = await createInitializedAwsSnsService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({ $metadata: {} });

            await expect(service.sendSms(sms)).resolves.toEqual({
                messageId: null,
            });
        });

        it('throws AppUnknownException on a client fault', async () => {
            const service = await createInitializedAwsSnsService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(clientFaultError);

            await expect(service.sendSms(sms)).rejects.toBeInstanceOf(
                AppUnknownException
            );
        });

        it.each([
            ['a server fault', serverFaultError],
            ['a network error', networkError],
        ])('throws AwsUnavailableException on %s', async (_label, error) => {
            const service = await createInitializedAwsSnsService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(error);

            await expect(service.sendSms(sms)).rejects.toMatchObject({
                constructor: AwsUnavailableException,
                rawError: error,
            });
        });

        it('does not retry a failed publish', async () => {
            const service = await createInitializedAwsSnsService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(serverFaultError);

            await expect(service.sendSms(sms)).rejects.toBeInstanceOf(
                AwsUnavailableException
            );
            expect(send).toHaveBeenCalledTimes(1);
        });
    });
});
