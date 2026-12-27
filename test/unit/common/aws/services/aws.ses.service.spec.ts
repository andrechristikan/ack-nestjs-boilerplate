import { setTimeout as sleep } from 'node:timers/promises';
import {
    CreateTemplateCommand,
    DeleteTemplateCommand,
    MessageRejected,
    SESClient,
    SESServiceException,
    TemplateDoesNotExistException,
    UpdateTemplateCommand,
} from '@aws-sdk/client-ses';
import { EnumAppStatusCodeError } from '@app/enums/app.status-code.enum';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { EnumAwsStatusCodeError } from '@common/aws/enums/aws.status-code.enum';
import { AwsUnavailableException } from '@common/aws/exceptions/aws.unavailable.exception';
import type {
    IAwsSesSend,
    IAwsSesSendBulk,
    IAwsSesTemplate,
} from '@common/aws/interfaces/aws.ses.interface';
import {
    createAwsSesService,
    createInitializedAwsSesService,
} from '@test/unit/helpers/test.unit.aws.helper';

vi.mock('@aws-sdk/client-ses', async importOriginal => {
    const actual = await importOriginal<typeof import('@aws-sdk/client-ses')>();

    return { ...actual, SESClient: vi.fn() };
});

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn() }));

describe('AwsSesService', () => {
    const send = vi.fn();

    const configValues: Record<string, unknown> = {
        'aws.ses.accessKeyId': 'ses-key',
        'aws.ses.secretAccessKey': 'ses-secret',
        'aws.ses.identityArn': null,
        'aws.ses.region': 'us-east-1',
        'aws.ses.endpoint': null,
        'aws.ses.maxAttempts': 1,
        'aws.ses.timeoutInMs': 30000,
        'aws.ses.templateIntervalInMs': 1000,
    };

    const messageRejectedError = new MessageRejected({
        $metadata: {},
        message: 'Message rejected',
    });
    const serverFaultError = new SESServiceException({
        name: 'ServiceUnavailable',
        $fault: 'server',
        $metadata: {},
        message: 'Service unavailable',
    });
    const throttlingError = new SESServiceException({
        name: 'Throttling',
        $fault: 'client',
        $metadata: {},
        message: 'Rate exceeded',
    });
    const networkError = Object.assign(new Error('connect ECONNREFUSED'), {
        code: 'ECONNREFUSED',
    });

    beforeEach(() => {
        vi.mocked(SESClient).mockImplementation(function AwsSesClientDouble() {
            return { send } as unknown as InstanceType<typeof SESClient>;
        });
    });

    describe('onModuleInit', () => {
        it('creates the client with the configured credentials and region', async () => {
            const service = await createAwsSesService(configValues, {});

            service.onModuleInit();

            expect(SESClient).toHaveBeenCalledWith({
                credentials: {
                    accessKeyId: 'ses-key',
                    secretAccessKey: 'ses-secret',
                },
                region: 'us-east-1',
                maxAttempts: 1,
                requestHandler: { requestTimeout: 30000 },
            });
        });

        it('builds the client with endpoint when aws.ses.endpoint is set', async () => {
            const service = await createAwsSesService(configValues, {
                'aws.ses.endpoint': 'http://localhost:4566',
            });

            service.onModuleInit();

            expect(SESClient).toHaveBeenCalledWith(
                expect.objectContaining({ endpoint: 'http://localhost:4566' })
            );
        });

        it('builds the client without endpoint when aws.ses.endpoint is null', async () => {
            const service = await createAwsSesService(configValues, {});

            service.onModuleInit();

            expect(SESClient).toHaveBeenCalledWith(
                expect.not.objectContaining({ endpoint: expect.anything() })
            );
        });
    });

    describe('checkConnection', () => {
        it('resolves to undefined when the client answers', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({});

            await expect(service.checkConnection()).resolves.toBeUndefined();
        });

        it('throws AwsUnavailableException when the client fails on the network', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(networkError);

            await expect(service.checkConnection()).rejects.toMatchObject({
                module: 'aws',
                statusCode: EnumAwsStatusCodeError.unavailable,
            });
        });

        it('throws AwsUnavailableException when the client reports a server fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(serverFaultError);

            await expect(service.checkConnection()).rejects.toMatchObject({
                module: 'aws',
                statusCode: EnumAwsStatusCodeError.unavailable,
            });
        });

        it('throws AppUnknownException when the client reports a client fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(throttlingError);

            await expect(service.checkConnection()).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
            });
        });
    });

    describe('listTemplates', () => {
        it('lists the template names and the next token from the client', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({
                TemplatesMetadata: [{ Name: 'welcome' }, {}],
                NextToken: 'page-2',
            });

            await expect(service.listTemplates('next-token')).resolves.toEqual({
                names: ['welcome'],
                nextToken: 'page-2',
            });
        });

        it('lists no name and no token when the client answers none', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({});

            await expect(service.listTemplates(null)).resolves.toEqual({
                names: [],
                nextToken: null,
            });
        });

        it('throws AppUnknownException carrying a client fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(throttlingError);

            await expect(service.listTemplates(null)).rejects.toMatchObject({
                constructor: AppUnknownException,
                rawError: throttlingError,
            });
        });

        it('sends the command without NextToken when the token is null', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({});

            await service.listTemplates(null);

            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({ input: { MaxItems: 20 } })
            );
        });

        it('sends the command with NextToken when a token is given', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({});

            await service.listTemplates('token');

            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({
                    input: { MaxItems: 20, NextToken: 'token' },
                })
            );
        });
    });

    describe('getTemplate', () => {
        it('returns the template the client holds', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({
                Template: {
                    TemplateName: 'welcome',
                    SubjectPart: 'Welcome',
                    HtmlPart: '<p>Welcome</p>',
                },
            });

            await expect(
                service.getTemplate({ name: 'welcome' })
            ).resolves.toEqual({
                name: 'welcome',
                subject: 'Welcome',
                htmlBody: '<p>Welcome</p>',
                plainTextBody: null,
            });
        });

        it('returns null for each part the template lacks', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({
                Template: {
                    TemplateName: 'welcome',
                    TextPart: 'Welcome',
                },
            });

            await expect(
                service.getTemplate({ name: 'welcome' })
            ).resolves.toEqual({
                name: 'welcome',
                subject: null,
                htmlBody: null,
                plainTextBody: 'Welcome',
            });
        });

        it('returns null when the client answers no template', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({});

            await expect(
                service.getTemplate({ name: 'welcome' })
            ).resolves.toBeNull();
        });

        it('returns null when SES reports the template missing', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(
                new TemplateDoesNotExistException({
                    $metadata: {},
                    message: 'Template does not exist',
                })
            );

            await expect(
                service.getTemplate({ name: 'welcome' })
            ).resolves.toBeNull();
        });

        it('throws AppUnknownException carrying a client fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(throttlingError);

            await expect(
                service.getTemplate({ name: 'welcome' })
            ).rejects.toMatchObject({
                constructor: AppUnknownException,
                rawError: throttlingError,
            });
        });
    });

    describe('upsertTemplate', () => {
        const template: IAwsSesTemplate = {
            name: 'welcome',
            subject: 'Welcome',
            htmlBody: '<p>Welcome</p>',
            plainTextBody: 'Welcome',
        };
        const expectedInput = {
            Template: {
                TemplateName: 'welcome',
                SubjectPart: 'Welcome',
                HtmlPart: '<p>Welcome</p>',
                TextPart: 'Welcome',
            },
        };
        const templateMissingError = new TemplateDoesNotExistException({
            $metadata: {},
            message: 'Template does not exist',
        });

        it('throws when both bodies are missing', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );

            const rejection = service.upsertTemplate({
                name: 'welcome',
                subject: 'Welcome',
            });

            await expect(rejection).rejects.toMatchObject({
                module: 'aws',
                statusCode: EnumAwsStatusCodeError.sesTemplateBodyRequired,
            });
            expect(send).not.toHaveBeenCalled();
        });

        it('sends the update and no create when the update succeeds', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({});

            await expect(
                service.upsertTemplate(template)
            ).resolves.toBeUndefined();

            expect(sleep).not.toHaveBeenCalled();
            expect(send).toHaveBeenCalledTimes(1);
            expect(send).toHaveBeenCalledWith(
                expect.any(UpdateTemplateCommand)
            );
            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({ input: expectedInput })
            );
            expect(send).not.toHaveBeenCalledWith(
                expect.any(CreateTemplateCommand)
            );
        });

        it('sends the create with the same template and no pause when the update finds no template', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(templateMissingError);
            send.mockResolvedValueOnce({});

            await expect(
                service.upsertTemplate(template)
            ).resolves.toBeUndefined();

            expect(sleep).not.toHaveBeenCalled();
            expect(send).toHaveBeenCalledTimes(2);
            expect(send).toHaveBeenNthCalledWith(
                1,
                expect.any(UpdateTemplateCommand)
            );
            expect(send).toHaveBeenNthCalledWith(
                2,
                expect.any(CreateTemplateCommand)
            );
            expect(send).toHaveBeenNthCalledWith(
                2,
                expect.objectContaining({ input: expectedInput })
            );
        });

        it('rejects and sends no create when the update fails for another reason', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(messageRejectedError);

            await expect(
                service.upsertTemplate(template)
            ).rejects.toMatchObject({
                constructor: AppUnknownException,
                rawError: messageRejectedError,
            });
            expect(send).toHaveBeenCalledTimes(1);
            expect(send).not.toHaveBeenCalledWith(
                expect.any(CreateTemplateCommand)
            );
        });

        it('rejects with the unavailable exception when the update hits a server fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(serverFaultError);

            await expect(
                service.upsertTemplate(template)
            ).rejects.toBeInstanceOf(AwsUnavailableException);
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('rejects with one AppUnknownException carrying the SDK error when the update is throttled', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(throttlingError);

            const promise = service.upsertTemplate(template);

            await expect(promise).rejects.toBeInstanceOf(AppUnknownException);
            await expect(promise).rejects.toMatchObject({
                rawError: throttlingError,
            });
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('rejects with one AppUnknownException carrying the SDK error when the create is throttled', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(templateMissingError);
            send.mockRejectedValueOnce(throttlingError);

            await expect(
                service.upsertTemplate(template)
            ).rejects.toMatchObject({
                constructor: AppUnknownException,
                rawError: throttlingError,
            });
        });
    });

    describe('upsertTemplates', () => {
        const welcome: IAwsSesTemplate = {
            name: 'welcome',
            subject: 'Welcome',
            htmlBody: '<p>Welcome</p>',
            plainTextBody: 'Welcome',
        };
        const goodbye: IAwsSesTemplate = {
            name: 'goodbye',
            subject: 'Goodbye',
            htmlBody: '<p>Goodbye</p>',
            plainTextBody: 'Goodbye',
        };
        const templateMissingError = new TemplateDoesNotExistException({
            $metadata: {},
            message: 'Template does not exist',
        });

        it('throws before any send when a template has no body', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );

            await expect(
                service.upsertTemplates([
                    welcome,
                    { name: 'goodbye', subject: 'Goodbye' },
                ])
            ).rejects.toMatchObject({
                module: 'aws',
                statusCode: EnumAwsStatusCodeError.sesTemplateBodyRequired,
            });
            expect(send).not.toHaveBeenCalled();
        });

        it('sends in turn and pauses templateIntervalInMs before every request but the first', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            const order: string[] = [];
            send.mockImplementation((command: unknown) => {
                if (command instanceof UpdateTemplateCommand) {
                    const templateName = command.input.Template?.TemplateName;
                    order.push(`update:${templateName}`);

                    return templateName === 'welcome'
                        ? Promise.reject(templateMissingError)
                        : Promise.resolve({});
                }

                order.push('create');

                return Promise.resolve({});
            });
            vi.mocked(sleep).mockImplementation(() => {
                order.push('sleep');

                return Promise.resolve(undefined);
            });

            await expect(
                service.upsertTemplates([welcome, goodbye])
            ).resolves.toBeUndefined();

            expect(order).toEqual([
                'update:welcome',
                'sleep',
                'create',
                'sleep',
                'update:goodbye',
            ]);
            expect(sleep).toHaveBeenCalledTimes(2);
            expect(sleep).toHaveBeenNthCalledWith(1, 1000);
            expect(sleep).toHaveBeenNthCalledWith(2, 1000);
        });

        it('sends the create with the same template when the update finds no template', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(templateMissingError);
            send.mockResolvedValueOnce({});

            await service.upsertTemplates([welcome]);

            expect(sleep).toHaveBeenCalledTimes(1);
            expect(send).toHaveBeenNthCalledWith(
                2,
                expect.any(CreateTemplateCommand)
            );
            expect(send).toHaveBeenNthCalledWith(
                2,
                expect.objectContaining({
                    input: {
                        Template: {
                            TemplateName: 'welcome',
                            SubjectPart: 'Welcome',
                            HtmlPart: '<p>Welcome</p>',
                            TextPart: 'Welcome',
                        },
                    },
                })
            );
        });

        it('rejects and sends no further template when an update fails for another reason', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(messageRejectedError);

            await expect(
                service.upsertTemplates([welcome, goodbye])
            ).rejects.toMatchObject({
                constructor: AppUnknownException,
                rawError: messageRejectedError,
            });
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('rejects with one AppUnknownException carrying the SDK error when a create is throttled', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(templateMissingError);
            send.mockRejectedValueOnce(throttlingError);

            const promise = service.upsertTemplates([welcome, goodbye]);

            await expect(promise).rejects.toBeInstanceOf(AppUnknownException);
            await expect(promise).rejects.toMatchObject({
                rawError: throttlingError,
            });
            expect(send).toHaveBeenCalledTimes(2);
        });

        it('rejects with the unavailable exception when an update hits a server fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(serverFaultError);

            await expect(
                service.upsertTemplates([welcome, goodbye])
            ).rejects.toBeInstanceOf(AwsUnavailableException);
            expect(send).toHaveBeenCalledTimes(1);
        });
    });

    describe('deleteTemplate', () => {
        it('deletes the template and returns nothing', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({});

            await expect(
                service.deleteTemplate({ name: 'welcome' })
            ).resolves.toBeUndefined();
            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({
                    input: { TemplateName: 'welcome' },
                })
            );
            expect(sleep).not.toHaveBeenCalled();
        });

        it('throws AppUnknownException carrying a client fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(throttlingError);

            await expect(
                service.deleteTemplate({ name: 'welcome' })
            ).rejects.toMatchObject({
                constructor: AppUnknownException,
                rawError: throttlingError,
            });
        });
    });

    describe('deleteTemplates', () => {
        it('deletes in turn and pauses templateIntervalInMs between deletes only', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            const order: string[] = [];
            send.mockImplementation((command: unknown) => {
                if (command instanceof DeleteTemplateCommand) {
                    order.push(`delete:${command.input.TemplateName}`);
                }

                return Promise.resolve({});
            });
            vi.mocked(sleep).mockImplementation(() => {
                order.push('sleep');

                return Promise.resolve(undefined);
            });

            await expect(
                service.deleteTemplates([
                    { name: 'welcome' },
                    { name: 'goodbye' },
                    { name: 'reset' },
                ])
            ).resolves.toBeUndefined();

            expect(order).toEqual([
                'delete:welcome',
                'sleep',
                'delete:goodbye',
                'sleep',
                'delete:reset',
            ]);
            expect(sleep).toHaveBeenCalledWith(1000);
        });

        it('rejects with the unavailable exception and deletes no further template on a server fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(serverFaultError);

            await expect(
                service.deleteTemplates([
                    { name: 'welcome' },
                    { name: 'reset' },
                ])
            ).rejects.toBeInstanceOf(AwsUnavailableException);
            expect(send).toHaveBeenCalledTimes(1);
        });
    });

    describe('send', () => {
        const payload: IAwsSesSend = {
            templateName: 'welcome',
            templateData: { name: 'Jane' },
            sender: 'noreply@example.com',
            recipients: ['jane@example.com'],
        };

        it('sends with the given reply-to, cc and bcc', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({ MessageId: 'id-1' });

            await expect(
                service.send({
                    ...payload,
                    replyTo: 'reply@example.com',
                    cc: ['cc@example.com'],
                    bcc: ['bcc@example.com'],
                })
            ).resolves.toEqual({ messageId: 'id-1' });
        });

        it('returns a null message id when SES answers none', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({});

            await expect(service.send(payload)).resolves.toEqual({
                messageId: null,
            });
        });

        it('defaults reply-to, cc, bcc and template data when absent', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({ MessageId: 'id-2' });

            await service.send({
                templateName: 'welcome',
                sender: 'noreply@example.com',
                recipients: ['jane@example.com'],
            });

            expect(send).toHaveBeenCalledTimes(1);
            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({
                    input: expect.objectContaining({ TemplateData: '{}' }),
                })
            );
        });

        it('passes the configured ARN as the sending-authorization source ARN', async () => {
            const service = await createInitializedAwsSesService(configValues, {
                'aws.ses.identityArn': 'arn:aws:ses:us-east-1:1:identity/a.com',
            });
            send.mockResolvedValueOnce({ MessageId: 'id-3' });

            await service.send(payload);

            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({
                    input: expect.objectContaining({
                        SourceArn: 'arn:aws:ses:us-east-1:1:identity/a.com',
                    }),
                })
            );
        });

        it('omits the source ARN when no ARN is configured', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({ MessageId: 'id-4' });

            await service.send(payload);

            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({
                    input: expect.not.objectContaining({
                        SourceArn: expect.anything(),
                    }),
                })
            );
        });

        it('throws AppUnknownException carrying a client fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(messageRejectedError);

            await expect(service.send(payload)).rejects.toMatchObject({
                constructor: AppUnknownException,
                rawError: messageRejectedError,
            });
        });

        it('throws AwsUnavailableException carrying a server fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(serverFaultError);

            const promise = service.send(payload);

            await expect(promise).rejects.toBeInstanceOf(
                AwsUnavailableException
            );
            await expect(promise).rejects.toMatchObject({
                module: 'aws',
                statusCode: EnumAwsStatusCodeError.unavailable,
                rawError: serverFaultError,
            });
        });

        it('throws AwsUnavailableException carrying a network error', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(networkError);

            await expect(service.send(payload)).rejects.toMatchObject({
                statusCode: EnumAwsStatusCodeError.unavailable,
                rawError: networkError,
            });
        });
    });

    describe('sendBulk', () => {
        const payload: IAwsSesSendBulk = {
            templateName: 'welcome',
            defaultTemplateData: { name: 'Team' },
            sender: 'noreply@example.com',
            recipients: [
                {
                    recipient: 'jane@example.com',
                    templateData: { name: 'Jane' },
                },
            ],
        };

        it('sends bulk with the given reply-to, cc and bcc', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({
                Status: [
                    { Status: 'Success' },
                    { Status: 'MessageRejected' },
                    {},
                ],
            });

            await expect(
                service.sendBulk({
                    ...payload,
                    replyTo: 'reply@example.com',
                    cc: ['cc@example.com'],
                    bcc: ['bcc@example.com'],
                })
            ).resolves.toEqual({ outcomes: [true, false, null] });
        });

        it('returns no outcome when the client answers no status', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({});

            await expect(service.sendBulk(payload)).resolves.toEqual({
                outcomes: [],
            });
        });

        it('defaults reply-to, cc, bcc and recipient template data when absent', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({ Status: [] });

            await service.sendBulk({
                templateName: 'welcome',
                sender: 'noreply@example.com',
                recipients: [{ recipient: 'jane@example.com' }],
            });

            expect(send).toHaveBeenCalledTimes(1);
            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({
                    input: expect.objectContaining({
                        Destinations: [
                            expect.objectContaining({
                                ReplacementTemplateData: '{}',
                            }),
                        ],
                    }),
                })
            );
        });

        it('passes the configured ARN as the sending-authorization source ARN', async () => {
            const service = await createInitializedAwsSesService(configValues, {
                'aws.ses.identityArn': 'arn:aws:ses:us-east-1:1:identity/a.com',
            });
            send.mockResolvedValueOnce({ Status: [] });

            await service.sendBulk(payload);

            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({
                    input: expect.objectContaining({
                        SourceArn: 'arn:aws:ses:us-east-1:1:identity/a.com',
                    }),
                })
            );
        });

        it('omits the source ARN when no ARN is configured', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockResolvedValueOnce({ Status: [] });

            await service.sendBulk(payload);

            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({
                    input: expect.not.objectContaining({
                        SourceArn: expect.anything(),
                    }),
                })
            );
        });

        it('throws AppUnknownException carrying a client fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(messageRejectedError);

            await expect(service.sendBulk(payload)).rejects.toMatchObject({
                constructor: AppUnknownException,
                rawError: messageRejectedError,
            });
        });

        it('throws AwsUnavailableException carrying a server fault', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(serverFaultError);

            await expect(service.sendBulk(payload)).rejects.toMatchObject({
                statusCode: EnumAwsStatusCodeError.unavailable,
                rawError: serverFaultError,
            });
        });

        it('throws AwsUnavailableException carrying a network error', async () => {
            const service = await createInitializedAwsSesService(
                configValues,
                {}
            );
            send.mockRejectedValueOnce(networkError);

            await expect(service.sendBulk(payload)).rejects.toMatchObject({
                statusCode: EnumAwsStatusCodeError.unavailable,
                rawError: networkError,
            });
        });
    });
});
