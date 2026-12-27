import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type { IUserImportByAdminEffect } from '@modules/user/interfaces/user.interface';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import { DatabaseService } from '@common/database/services/database.service';
import { DatabaseUnavailableException } from '@common/database/exceptions/database.unavailable.exception';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { EnumStorageConfirmStatus } from '@common/storage/enums/storage.enum';
import type { IStorageConfirmed } from '@common/storage/interfaces/storage.interface';
import { EnumFileStatusCodeError } from '@common/file/enums/file.status-code.enum';
import { FileImportException } from '@common/file/exceptions/file.import.exception';
import { FileExceedMaxDataImportException } from '@common/file/exceptions/file.exceed-max-data-import.exception';
import { FileRequiredExtractFirstException } from '@common/file/exceptions/file.required-extract-first.exception';
import { EnumUserProcess, EnumUserQueue } from '@modules/user/enums/user.enum';
import { UserImportEmailExistException } from '@modules/user/exceptions/user.import-email-exist.exception';
import { UserImportUsernameExistException } from '@modules/user/exceptions/user.import-username-exist.exception';
import { UserUsernameContainBadWordException } from '@modules/user/exceptions/user.username-contain-bad-word.exception';
import { UserImportKeyInvalidException } from '@modules/user/exceptions/user.import-key-invalid.exception';
import { UserImportSizeExceededException } from '@modules/user/exceptions/user.import-size-exceeded.exception';
import { UserImportContentInvalidException } from '@modules/user/exceptions/user.import-content-invalid.exception';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import type { UserImportRequestDto } from '@modules/user/dtos/request/user.import.request.dto';
import type {
    IUserImport,
    IUserImportUsernameChecks,
    IUserDeleteImportEffect,
} from '@modules/user/interfaces/user.interface';
import { UserImportService } from '@modules/user/services/user.import.service';
import { UserQueue } from '@modules/user/queues/user.queue';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { UserImportByAdminUseCase } from '@modules/user/use-cases/user.import-by-admin.use-case';
import {
    buildUser,
    buildRequestContext,
    buildApiKeyContext,
    buildUserContext,
    buildAuthJwtAccessContext,
} from '@test/unit/helpers/test.unit.request.helper';
import { EnumAppStatusCodeError } from '@app/enums/app.status-code.enum';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import {
    EnumTestUnitImportRefusalStep,
    stubImportRefusal,
} from '@test/unit/helpers/test.unit.user.helper';

