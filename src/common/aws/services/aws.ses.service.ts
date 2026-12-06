import { Injectable } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { setTimeout as sleep } from 'node:timers/promises';
import {
    BulkEmailStatus,
    CreateTemplateCommand,
    DeleteTemplateCommand,
    GetSendQuotaCommand,
    GetTemplateCommand,
    ListTemplatesCommand,
    SESClient,
    SESServiceException,
    SendBulkTemplatedEmailCommand,
    SendTemplatedEmailCommand,
    TemplateDoesNotExistException,
    UpdateTemplateCommand,
} from '@aws-sdk/client-ses';
import type {
    CreateTemplateCommandInput,
    CreateTemplateCommandOutput,
    DeleteTemplateCommandInput,
    DeleteTemplateCommandOutput,
    GetTemplateCommandInput,
    GetTemplateCommandOutput,
    ListTemplatesCommandInput,
    ListTemplatesCommandOutput,
    SESClientResolvedConfig,
    SendBulkTemplatedEmailCommandInput,
    SendBulkTemplatedEmailCommandOutput,
    SendTemplatedEmailCommandInput,
    SendTemplatedEmailCommandOutput,
    ServiceInputTypes,
    ServiceOutputTypes,
    Template,
    UpdateTemplateCommandInput,
    UpdateTemplateCommandOutput,
} from '@aws-sdk/client-ses';
import type { Command } from '@smithy/types';
import type {
    IAwsSesGetTemplate,
    IAwsSesGetTemplateResult,
    IAwsSesListTemplatesResult,
    IAwsSesSend,
    IAwsSesSendBulk,
    IAwsSesSendBulkResult,
    IAwsSesSendResult,
    IAwsSesTemplate,
} from '@common/aws/interfaces/aws.ses.interface';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { AwsSesTemplateBodyRequiredException } from '@common/aws/exceptions/aws.ses-template-body-required.exception';
import { AwsUnavailableException } from '@common/aws/exceptions/aws.unavailable.exception';

@Injectable()
export class AwsSesService implements OnModuleInit {
    private readonly accessKeyId: string;
    private readonly secretAccessKey: string;
    private readonly identityArn: string | null;
    private readonly region: string;
    private readonly endpoint: string | null;
    private readonly maxAttempts: number;
    private readonly timeoutInMs: number;
    private readonly templateIntervalInMs: number;

    private sesClient: SESClient;

    constructor(private readonly configService: ConfigService) {
        this.accessKeyId = this.configService.get<string>(
            'aws.ses.accessKeyId'
        )!;
        this.secretAccessKey = this.configService.get<string>(
            'aws.ses.secretAccessKey'
        )!;
        const identityArn = this.configService.get<string | null>(
            'aws.ses.identityArn'
        );
        this.identityArn = identityArn ?? null;
        this.region = this.configService.get<string>('aws.ses.region')!;
        const endpoint = this.configService.get<string | null>(
            'aws.ses.endpoint'
        );
        this.endpoint = endpoint ?? null;
        this.maxAttempts = this.configService.get<number>(
            'aws.ses.maxAttempts'
        )!;
        this.timeoutInMs = this.configService.get<number>(
            'aws.ses.timeoutInMs'
        )!;
        this.templateIntervalInMs = this.configService.get<number>(
            'aws.ses.templateIntervalInMs'
        )!;
    }

