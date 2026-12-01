import {
    GetSMSAttributesCommand,
    SNSClient,
    SNSServiceException,
} from '@aws-sdk/client-sns';
import { AwsUnavailableException } from '@common/aws/exceptions/aws.unavailable.exception';
import { createAwsSnsService } from '@test/unit/helpers/test.unit.aws.helper';

vi.mock('@aws-sdk/client-sns', async importOriginal => {
    const actual = await importOriginal<typeof import('@aws-sdk/client-sns')>();

    return { ...actual, SNSClient: vi.fn() };
});

describe('AwsSnsService', () => {
    const send = vi.fn();
    const configValues: Record<string, unknown> = {
        'aws.sns.accessKeyId': 'access-key',
        'aws.sns.secretAccessKey': 'secret-key',
        'aws.sns.region': 'us-east-1',
        'aws.sns.endpoint': null,
        'aws.sns.senderId': 'ACK',
        'aws.sns.maxAttempts': 1,
        'aws.sns.timeoutInMs': 5000,
    };

    beforeEach(() => {
        vi.mocked(SNSClient).mockImplementation(function AwsSnsClientDouble() {
            return { send } as unknown as InstanceType<typeof SNSClient>;
        });
    });

    describe('onModuleInit', () => {
        it('stays uninitialized when a credential is missing', () => {
            const service = createAwsSnsService(configValues, {
                'aws.sns.accessKeyId': null,
            });

            service.onModuleInit();

            expect(service.isInitialized()).toBe(false);
            expect(SNSClient).not.toHaveBeenCalled();
        });

        it('creates a client with the configured endpoint and timeout', () => {
            const service = createAwsSnsService(configValues, {
                'aws.sns.endpoint': 'http://localhost:4566',
            });

            service.onModuleInit();

            expect(service.isInitialized()).toBe(true);
            expect(SNSClient).toHaveBeenCalledWith({
                credentials: {
                    accessKeyId: 'access-key',
                    secretAccessKey: 'secret-key',
                },
                region: 'us-east-1',
                endpoint: 'http://localhost:4566',
                maxAttempts: 1,
                requestHandler: { requestTimeout: 5000 },
            });
        });
    });

    describe('checkConnection', () => {
        it('checks the SMS attributes of an initialized client', async () => {
            send.mockResolvedValue({ $metadata: {} });
            const service = createAwsSnsService(configValues);
            service.onModuleInit();

            await expect(service.checkConnection()).resolves.toBe(true);
            expect(send).toHaveBeenCalledWith(
                expect.any(GetSMSAttributesCommand)
            );
        });
    });

    describe('sendSms', () => {
        it('does nothing while SNS is not configured', async () => {
            const service = createAwsSnsService(configValues, {
                'aws.sns.region': null,
            });
            service.onModuleInit();

            await expect(
                service.sendSms({
                    phoneNumber: '+15550100',
                    message: 'hello',
                })
            ).resolves.toEqual({ $metadata: {} });
            expect(send).not.toHaveBeenCalled();
        });

        it('publishes a transactional message with the sender id', async () => {
            send.mockResolvedValue({ MessageId: 'message-id', $metadata: {} });
            const service = createAwsSnsService(configValues);
            service.onModuleInit();

            await expect(
                service.sendSms({
                    phoneNumber: '+15550100',
                    message: 'hello',
                })
            ).resolves.toEqual({
                MessageId: 'message-id',
                $metadata: {},
            });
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

        it('wraps provider failures as unavailable', async () => {
            const providerError = new SNSServiceException({
                name: 'InternalError',
                $fault: 'server',
                $metadata: {},
                message: 'provider unavailable',
            });
            send.mockRejectedValue(providerError);
            const service = createAwsSnsService(configValues);
            service.onModuleInit();

            await expect(
                service.sendSms({
                    phoneNumber: '+15550100',
                    message: 'hello',
                })
            ).rejects.toEqual(
                expect.objectContaining({
                    constructor: AwsUnavailableException,
                    rawError: providerError,
                })
            );
        });
    });
});
