---
title: Email Template Guide
description: Edit a Handlebars email template and sync it to SES.
---

# Email Template Guide

This guide shows how to change the look or the subject of a transactional email and push the change to SES, for a developer who customizes the HTML of the shipped templates.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Notification][ref-doc-concept-notification-email]: how the email channel picks a template and sends it
- [Notification Reference][ref-doc-reference-notification-templates]: every template file and the kind it serves
- [Seed Guide][ref-doc-guide-seed]: the seed command that step 4 runs to sync the templates
- [Dependencies][ref-doc-concept-dependencies]: the required SES kit and the exceptions it maps
- [Configuration Reference][ref-doc-reference-configuration-integrations]: the required SES variables the Prerequisites name

## Prerequisites

- The SES keys of a real AWS account: `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, and `AWS_SES_REGION`, with `EMAIL_NO_REPLY_ADDRESS` and `EMAIL_SUPPORT_ADDRESS` ([Configuration Reference][ref-doc-reference-configuration-integrations]). A random value in each key boots the application, and the sync fails.
- On a deployed host the sync runs in the one-off seed container on a setup key pair that holds `ses:CreateTemplate` and `ses:UpdateTemplate` ([Setup keys for the seeds][ref-doc-production-setup-keys]).
- The seed commands are built: `pnpm migration:build`.
- The template belongs to an existing kind. A new kind brings its own template ([Notification Guide][ref-doc-guide-notification]).

## Steps

1. Edit the template file in `src/modules/notification/templates/`. The file is named `notification.<kind-in-kebab-case>.template.hbs` (`notification.workspace-invite.template.hbs`), and the SES template name is the kind's `EnumNotificationKind` value in camelCase (`workspaceInvite`). The kind's row is `NotificationKindContract` in `src/modules/notification/contracts/notification.kind.contract.ts`.
    - A placeholder is a `templateFields` entry of the kind's row in `NotificationKindContract`, or `username`. A date field is already formatted for display.
    - Every email also receives `homeName`, `supportEmail`, and `homeUrl`.
    - The `processResult` template also receives `statusColor`.

2. To change the subject, edit the case of the kind in `getTemplateEmail` in `src/modules/notification/services/notification.template.service.ts`. The subject is a literal English string there (`processResult` alone takes `{{title}}`). This is the `workspaceInvite` case:

    ```typescript
    case EnumNotificationKind.workspaceInvite:
        return {
            subject: 'Workspace Invite',
            htmlBody: readFileSync(
                join(
                    templateDir,
                    'notification.workspace-invite.template.hbs'
                ),
                'utf8'
            ),
        };
    ```

    The service reads the file from the `templates/` folder beside `services/`, resolved from `import.meta.dirname`, so the path holds under `src/` and under `dist/`.

3. Build the seed commands again, because they run from `dist/`:

    ```bash
    pnpm migration:build
    ```

4. Sync the templates. The sync stores each subject and HTML in SES, and the running application sends by template name, so a change reaches the next send with no restart and no rebuild of the application.
    - Run the seed. It upserts every template the command manages (all 22 templates, not only the edited one): SES updates a template it holds and creates one it lacks, and the command logs `<Label> Email template, upserting...` for each:

        ```bash
        pnpm migration templateEmailNotification --type seed
        ```

    - SES allows one template request per second, so the command sends them in turn, one second apart. A run takes about 20 seconds when SES holds all 22 templates and about 45 seconds when it holds none, because each template then needs an update request and a create request.
    - A template is never missing between runs, so no send fails while the sync runs. If `seed` fails, run it again.
    - To delete every template the command manages, run `pnpm migration templateEmailNotification --type remove`. No sync needs it.

    The command is not part of `pnpm migration:seed` or `pnpm migration:remove`. A failed SES call ends the command with exit code 1.

## Check the result

1. The command logs `Emails seeded successfully.`, or `Emails removed successfully.` for `remove`.
2. Open the SES console and read the template of the kind. Its subject matches the kind's case in `getTemplateEmail`, and its HTML matches the `.hbs` file.
3. Trigger the action that sends the kind. Open BullBoard at `http://localhost:3010` and log in with the credentials in [Installation][ref-doc-installation]. The `notificationEmail` queue shows the job completed, and the email arrives with the new content.

## Related tasks

- [Notification Guide][ref-doc-guide-notification]: add a kind with its template
- [Seed Guide][ref-doc-guide-seed]: run, add, and remove seeds

<!-- REFERENCES -->

[ref-doc-concept-notification-email]: ../concepts/notification.md#email-channel
[ref-doc-concept-dependencies]: ../concepts/dependencies.md#required-object-storage-and-aws-ses
[ref-doc-reference-notification-templates]: ../reference/notification.md#email-templates
[ref-doc-reference-configuration-integrations]: ../reference/configuration.md#integration-triggers
[ref-doc-guide-notification]: notification.md
[ref-doc-guide-seed]: seed.md#run-one-seed
[ref-doc-production-setup-keys]: ../production.md#setup-keys-for-the-seeds
[ref-doc-installation]: ../getting-started/installation.md
