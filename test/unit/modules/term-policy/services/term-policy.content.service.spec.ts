import type { IActivityLogCreateManyEffect } from '@modules/activity-log/interfaces/activity-log.interface';
import { EnumFileExtension } from '@common/file/enums/file.enum';
import { EnumStorageConfirmStatus } from '@common/storage/enums/storage.enum';
import { ConfigService } from '@nestjs/config';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import type {
    IStorageConfirmed,
    IStorageConfirmRefused,
    IStorageAsset,
    IStorageSignedUpload,
} from '@common/storage/interfaces/storage.interface';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import { TermPolicyQueue } from '@modules/term-policy/queues/term-policy.queue';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { DatabaseService } from '@common/database/services/database.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import {
    EnumActivityLogAction,
    EnumQueueName,
    EnumTermPolicyStatus,
    EnumTermPolicyType,
} from '@generated/prisma-client/client';
import type { TermPolicy } from '@generated/prisma-client/client';
import { EnumTermPolicyProcess } from '@modules/term-policy/enums/term-policy.enum';
import { EnumActivityLogProcess } from '@modules/activity-log/enums/activity-log.enum';
import { TermPolicyContentService } from '@modules/term-policy/services/term-policy.content.service';
import { TermPolicyContentExistException } from '@modules/term-policy/exceptions/term-policy.content-exist.exception';
import { TermPolicyContentKeyInvalidException } from '@modules/term-policy/exceptions/term-policy.content-key-invalid.exception';
import { TermPolicyContentInvalidException } from '@modules/term-policy/exceptions/term-policy.content-invalid.exception';
import { TermPolicyContentNotFoundException } from '@modules/term-policy/exceptions/term-policy.content-not-found.exception';
import { TermPolicyNotFoundException } from '@modules/term-policy/exceptions/term-policy.not-found.exception';
import { TermPolicyStatusInvalidException } from '@modules/term-policy/exceptions/term-policy.status-invalid.exception';
import { EnumTermPolicyStatusCodeError } from '@modules/term-policy/enums/term-policy.status-code.enum';
import type {
    ITermPolicyContent,
    ITermPolicyContentCheck,
    ITermPolicyContentConfirm,
    ITermPolicyContentPrepared,
    ITermPolicyContentUploadPrepared,
    ITermPolicyDeleteContentEffect,
} from '@modules/term-policy/interfaces/term-policy.interface';
import { TermPolicyRepository } from '@modules/term-policy/repositories/term-policy.repository';
import { TermPolicyUtil } from '@modules/term-policy/utils/term-policy.util';
import {
    buildApiKeyContext,
    buildAuthJwtAccessContext,
} from '@test/unit/helpers/test.unit.request.helper';