describe('UserImportByAdminUseCase', () => {
    const userQueue: MockProxy<UserQueue> = mock<UserQueue>();
    const activityLogQueue: MockProxy<ActivityLogQueue> =
        mock<ActivityLogQueue>();
    const userImportService: MockProxy<UserImportService> =
        mock<UserImportService>();
    const databaseService: MockProxy<DatabaseService> = mock<DatabaseService>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const tx = mock<IDatabaseTransactionClient>();
    let useCase: UserImportByAdminUseCase;

    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const userContext = buildUserContext(
        buildUser('admin-bramble', 'admin-bramble@example.com')
    );
    const authContext = buildAuthJwtAccessContext(userContext.user.id);
    const key = `temporary/imports/users/${authContext.userId}/csv-bramble.csv`;
    const input = { key };
    const asset = { disk: EnumStorageDisk.private, key };
    const confirmed: IStorageConfirmed = {
        status: EnumStorageConfirmStatus.confirmed,
        asset: {
            ...asset,
            contentType: 'text/csv',
            size: 64,
            etag: null,
        },
        body: Buffer.from(
            'email;name;username\nbramble@example.com;;bramble2fox'
        ),
    };
    const importEffect: IUserImportByAdminEffect = {
        queue: EnumUserQueue.user,
        name: EnumUserProcess.importByAdmin,
        data: {
            rows: [
                {
                    username: 'bramble2fox',
                    encryptedEmail: 'encrypted-email',
                    name: null,
                },
            ],
            activityLog: {
                apiKeyId: apiKeyContext.apiKey.id,
                actorUserId: authContext.userId,
                workspaceId: null,
                requestLog: requestContext.requestLog,
            },
            created: null,
        },
        priority: EnumQueuePriority.medium,
        idempotencyKey: null,
    };
    const deleteEffect: IUserDeleteImportEffect = {
        queue: EnumUserQueue.user,
        name: EnumUserProcess.deleteImport,
        data: { userId: authContext.userId, ...asset },
        priority: EnumQueuePriority.low,
        idempotencyKey: null,
    };

    beforeEach(async () => {
        databaseService.withTransaction.mockImplementation(async fn => fn(tx));
        outboxService.addManyInTx.mockResolvedValue([
            'outbox-bramble',
            'outbox-delete',
        ]);
        activityLogQueue.toPayload.mockReturnValue(
            importEffect.data.activityLog
        );
        userQueue.importByAdminEffect.mockReturnValue(importEffect);
        userQueue.deleteImportEffect.mockReturnValue(deleteEffect);

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserImportByAdminUseCase,
                { provide: UserQueue, useValue: userQueue },
                { provide: ActivityLogQueue, useValue: activityLogQueue },
                { provide: UserImportService, useValue: userImportService },
                { provide: DatabaseService, useValue: databaseService },
                { provide: OutboxService, useValue: outboxService },
            ],
        }).compile();
        useCase = module.get(UserImportByAdminUseCase);
    });

    describe('execute', () => {
        const rows: UserImportRequestDto[] = [
            {
                username: 'bramble2fox',
                email: 'bramble@example.com' as Lowercase<string>,
            },
        ];
        const imported: IUserImport[] = [
            {
                username: 'bramble2fox',
                email: 'bramble@example.com',
                name: null,
            },
        ];
        const usernameChecks: IUserImportUsernameChecks = {
            existing: [],
            badWords: [false],
        };

        beforeEach(() => {
            userImportService.checkImportByAdmin.mockResolvedValue(confirmed);
            userImportService.assertImportConfirmedByAdmin.mockReturnValue(
                confirmed
            );
            userImportService.readImportRowsByAdmin.mockResolvedValue(rows);
            userImportService.getImportByAdminChecks.mockResolvedValue({
                existingEmails: [],
                usernameChecks,
            });
        });

        it('throws the key refusal, opens no transaction, and adds no delete row when the key lies outside the admin import scope or names no file', async () => {
            userImportService.checkImportByAdmin.mockRejectedValue(
                new UserImportKeyInvalidException()
            );

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    input
                )
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.importKeyInvalid,
            });
            expect(
                userImportService.assertImportConfirmedByAdmin
            ).not.toHaveBeenCalled();
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
            expect(
                userImportService.deleteRejectedImportInTx
            ).not.toHaveBeenCalled();
        });

        it('adds the import job and the csv delete in one addManyInTx and answers the import outbox id', async () => {
            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    input
                )
            ).resolves.toEqual({
                data: { outboxId: 'outbox-bramble' },
            });

            expect(userImportService.checkImportByAdmin).toHaveBeenCalledWith(
                authContext,
                { key }
            );
            expect(
                userImportService.assertImportConfirmedByAdmin
            ).toHaveBeenCalledWith(confirmed);
            expect(
                userImportService.readImportRowsByAdmin
            ).toHaveBeenCalledWith(confirmed.body);
            expect(activityLogQueue.toPayload).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                null
            );
            expect(userQueue.importByAdminEffect).toHaveBeenCalledWith(
                imported,
                importEffect.data.activityLog
            );
            expect(userQueue.deleteImportEffect).toHaveBeenCalledWith(
                authContext.userId,
                asset
            );
            expect(databaseService.withTransaction).toHaveBeenCalledTimes(1);
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                importEffect,
                deleteEffect,
            ]);
            expect(
                userImportService.deleteRejectedImportInTx
            ).not.toHaveBeenCalled();
        });

        it('runs the email, username, and row checks in order before the transaction', async () => {
            await useCase.execute(
                requestContext,
                apiKeyContext,
                authContext,
                input
            );

            expect(
                userImportService.getImportByAdminChecks
            ).toHaveBeenCalledWith(['bramble@example.com'], ['bramble2fox']);
            expect(
                userImportService.assertEmailsAvailable
            ).toHaveBeenCalledWith([]);
            expect(
                userImportService.assertImportByAdminRows
            ).toHaveBeenCalledWith(imported, usernameChecks);
            expect(
                userImportService.assertEmailsAvailable
            ).toHaveBeenCalledBefore(userImportService.assertImportByAdminRows);
            expect(
                userImportService.assertImportByAdminRows
            ).toHaveBeenCalledBefore(databaseService.withTransaction);
        });

        it('wraps a foreign failure in AppUnknownException and deletes nothing', async () => {
            userImportService.readImportRowsByAdmin.mockRejectedValue(
                new Error('parser crashed')
            );

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    input
                )
            ).rejects.toMatchObject({
                statusCode: EnumAppStatusCodeError.unknown,
            });
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });

        it('rethrows a database outage unchanged and adds no csv delete row', async () => {
            const outage = new DatabaseUnavailableException();
            stubImportRefusal(
                userImportService,
                EnumTestUnitImportRefusalStep.emails,
                outage
            );
            userImportService.isImportRefusal.mockReturnValue(false);

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    input
                )
            ).rejects.toBe(outage);

            expect(userImportService.isImportRefusal).toHaveBeenCalledWith(
                outage
            );
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
            expect(
                userImportService.deleteRejectedImportInTx
            ).not.toHaveBeenCalled();
        });

        it.each([
            [
                'the object is empty or not csv text',
                EnumTestUnitImportRefusalStep.confirmed,
                new UserImportContentInvalidException(),
                EnumUserStatusCodeError.importContentInvalid,
            ],
            [
                'the object is over the size cap',
                EnumTestUnitImportRefusalStep.confirmed,
                new UserImportSizeExceededException(),
                EnumUserStatusCodeError.importSizeExceeded,
            ],
            [
                'the csv holds no data row',
                EnumTestUnitImportRefusalStep.rows,
                new FileRequiredExtractFirstException(),
                EnumFileStatusCodeError.requiredExtractFirst,
            ],
            [
                'a row fails the schema',
                EnumTestUnitImportRefusalStep.rows,
                new FileImportException([{ row: 0, errors: [] }]),
                EnumFileStatusCodeError.importInvalid,
            ],
            [
                'the csv exceeds the row cap',
                EnumTestUnitImportRefusalStep.rows,
                new FileExceedMaxDataImportException(),
                EnumFileStatusCodeError.exceedMaxDataImport,
            ],
            [
                'an email is registered',
                EnumTestUnitImportRefusalStep.emails,
                new UserImportEmailExistException('bramble@example.com'),
                EnumUserStatusCodeError.importEmailExist,
            ],
            [
                'a username is taken or repeated in the file',
                EnumTestUnitImportRefusalStep.usernames,
                new UserImportUsernameExistException('bramble2fox'),
                EnumUserStatusCodeError.importUsernameExist,
            ],
            [
                'a username holds a bad word',
                EnumTestUnitImportRefusalStep.usernames,
                new UserUsernameContainBadWordException(),
                EnumUserStatusCodeError.usernameContainBadWord,
            ],
        ])(
            'commits the csv delete alone, then throws the refusal and adds no import job when %s',
            async (_label, step, error, statusCode) => {
                stubImportRefusal(userImportService, step, error);
                userImportService.isImportRefusal.mockReturnValue(true);

                await expect(
                    useCase.execute(
                        requestContext,
                        apiKeyContext,
                        authContext,
                        input
                    )
                ).rejects.toMatchObject({ module: error.module, statusCode });

                expect(
                    userImportService.assertImportConfirmedByAdmin
                ).toHaveBeenCalledWith(confirmed);
                expect(databaseService.withTransaction).toHaveBeenCalledTimes(
                    1
                );
                expect(
                    userImportService.deleteRejectedImportInTx
                ).toHaveBeenCalledWith(tx, authContext, asset);
                expect(userQueue.importByAdminEffect).not.toHaveBeenCalled();
                expect(outboxService.addManyInTx).not.toHaveBeenCalled();
            }
        );
    });
});
