import { readFileSync } from 'fs';
import { join } from 'path';
import type { IAwsSesTemplate } from '@common/aws/interfaces/aws.ses.interface';
import type { INotificationTemplateName } from '@modules/notification/interfaces/notification.interface';

export interface ITestNotificationTemplateFile {
    name: INotificationTemplateName;
    file: string;
    subject: string;
}

export function buildTemplateNames(
    templates: ITestNotificationTemplateFile[]
): INotificationTemplateName[] {
    return templates.map(({ name }) => name);
}

export function buildExpectedTemplates(
    templates: ITestNotificationTemplateFile[],
    templateDir: string
): IAwsSesTemplate[] {
    return templates.map(({ name, file, subject }) => ({
        name,
        subject,
        htmlBody: readFileSync(join(templateDir, file), 'utf8'),
    }));
}