    private toException(
        error: unknown
    ): AppUnknownException | AwsUnavailableException {
        const isClientFault =
            error instanceof SESServiceException && error.$fault === 'client';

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
            SESClientResolvedConfig
        >
    ): Promise<TOutput> {
        try {
            return await this.sesClient.send<TInput, TOutput>(command);
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    private async sendCommandOrNull<
        TInput extends ServiceInputTypes,
        TOutput extends ServiceOutputTypes,
    >(
        command: Command<
            ServiceInputTypes,
            TInput,
            ServiceOutputTypes,
            TOutput,
            SESClientResolvedConfig
        >
    ): Promise<TOutput | null> {
        try {
            return await this.sesClient.send<TInput, TOutput>(command);
        } catch (error: unknown) {
            if (error instanceof TemplateDoesNotExistException) {
                return null;
            }

            throw this.toException(error);
        }
    }

    private toTemplate({
        name,
        subject,
        htmlBody,
        plainTextBody,
    }: IAwsSesTemplate): Template {
        if (!htmlBody && !plainTextBody) {
            throw new AwsSesTemplateBodyRequiredException();
        }

        return {
            TemplateName: name,
            SubjectPart: subject,
            HtmlPart: htmlBody,
            TextPart: plainTextBody,
        };
    }

    private async sendUpdateTemplate(template: Template): Promise<boolean> {
        const updated = await this.sendCommandOrNull<
            UpdateTemplateCommandInput,
            UpdateTemplateCommandOutput
        >(new UpdateTemplateCommand({ Template: template }));

        return updated !== null;
    }

    private async sendCreateTemplate(template: Template): Promise<void> {
        await this.sendCommand<
            CreateTemplateCommandInput,
            CreateTemplateCommandOutput
        >(new CreateTemplateCommand({ Template: template }));
    }

    onModuleInit(): void {
        this.sesClient = new SESClient({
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

    async checkConnection(): Promise<boolean> {
        try {
            await this.sendCommand(new GetSendQuotaCommand({}));

            return true;
        } catch {
            return false;
        }
    }

    /** Lists one page of template names; `nextToken` is `null` on the last page. */
    async listTemplates(
        nextToken: string | null
    ): Promise<IAwsSesListTemplatesResult> {
        const command: ListTemplatesCommand = new ListTemplatesCommand({
            MaxItems: 20,
            ...(nextToken !== null && { NextToken: nextToken }),
        });

        const listTemplate = await this.sendCommand<
            ListTemplatesCommandInput,
            ListTemplatesCommandOutput
        >(command);

        return {
            names: (listTemplate.TemplatesMetadata ?? []).flatMap(metadata =>
                metadata.Name ? [metadata.Name] : []
            ),
            nextToken: listTemplate.NextToken ?? null,
        };
    }

    /** Reads the template; `null` when SES holds none under the name. */
    async getTemplate({
        name,
    }: IAwsSesGetTemplate): Promise<IAwsSesGetTemplateResult | null> {
        const command: GetTemplateCommand = new GetTemplateCommand({
            TemplateName: name,
        });

        const getTemplate = await this.sendCommandOrNull<
            GetTemplateCommandInput,
            GetTemplateCommandOutput
        >(command);
        const template = getTemplate?.Template;
        if (!template) {
            return null;
        }

        return {
            name,
            subject: template.SubjectPart ?? null,
            htmlBody: template.HtmlPart ?? null,
            plainTextBody: template.TextPart ?? null,
        };
    }

    /** Updates the template and creates it when SES reports it missing. */
    async upsertTemplate(input: IAwsSesTemplate): Promise<void> {
        const template = this.toTemplate(input);

        const isUpdated = await this.sendUpdateTemplate(template);
        if (!isUpdated) {
            await this.sendCreateTemplate(template);
        }
    }

    /** Upserts the templates in turn, a pause of `aws.ses.templateIntervalInMs` before every SES request but the first. */
    async upsertTemplates(inputs: IAwsSesTemplate[]): Promise<void> {
        const templates = inputs.map(input => this.toTemplate(input));

        // Sequential by design: provider rate limit
        for (const [index, template] of templates.entries()) {
            if (index > 0) {
                await sleep(this.templateIntervalInMs);
            }

            const isUpdated = await this.sendUpdateTemplate(template);
            if (!isUpdated) {
                await sleep(this.templateIntervalInMs);
                await this.sendCreateTemplate(template);
            }
        }
    }

    async deleteTemplate({ name }: IAwsSesGetTemplate): Promise<void> {
        const command: DeleteTemplateCommand = new DeleteTemplateCommand({
            TemplateName: name,
        });

        await this.sendCommand<
            DeleteTemplateCommandInput,
            DeleteTemplateCommandOutput
        >(command);
    }

    /** Deletes the templates in turn, `aws.ses.templateIntervalInMs` apart, under SES's one request per second. */
    async deleteTemplates(templates: IAwsSesGetTemplate[]): Promise<void> {
        // Sequential by design: provider rate limit
        for (const [index, { name }] of templates.entries()) {
            if (index > 0) {
                await sleep(this.templateIntervalInMs);
            }

            await this.sendCommand<
                DeleteTemplateCommandInput,
                DeleteTemplateCommandOutput
            >(new DeleteTemplateCommand({ TemplateName: name }));
        }
    }

    /** Sends one templated email; `messageId` is `null` when SES answers no id. */
    async send({
        recipients,
        sender,
        replyTo,
        bcc,
        cc,
        templateName,
        templateData,
    }: IAwsSesSend): Promise<IAwsSesSendResult> {
        const command: SendTemplatedEmailCommand =
            new SendTemplatedEmailCommand({
                Template: templateName,
                Destination: {
                    ToAddresses: recipients,
                    BccAddresses: bcc ?? [],
                    CcAddresses: cc ?? [],
                },
                Source: sender,
                ...(this.identityArn ? { SourceArn: this.identityArn } : {}),
                TemplateData: JSON.stringify(templateData ?? {}),
                ReplyToAddresses: [replyTo ?? sender],
            });

        const sendWithTemplate = await this.sendCommand<
            SendTemplatedEmailCommandInput,
            SendTemplatedEmailCommandOutput
        >(command);

        return { messageId: sendWithTemplate.MessageId ?? null };
    }

    /** Sends one templated email per recipient; each `outcomes[i]` is `true` when sent, `false` when refused, and `null` when SES answers no status. */
    async sendBulk({
        recipients,
        sender,
        replyTo,
        bcc,
        cc,
        templateName,
        defaultTemplateData,
    }: IAwsSesSendBulk): Promise<IAwsSesSendBulkResult> {
        const command: SendBulkTemplatedEmailCommand =
            new SendBulkTemplatedEmailCommand({
                Template: templateName,
                Destinations: recipients.map(e => ({
                    Destination: {
                        ToAddresses: [e.recipient],
                        BccAddresses: bcc ?? [],
                        CcAddresses: cc ?? [],
                    },
                    ReplacementTemplateData: JSON.stringify(
                        e.templateData ?? {}
                    ),
                })),
                Source: sender,
                ...(this.identityArn ? { SourceArn: this.identityArn } : {}),
                DefaultTemplateData: JSON.stringify(defaultTemplateData ?? {}),
                ReplyToAddresses: [replyTo ?? sender],
            });

        const sendWithTemplate = await this.sendCommand<
            SendBulkTemplatedEmailCommandInput,
            SendBulkTemplatedEmailCommandOutput
        >(command);

        return {
            outcomes: (sendWithTemplate.Status ?? []).map(destination =>
                destination.Status === undefined
                    ? null
                    : destination.Status === BulkEmailStatus.Success
            ),
        };
    }
}