describe('TermPolicyContentService', () => {
    const termPolicyRepository: MockProxy<TermPolicyRepository> =
        mock<TermPolicyRepository>();
    const storageObjectService: MockProxy<StorageObjectService> =
        mock<StorageObjectService>();
    const databaseService: MockProxy<DatabaseService> = mock<DatabaseService>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const activityLogQueue: MockProxy<ActivityLogQueue> =
        mock<ActivityLogQueue>();
    const termPolicyQueue: MockProxy<TermPolicyQueue> = mock<TermPolicyQueue>();
    const deleteEffect: ITermPolicyDeleteContentEffect = {
        queue: EnumQueueName.termPolicy,
        name: EnumTermPolicyProcess.deleteContent,
        data: {
            assets: [
                {
                    disk: EnumStorageDisk.public,
                    key: 'term-policies/privacy/v1/en/1.hbs',
                },
            ],
        },
        priority: EnumQueuePriority.low,
        idempotencyKey: null,
    };
    const head = Buffer.from('{{title}}');
    const tx: MockProxy<IDatabaseTransactionClient> =
        mock<IDatabaseTransactionClient>();
    const requestContext: IRequestContext = {
        requestLog: {
            userAgent: {
                ua: null,
                browser: null,
                cpu: null,
                device: null,
                engine: null,
                os: null,
            },
            ipAddress: '127.0.0.1',
            geoLocation: null,
        },
        language: 'en',
    };
    const apiKeyContext = buildApiKeyContext();
    const authContext = buildAuthJwtAccessContext('admin-1');
    const entryEffect: IActivityLogCreateManyEffect = {
        queue: EnumQueueName.activityLog,
        name: EnumActivityLogProcess.createMany,
        data: { rows: [] },
        priority: EnumQueuePriority.low,
        idempotencyKey: null,
    };
    const timestamp = new Date('2026-01-01T00:00:00.000Z');
    const activityMetadata = {
        termPolicyId: 'term-policy-1',
        termPolicyType: EnumTermPolicyType.privacy,
        termPolicyVersion: 1,
        timestamp,
    };

    const existingContent: ITermPolicyContent = {
        language: EnumMessageLanguage.en,
        key: 'term-policies/privacy/v1/en/asset.hbs',
        size: 1024,
        disk: EnumStorageDisk.public,
        contentType: 'text/plain',
        etag: null,
    };

    const uploadedItem: IStorageAsset = {
        key: 'term-policies/privacy/v1/en/2.hbs',
        size: 2048,
        disk: EnumStorageDisk.public,
        contentType: 'text/x-handlebars-template',
        etag: null,
    };

    const confirmedVerdict: IStorageConfirmed = {
        status: EnumStorageConfirmStatus.confirmed,
        asset: uploadedItem,
        body: head,
    };

    const draftTermPolicy: TermPolicy = {
        id: 'term-policy-1',
        type: EnumTermPolicyType.privacy,
        contents: [existingContent],
        version: 1,
        status: EnumTermPolicyStatus.draft,
        publishedAt: null,
        createdAt: timestamp,
        createdBy: null,
        updatedAt: timestamp,
        updatedBy: null,
    };

    const editedDraftTermPolicy: TermPolicy = {
        ...draftTermPolicy,
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    };

    const writtenTermPolicy: TermPolicy = {
        ...draftTermPolicy,
        version: 2,
    };

    const writtenMetadata = {
        ...activityMetadata,
        termPolicyVersion: 2,
    };

    const emptyDraftTermPolicy: TermPolicy = {
        ...draftTermPolicy,
        contents: [],
    };

    const invalidContentTermPolicy: TermPolicy = {
        ...draftTermPolicy,
        contents: [{ ...existingContent, language: 'xx' }],
    };

    const publishedTermPolicy: TermPolicy = {
        ...draftTermPolicy,
        status: EnumTermPolicyStatus.published,
        publishedAt: timestamp,
    };

    const contentMaxSizeInBytes = 4096;

    let service: TermPolicyContentService;

    beforeAll(() => {
        vi.useFakeTimers();
        vi.setSystemTime(timestamp);
    });

    afterAll(() => {
        vi.useRealTimers();
    });

    beforeEach(async () => {
        storageObjectService.confirm.mockResolvedValue(confirmedVerdict);
        activityLogQueue.recordEffect.mockReturnValue(entryEffect);
        termPolicyQueue.deleteContentEffect.mockReturnValue(deleteEffect);
        databaseService.withTransaction.mockImplementation(
            async fn => fn(tx) as never
        );

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                TermPolicyContentService,
                {
                    provide: TermPolicyRepository,
                    useValue: termPolicyRepository,
                },
                {
                    provide: StorageObjectService,
                    useValue: storageObjectService,
                },
                TermPolicyUtil,
                { provide: DatabaseService, useValue: databaseService },
                { provide: OutboxService, useValue: outboxService },
                { provide: ActivityLogQueue, useValue: activityLogQueue },
                { provide: TermPolicyQueue, useValue: termPolicyQueue },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService({
                        ...TestUnitKitConfigValues,
                        'termPolicy.uploadContentPathPattern':
                            'term-policies/{type}/v{version}',
                        'termPolicy.content.maxSizeInBytes':
                            contentMaxSizeInBytes,
                        'termPolicy.content.signedUploadExpiresInMs': 120_000,
                        'termPolicy.content.signedDownloadExpiresInMs': 300_000,
                    }),
                },
            ],
        }).compile();

        service = module.get(TermPolicyContentService);
    });

    describe('checkContent', () => {
        const confirm: ITermPolicyContentConfirm = {
            language: EnumMessageLanguage.en,
            key: uploadedItem.key,
        };

        it('refuses a content object whose bytes hold a NUL after the first 4100 bytes', async () => {
            storageObjectService.confirm.mockResolvedValue({
                status: EnumStorageConfirmStatus.invalidContent,
            });

            const check = await service.checkContent(confirm);

            expect(storageObjectService.confirm).toHaveBeenCalledWith(
                { key: confirm.key, disk: EnumStorageDisk.private },
                EnumFileExtension.hbs,
                contentMaxSizeInBytes
            );
            expect(() => service.assertContentConfirmed(check)).toThrow(
                expect.objectContaining({
                    module: 'termPolicy',
                    statusCode:
                        EnumTermPolicyStatusCodeError.contentTypeInvalid,
                })
            );
        });

        it('returns the confirmed verdict with the language and key', async () => {
            const confirmed = {
                status: EnumStorageConfirmStatus.confirmed,
                asset: uploadedItem,
                body: head,
            } as const;
            storageObjectService.confirm.mockResolvedValue(confirmed);

            const check = await service.checkContent(confirm);

            expect(check).toEqual({
                language: EnumMessageLanguage.en,
                key: confirm.key,
                confirm: confirmed,
            });
        });

        it('throws TermPolicyContentKeyInvalidException for a missing object', async () => {
            storageObjectService.confirm.mockResolvedValue({
                status: EnumStorageConfirmStatus.missing,
            });

            await expect(service.checkContent(confirm)).rejects.toMatchObject({
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentKeyInvalid,
            });
        });

        it('passes an exception of the storage kit through', async () => {
            const error = new TermPolicyNotFoundException();
            storageObjectService.confirm.mockRejectedValue(error);

            await expect(service.checkContent(confirm)).rejects.toBe(error);
        });
    });

    describe('assertContentConfirmed', () => {
        const check: ITermPolicyContentCheck = {
            language: EnumMessageLanguage.en,
            key: uploadedItem.key,
            confirm: {
                status: EnumStorageConfirmStatus.confirmed,
                asset: uploadedItem,
                body: head,
            },
        };

        it('returns the content carrying the size the storage provider reports', () => {
            expect(service.assertContentConfirmed(check)).toEqual({
                language: EnumMessageLanguage.en,
                ...uploadedItem,
            });
        });

        it.each<
            [IStorageConfirmRefused['status'], EnumTermPolicyStatusCodeError]
        >([
            [
                EnumStorageConfirmStatus.tooLarge,
                EnumTermPolicyStatusCodeError.contentSizeExceeded,
            ],
            [
                EnumStorageConfirmStatus.empty,
                EnumTermPolicyStatusCodeError.contentEmpty,
            ],
            [
                EnumStorageConfirmStatus.invalidContent,
                EnumTermPolicyStatusCodeError.contentTypeInvalid,
            ],
            [
                EnumStorageConfirmStatus.missing,
                EnumTermPolicyStatusCodeError.contentKeyInvalid,
            ],
        ])(
            'throws the term-policy exception of a %s refusal',
            (status, statusCode) => {
                expect(() =>
                    service.assertContentConfirmed({
                        ...check,
                        confirm: { status },
                    })
                ).toThrow(
                    expect.objectContaining({
                        module: 'termPolicy',
                        statusCode,
                    })
                );
            }
        );
    });

    describe('assertContentsConfirmed', () => {
        const confirmed: ITermPolicyContentCheck = {
            language: EnumMessageLanguage.en,
            key: uploadedItem.key,
            confirm: {
                status: EnumStorageConfirmStatus.confirmed,
                asset: uploadedItem,
                body: head,
            },
        };

        it('returns every confirmed content in order', () => {
            expect(service.assertContentsConfirmed([confirmed])).toEqual([
                { language: EnumMessageLanguage.en, ...uploadedItem },
            ]);
        });

        it('throws when one object is refused', () => {
            expect(() =>
                service.assertContentsConfirmed([
                    confirmed,
                    {
                        ...confirmed,
                        confirm: { status: EnumStorageConfirmStatus.tooLarge },
                    },
                ])
            ).toThrow(
                expect.objectContaining({
                    module: 'termPolicy',
                    statusCode:
                        EnumTermPolicyStatusCodeError.contentSizeExceeded,
                })
            );
        });
    });

    describe('toContentViews', () => {
        const otherContent: ITermPolicyContent = {
            ...existingContent,
            key: 'term-policies/privacy/v1/en/other.hbs',
        };

        it('returns the view of every content with the language kept', () => {
            storageObjectService.toAssetView.mockImplementation(asset =>
                asset === null
                    ? null
                    : {
                          key: asset.key,
                          contentType: asset.contentType,
                          size: asset.size,
                          url: `https://cdn.example.com/${asset.key}`,
                      }
            );

            const result = service.toContentViews([
                existingContent,
                otherContent,
            ]);

            expect(storageObjectService.toAssetView).toHaveBeenNthCalledWith(
                1,
                existingContent
            );
            expect(storageObjectService.toAssetView).toHaveBeenNthCalledWith(
                2,
                otherContent
            );
            expect(result).toEqual([
                {
                    key: existingContent.key,
                    contentType: existingContent.contentType,
                    size: existingContent.size,
                    url: `https://cdn.example.com/${existingContent.key}`,
                    language: EnumMessageLanguage.en,
                },
                {
                    key: otherContent.key,
                    contentType: otherContent.contentType,
                    size: otherContent.size,
                    url: `https://cdn.example.com/${otherContent.key}`,
                    language: EnumMessageLanguage.en,
                },
            ]);
        });

        it('throws TermPolicyContentInvalidException for an unknown language', () => {
            expect(() =>
                service.toContentViews(invalidContentTermPolicy.contents)
            ).toThrow(
                expect.objectContaining({
                    module: 'termPolicy',
                    statusCode: EnumTermPolicyStatusCodeError.contentInvalid,
                })
            );
            expect(storageObjectService.toAssetView).not.toHaveBeenCalled();
        });
    });

    describe('deleteRejectedContentInTx', () => {
        it('adds one delete effect holding only the refused keys on the private disk', async () => {
            const accepted: ITermPolicyContentCheck = {
                language: EnumMessageLanguage.en,
                key: 'term-policies/a.hbs',
                confirm: {
                    status: EnumStorageConfirmStatus.confirmed,
                    asset: uploadedItem,
                    body: head,
                },
            };
            const oversize: ITermPolicyContentCheck = {
                ...accepted,
                key: 'term-policies/b.hbs',
                confirm: { status: EnumStorageConfirmStatus.tooLarge },
            };
            const refused: ITermPolicyContentCheck = {
                ...accepted,
                key: 'term-policies/c.hbs',
                confirm: { status: EnumStorageConfirmStatus.invalidContent },
            };

            await service.deleteRejectedContentInTx(tx, [
                accepted,
                oversize,
                refused,
            ]);

            expect(termPolicyQueue.deleteContentEffect).toHaveBeenCalledWith([
                { key: oversize.key, disk: EnumStorageDisk.private },
                { key: refused.key, disk: EnumStorageDisk.private },
            ]);
            expect(outboxService.addInTx).toHaveBeenCalledExactlyOnceWith(
                tx,
                deleteEffect
            );
        });
    });

    describe('generateContentPresignByAdmin', () => {
        it('throws TermPolicyContentSizeExceededException above the configured maximum', async () => {
            const promise = service.generateContentPresignByAdmin({
                language: EnumMessageLanguage.en,
                size: contentMaxSizeInBytes + 1,
                type: EnumTermPolicyType.privacy,
                version: 1,
            });

            await expect(promise).rejects.toMatchObject({
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentSizeExceeded,
            });
            expect(
                storageObjectService.createSignedUpload
            ).not.toHaveBeenCalled();
        });

        it('presigns a size at the configured maximum', async () => {
            termPolicyRepository.findStatusByVersionAndType.mockResolvedValue(
                null
            );
            const presign: IStorageSignedUpload = {
                key: 'term-policies/privacy/v1/en/abc123.hbs',
                url: 'https://s3.example.com/presign',
                method: 'PUT',
                headers: {},
                expiresInMs: 120_000,
            };
            storageObjectService.createSignedUpload.mockResolvedValue(presign);

            const result = await service.generateContentPresignByAdmin({
                language: EnumMessageLanguage.en,
                size: contentMaxSizeInBytes,
                type: EnumTermPolicyType.privacy,
                version: 1,
            });

            expect(result).toBe(presign);
        });

        it('throws TermPolicyStatusInvalidException when the version is already published', async () => {
            termPolicyRepository.findStatusByVersionAndType.mockResolvedValue(
                EnumTermPolicyStatus.published
            );

            const promise = service.generateContentPresignByAdmin({
                language: EnumMessageLanguage.en,
                size: 1024,
                type: EnumTermPolicyType.privacy,
                version: 1,
            });

            await expect(promise).rejects.toMatchObject({
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.statusInvalid,
            });
        });

        it('returns the presign for a new draft version', async () => {
            termPolicyRepository.findStatusByVersionAndType.mockResolvedValue(
                null
            );
            const presign: IStorageSignedUpload = {
                key: 'term-policies/privacy/v1/en/abc123.hbs',
                url: 'https://s3.example.com/presign',
                method: 'PUT',
                headers: {},
                expiresInMs: 120_000,
            };
            storageObjectService.createSignedUpload.mockResolvedValue(presign);

            const result = await service.generateContentPresignByAdmin({
                language: EnumMessageLanguage.en,
                size: 1024,
                type: EnumTermPolicyType.privacy,
                version: 1,
            });

            expect(result).toBe(presign);
            expect(
                storageObjectService.createSignedUpload
            ).toHaveBeenCalledWith(
                {
                    disk: EnumStorageDisk.private,
                    scopePrefix: 'term-policies/privacy/v1/en/',
                },
                {
                    extension: EnumFileExtension.hbs,
                    size: 1024,
                    expiresInMs: 120_000,
                }
            );
        });
    });

    describe('prepareUpdateContentByAdmin', () => {
        const content: ITermPolicyContentConfirm = {
            language: EnumMessageLanguage.en,
            key: 'term-policies/privacy/v1/en/2.hbs',
        };

        beforeEach(() => {
            termPolicyRepository.findOneById.mockResolvedValue(draftTermPolicy);
        });

        it('throws TermPolicyNotFoundException when the term policy does not exist', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(null);

            await expect(
                service.prepareUpdateContentByAdmin('term-policy-1', content)
            ).rejects.toMatchObject({
                constructor: TermPolicyNotFoundException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.notFound,
            });
        });

        it('throws TermPolicyStatusInvalidException when the term policy is published', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(
                publishedTermPolicy
            );

            await expect(
                service.prepareUpdateContentByAdmin('term-policy-1', content)
            ).rejects.toMatchObject({
                constructor: TermPolicyStatusInvalidException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.statusInvalid,
            });
        });

        it('throws TermPolicyContentKeyInvalidException when the key is outside the policy path', async () => {
            await expect(
                service.prepareUpdateContentByAdmin('term-policy-1', {
                    ...content,
                    key: 'other/path/en.hbs',
                })
            ).rejects.toMatchObject({
                constructor: TermPolicyContentKeyInvalidException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentKeyInvalid,
            });
            expect(storageObjectService.confirm).not.toHaveBeenCalled();
        });

        it('throws TermPolicyContentInvalidException when the stored contents are invalid', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(
                invalidContentTermPolicy
            );

            await expect(
                service.prepareUpdateContentByAdmin('term-policy-1', content)
            ).rejects.toMatchObject({
                constructor: TermPolicyContentInvalidException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentInvalid,
            });
        });

        it('throws TermPolicyContentNotFoundException when the language is absent', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(
                emptyDraftTermPolicy
            );

            await expect(
                service.prepareUpdateContentByAdmin('term-policy-1', content)
            ).rejects.toMatchObject({
                constructor: TermPolicyContentNotFoundException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentNotFound,
            });
            expect(storageObjectService.confirm).not.toHaveBeenCalled();
        });

        it('throws TermPolicyContentKeyInvalidException when the object is missing', async () => {
            storageObjectService.confirm.mockResolvedValue({
                status: EnumStorageConfirmStatus.missing,
            });

            await expect(
                service.prepareUpdateContentByAdmin('term-policy-1', content)
            ).rejects.toMatchObject({
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentKeyInvalid,
            });
        });

        it('returns the draft, its contents, the existing content, and the confirm verdict', async () => {
            const result = await service.prepareUpdateContentByAdmin(
                'term-policy-1',
                content
            );

            expect(result).toEqual({
                termPolicy: draftTermPolicy,
                contents: [existingContent],
                existingContent,
                checks: [
                    {
                        language: EnumMessageLanguage.en,
                        key: content.key,
                        confirm: confirmedVerdict,
                    },
                ],
            });
        });

        it('returns the refused verdict for an oversize object without throwing', async () => {
            storageObjectService.confirm.mockResolvedValue({
                status: EnumStorageConfirmStatus.tooLarge,
            });

            const result = await service.prepareUpdateContentByAdmin(
                'term-policy-1',
                content
            );

            expect(result.checks).toEqual([
                {
                    language: EnumMessageLanguage.en,
                    key: content.key,
                    confirm: { status: EnumStorageConfirmStatus.tooLarge },
                },
            ]);
        });
    });

    describe('updateContentByAdminInTx', () => {
        const replacingContent: ITermPolicyContent = {
            ...existingContent,
            key: 'term-policies/privacy/v1/en/2.hbs',
        };
        const replacing: ITermPolicyContentUploadPrepared<ITermPolicyContent> =
            {
                termPolicy: draftTermPolicy,
                contents: [existingContent],
                existingContent,
                checks: [
                    {
                        language: EnumMessageLanguage.en,
                        key: replacingContent.key,
                        confirm: confirmedVerdict,
                    },
                ],
            };

        beforeEach(() => {
            termPolicyRepository.updateContentInTx.mockResolvedValue(
                writtenTermPolicy
            );
        });

        it('passes the contents, the mapped content, and the updatedAt of the draft to the guarded write on the tx', async () => {
            await service.updateContentByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                replacing,
                replacingContent
            );

            expect(termPolicyRepository.updateContentInTx).toHaveBeenCalledWith(
                tx,
                'term-policy-1',
                [existingContent],
                replacingContent,
                draftTermPolicy.updatedAt
            );
        });

        it('adds a delete effect with the replaced asset after the write', async () => {
            await service.updateContentByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                replacing,
                replacingContent
            );

            expect(termPolicyQueue.deleteContentEffect).toHaveBeenCalledWith([
                existingContent,
            ]);
            expect(outboxService.addManyInTx).toHaveBeenCalledTimes(1);
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                deleteEffect,
                entryEffect,
            ]);
            expect(outboxService.addManyInTx).toHaveBeenCalledAfter(
                termPolicyRepository.updateContentInTx
            );
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

        it('adds a delete effect when the update keeps the key on another disk', async () => {
            await service.updateContentByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                replacing,
                { ...existingContent, disk: EnumStorageDisk.private }
            );

            expect(termPolicyQueue.deleteContentEffect).toHaveBeenCalledWith([
                existingContent,
            ]);
        });

        it('adds no delete effect when the update keeps the disk and key', async () => {
            await service.updateContentByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                replacing,
                existingContent
            );

            expect(outboxService.addManyInTx).toHaveBeenCalledTimes(1);
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                entryEffect,
            ]);
        });

        it('adds the update-content entry from the written row on the same tx after the write', async () => {
            await service.updateContentByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                replacing,
                replacingContent
            );

            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                {
                    action: EnumActivityLogAction.adminTermPolicyContentUpdated,
                    metadata: writtenMetadata,
                }
            );
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(
                tx,
                expect.arrayContaining([entryEffect])
            );
        });

        it('passes the exception the guarded write rejects with and adds no row', async () => {
            const failure = new TermPolicyStatusInvalidException();
            termPolicyRepository.updateContentInTx.mockRejectedValue(failure);

            await expect(
                service.updateContentByAdminInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    authContext,
                    replacing,
                    replacingContent
                )
            ).rejects.toBe(failure);
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
        });
    });

    describe('prepareAddContentByAdmin', () => {
        const content: ITermPolicyContentConfirm = {
            language: EnumMessageLanguage.en,
            key: 'term-policies/privacy/v1/en/2.hbs',
        };

        beforeEach(() => {
            termPolicyRepository.findOneById.mockResolvedValue(
                emptyDraftTermPolicy
            );
        });

        it('throws TermPolicyNotFoundException when the term policy does not exist', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(null);

            await expect(
                service.prepareAddContentByAdmin('term-policy-1', content)
            ).rejects.toMatchObject({
                constructor: TermPolicyNotFoundException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.notFound,
            });
        });

        it('throws TermPolicyContentKeyInvalidException when the key is outside the policy path', async () => {
            await expect(
                service.prepareAddContentByAdmin('term-policy-1', {
                    ...content,
                    key: 'other/path/en.hbs',
                })
            ).rejects.toMatchObject({
                constructor: TermPolicyContentKeyInvalidException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentKeyInvalid,
            });
        });

        it('throws TermPolicyContentInvalidException when the stored contents are invalid', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(
                invalidContentTermPolicy
            );

            await expect(
                service.prepareAddContentByAdmin('term-policy-1', content)
            ).rejects.toMatchObject({
                constructor: TermPolicyContentInvalidException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentInvalid,
            });
        });

        it('throws TermPolicyContentExistException when the language is already present', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(draftTermPolicy);

            await expect(
                service.prepareAddContentByAdmin('term-policy-1', content)
            ).rejects.toMatchObject({
                constructor: TermPolicyContentExistException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentExist,
            });
        });

        it('throws TermPolicyContentKeyInvalidException when the object is missing', async () => {
            storageObjectService.confirm.mockResolvedValue({
                status: EnumStorageConfirmStatus.missing,
            });

            await expect(
                service.prepareAddContentByAdmin('term-policy-1', content)
            ).rejects.toMatchObject({
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentKeyInvalid,
            });
        });

        it('returns the refused verdict for content that is not a text template without throwing', async () => {
            storageObjectService.confirm.mockResolvedValue({
                status: EnumStorageConfirmStatus.invalidContent,
            });

            const result = await service.prepareAddContentByAdmin(
                'term-policy-1',
                content
            );

            expect(result.checks).toEqual([
                {
                    language: EnumMessageLanguage.en,
                    key: content.key,
                    confirm: {
                        status: EnumStorageConfirmStatus.invalidContent,
                    },
                },
            ]);
        });

        it('returns the draft, its contents, a null existing content, and the confirm verdict', async () => {
            const result = await service.prepareAddContentByAdmin(
                'term-policy-1',
                content
            );

            expect(result).toEqual({
                termPolicy: emptyDraftTermPolicy,
                contents: [],
                existingContent: null,
                checks: [
                    {
                        language: EnumMessageLanguage.en,
                        key: content.key,
                        confirm: confirmedVerdict,
                    },
                ],
            });
        });
    });

    describe('addContentByAdminInTx', () => {
        const addingContent: ITermPolicyContent = {
            ...existingContent,
            key: 'term-policies/privacy/v1/en/2.hbs',
        };
        const adding: ITermPolicyContentUploadPrepared<null> = {
            termPolicy: emptyDraftTermPolicy,
            contents: [],
            existingContent: null,
            checks: [
                {
                    language: EnumMessageLanguage.en,
                    key: addingContent.key,
                    confirm: confirmedVerdict,
                },
            ],
        };

        beforeEach(() => {
            termPolicyRepository.addContentInTx.mockResolvedValue(
                writtenTermPolicy
            );
        });

        it('adds the mapped content to the draft on the tx', async () => {
            await service.addContentByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                adding,
                addingContent
            );

            expect(termPolicyRepository.addContentInTx).toHaveBeenCalledWith(
                tx,
                'term-policy-1',
                addingContent
            );
        });

        it('adds the add-content entry from the written row on the same tx after the write', async () => {
            await service.addContentByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                adding,
                addingContent
            );

            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                {
                    action: EnumActivityLogAction.adminTermPolicyContentAdded,
                    metadata: writtenMetadata,
                }
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entryEffect);
            expect(outboxService.addInTx).toHaveBeenCalledAfter(
                termPolicyRepository.addContentInTx
            );
        });

        it('passes the exception the guarded write rejects with and adds no row', async () => {
            const failure = new TermPolicyStatusInvalidException();
            termPolicyRepository.addContentInTx.mockRejectedValue(failure);

            await expect(
                service.addContentByAdminInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    authContext,
                    adding,
                    addingContent
                )
            ).rejects.toBe(failure);
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });
    });

    describe('prepareRemoveContentByAdmin', () => {
        beforeEach(() => {
            termPolicyRepository.findOneById.mockResolvedValue(draftTermPolicy);
        });

        it('throws TermPolicyNotFoundException when the term policy does not exist', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(null);

            await expect(
                service.prepareRemoveContentByAdmin(
                    'term-policy-1',
                    EnumMessageLanguage.en
                )
            ).rejects.toMatchObject({
                constructor: TermPolicyNotFoundException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.notFound,
            });
        });

        it('throws TermPolicyStatusInvalidException when the term policy is published', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(
                publishedTermPolicy
            );

            await expect(
                service.prepareRemoveContentByAdmin(
                    'term-policy-1',
                    EnumMessageLanguage.en
                )
            ).rejects.toMatchObject({
                constructor: TermPolicyStatusInvalidException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.statusInvalid,
            });
        });

        it('throws TermPolicyContentInvalidException when the stored contents are invalid', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(
                invalidContentTermPolicy
            );

            await expect(
                service.prepareRemoveContentByAdmin(
                    'term-policy-1',
                    EnumMessageLanguage.en
                )
            ).rejects.toMatchObject({
                constructor: TermPolicyContentInvalidException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentInvalid,
            });
        });

        it('throws TermPolicyContentNotFoundException when the language is absent', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(
                emptyDraftTermPolicy
            );

            await expect(
                service.prepareRemoveContentByAdmin(
                    'term-policy-1',
                    EnumMessageLanguage.en
                )
            ).rejects.toMatchObject({
                constructor: TermPolicyContentNotFoundException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentNotFound,
            });
        });

        it('returns the draft, its contents, and the existing content', async () => {
            const result = await service.prepareRemoveContentByAdmin(
                'term-policy-1',
                EnumMessageLanguage.en
            );

            expect(result).toEqual({
                termPolicy: draftTermPolicy,
                contents: [existingContent],
                existingContent,
            });
        });
    });

    describe('removeContentByAdminInTx', () => {
        const removing: ITermPolicyContentPrepared<ITermPolicyContent> = {
            termPolicy: editedDraftTermPolicy,
            contents: [existingContent],
            existingContent,
        };

        beforeEach(() => {
            termPolicyRepository.removeContentInTx.mockResolvedValue(
                writtenTermPolicy
            );
        });

        it('passes the contents, the language, and the updatedAt of the draft to the guarded write on the tx', async () => {
            await service.removeContentByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                removing
            );

            expect(termPolicyRepository.removeContentInTx).toHaveBeenCalledWith(
                tx,
                'term-policy-1',
                [existingContent],
                EnumMessageLanguage.en,
                editedDraftTermPolicy.updatedAt
            );
        });

        it('adds a delete effect with the removed asset after the write', async () => {
            await service.removeContentByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                removing
            );

            expect(termPolicyQueue.deleteContentEffect).toHaveBeenCalledWith([
                existingContent,
            ]);
            expect(outboxService.addManyInTx).toHaveBeenCalledTimes(1);
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                deleteEffect,
                entryEffect,
            ]);
            expect(outboxService.addManyInTx).toHaveBeenCalledAfter(
                termPolicyRepository.removeContentInTx
            );
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

        it('adds the remove-content entry from the written row on the same tx after the write', async () => {
            await service.removeContentByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                removing
            );

            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                {
                    action: EnumActivityLogAction.adminTermPolicyContentRemoved,
                    metadata: writtenMetadata,
                }
            );
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(
                tx,
                expect.arrayContaining([entryEffect])
            );
        });

        it('passes the exception the guarded write rejects with and adds no row', async () => {
            const failure = new TermPolicyStatusInvalidException();
            termPolicyRepository.removeContentInTx.mockRejectedValue(failure);

            await expect(
                service.removeContentByAdminInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    authContext,
                    removing
                )
            ).rejects.toBe(failure);
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
        });
    });

    describe('getContentByAdmin', () => {
        it('throws TermPolicyNotFoundException when the term policy does not exist', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(null);

            await expect(
                service.getContentByAdmin(
                    'term-policy-1',
                    EnumMessageLanguage.en
                )
            ).rejects.toMatchObject({
                constructor: TermPolicyNotFoundException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.notFound,
            });
        });

        it('throws TermPolicyContentInvalidException when the stored contents are invalid', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(
                invalidContentTermPolicy
            );

            await expect(
                service.getContentByAdmin(
                    'term-policy-1',
                    EnumMessageLanguage.en
                )
            ).rejects.toMatchObject({
                constructor: TermPolicyContentInvalidException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentInvalid,
            });
        });

        it('throws TermPolicyContentNotFoundException when the language is absent', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(
                emptyDraftTermPolicy
            );

            await expect(
                service.getContentByAdmin(
                    'term-policy-1',
                    EnumMessageLanguage.en
                )
            ).rejects.toMatchObject({
                constructor: TermPolicyContentNotFoundException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.contentNotFound,
            });
        });

        it('returns the presign for the existing content', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(draftTermPolicy);
            const presign = {
                url: 'https://storage.example.com/content',
                expiresInMs: 300_000,
            };
            storageObjectService.signedDownload.mockResolvedValue(presign);

            const result = await service.getContentByAdmin(
                'term-policy-1',
                EnumMessageLanguage.en
            );

            expect(result).toBe(presign);
            expect(storageObjectService.signedDownload).toHaveBeenCalledWith(
                existingContent,
                { expiresInMs: 300_000 }
            );
        });
    });

    describe('getDraftById', () => {
        it('returns the term policy when it exists and is a draft', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(draftTermPolicy);

            const result = await service.getDraftById('term-policy-1');

            expect(result).toBe(draftTermPolicy);
            expect(termPolicyRepository.findOneById).toHaveBeenCalledWith(
                'term-policy-1'
            );
        });

        it('throws TermPolicyNotFoundException when the term policy does not exist', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(null);

            await expect(
                service.getDraftById('term-policy-1')
            ).rejects.toMatchObject({
                constructor: TermPolicyNotFoundException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.notFound,
            });
        });

        it('throws TermPolicyStatusInvalidException when the term policy is published', async () => {
            termPolicyRepository.findOneById.mockResolvedValue(
                publishedTermPolicy
            );

            await expect(
                service.getDraftById('term-policy-1')
            ).rejects.toMatchObject({
                constructor: TermPolicyStatusInvalidException,
                module: 'termPolicy',
                statusCode: EnumTermPolicyStatusCodeError.statusInvalid,
            });
        });
    });

    describe('getContentByLanguage', () => {
        it('returns the content matching the language', () => {
            expect(
                service['getContentByLanguage'](
                    [existingContent],
                    EnumMessageLanguage.en
                )
            ).toBe(existingContent);
        });

        it('returns null when no content matches the language', () => {
            expect(
                service['getContentByLanguage']([], EnumMessageLanguage.en)
            ).toBeNull();
        });
    });

    describe('isContentSizeAllowed', () => {
        it('returns false for an empty object', () => {
            expect(service['isContentSizeAllowed'](0)).toBe(false);
        });

        it('returns true at the configured maximum', () => {
            expect(service['isContentSizeAllowed'](4096)).toBe(true);
        });

        it('returns false above the configured maximum', () => {
            expect(service['isContentSizeAllowed'](4097)).toBe(false);
        });
    });
});
