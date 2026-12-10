import { HelperEncryptionService } from '@common/helper/services/helper.encryption.service';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import {
    EnumStorageDisk,
    EnumUserSocialProvider,
    EnumUserStatus,
} from '@generated/prisma-client/client';
import type { IActivityLogActorPayload } from '@modules/activity-log/interfaces/activity-log.interface';
import {
    EnumUserEncryptionPurpose,
    EnumUserProcess,
    EnumUserQueue,
} from '@modules/user/enums/user.enum';
import { UserQueue } from '@modules/user/queues/user.queue';
import { getQueueToken } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { TestUnitKitEncryptionSecret } from '@test/unit/helpers/test.unit.kit.helper';
import { buildRequestContext } from '@test/unit/helpers/test.unit.request.helper';
import type { Queue } from 'bullmq';
import type { MockProxy } from 'vitest-mock-extended';
import { mock } from 'vitest-mock-extended';

describe('UserQueue', () => {
    const userQueue: MockProxy<Queue> = mock<Queue>();
    const helperEncryptionService = new HelperEncryptionService();
    let queue: UserQueue;

    beforeEach(async () => {
        const module = await Test.createTestingModule({
            providers: [
                UserQueue,
                HelperEncryptionService,
                {
                    provide: ConfigService,
                    useValue: buildConfigService({
                        'app.encryptionSecret': TestUnitKitEncryptionSecret,
                    }),
                },
                {
                    provide: getQueueToken(EnumUserQueue.user),
                    useValue: userQueue,
                },
            ],
        }).compile();
        queue = module.get(UserQueue);
    });

    describe('deletePhotoEffect', () => {
        it('returns the low-priority deletePhoto effect carrying the user, disk, and key and no business key', () => {
            const effect = queue.deletePhotoEffect('user-persimmon', {
                key: 'photo-profile/user-persimmon/previous.png',
                disk: EnumStorageDisk.public,
            });

            expect(effect).toEqual({
                queue: EnumUserQueue.user,
                name: EnumUserProcess.deletePhoto,
                data: {
                    userId: 'user-persimmon',
                    disk: EnumStorageDisk.public,
                    key: 'photo-profile/user-persimmon/previous.png',
                },
                priority: EnumQueuePriority.low,
                idempotencyKey: null,
            });
        });
    });

    describe('deleteImportEffect', () => {
        it('returns the low-priority deleteImport effect carrying the user, disk, and key and no business key', () => {
            const effect = queue.deleteImportEffect('user-persimmon', {
                key: 'temporary/imports/users/user-persimmon/upload.csv',
                disk: EnumStorageDisk.private,
            });

            expect(effect).toEqual({
                queue: EnumUserQueue.user,
                name: EnumUserProcess.deleteImport,
                data: {
                    userId: 'user-persimmon',
                    disk: EnumStorageDisk.private,
                    key: 'temporary/imports/users/user-persimmon/upload.csv',
                },
                priority: EnumQueuePriority.low,
                idempotencyKey: null,
            });
        });
    });

    describe('importByAdminEffect', () => {
        it('returns the medium-priority importByAdmin effect sealing each row email against the actor id, created null, no business key', () => {
            const rows = [
                {
                    username: 'bramble2fox',
                    email: 'bramble@example.com',
                    name: null,
                },
            ];
            const activityLog: IActivityLogActorPayload = {
                actorUserId: 'admin-bramble',
                workspaceId: null,
                apiKeyId: 'api-key-1',
                requestLog: buildRequestContext().requestLog,
            };

            const effect = queue.importByAdminEffect(rows, activityLog);

            expect(effect).toEqual({
                queue: EnumUserQueue.user,
                name: EnumUserProcess.importByAdmin,
                data: {
                    rows: [
                        {
                            username: 'bramble2fox',
                            encryptedEmail: expect.any(String),
                            name: null,
                        },
                    ],
                    activityLog,
                    created: null,
                },
                priority: EnumQueuePriority.medium,
                idempotencyKey: null,
            });
            expect(effect.data.rows[0]).not.toHaveProperty('email');
            expect(
                helperEncryptionService.aes256Decrypt(
                    effect.data.rows[0]!.encryptedEmail,
                    TestUnitKitEncryptionSecret,
                    EnumUserEncryptionPurpose.import,
                    'admin-bramble'
                )
            ).toBe('bramble@example.com');
        });
    });

    describe('exportByAdminEffect', () => {
        it('returns the medium-priority exportByAdmin effect holding the filters and the activity payload given, exported null, no business key', () => {
            const activityLog: IActivityLogActorPayload = {
                actorUserId: 'admin-bramble',
                workspaceId: null,
                apiKeyId: 'api-key-1',
                requestLog: buildRequestContext().requestLog,
            };

            const effect = queue.exportByAdminEffect(
                [EnumUserStatus.active],
                'role-bramble',
                null,
                activityLog
            );

            expect(effect).toEqual({
                queue: EnumUserQueue.user,
                name: EnumUserProcess.exportByAdmin,
                data: {
                    status: [EnumUserStatus.active],
                    roleId: 'role-bramble',
                    countryId: null,
                    activityLog,
                    exported: null,
                },
                priority: EnumQueuePriority.medium,
                idempotencyKey: null,
            });
        });
    });

    describe('revokeSocialTokenEffect', () => {
        it('returns the low-priority revokeSocialToken effect carrying the stored ciphertext as given and no business key', () => {
            const effect = queue.revokeSocialTokenEffect(
                'user-bramble',
                EnumUserSocialProvider.socialGithub,
                'client-bramble',
                'sealed-bramble'
            );

            expect(effect).toEqual({
                queue: EnumUserQueue.user,
                name: EnumUserProcess.revokeSocialToken,
                data: {
                    userId: 'user-bramble',
                    provider: EnumUserSocialProvider.socialGithub,
                    tokenClientId: 'client-bramble',
                    encryptedToken: 'sealed-bramble',
                },
                priority: EnumQueuePriority.low,
                idempotencyKey: null,
            });
        });
    });

    describe('deleteSelfEffect', () => {
        it('returns the high-priority deleteSelf effect holding the user id, the owned workspace ids, and the activity payload only, no business key', () => {
            const activityLog: IActivityLogActorPayload = {
                actorUserId: 'user-bramble',
                workspaceId: null,
                apiKeyId: 'api-key-1',
                requestLog: buildRequestContext().requestLog,
            };

            const effect = queue.deleteSelfEffect(
                'user-bramble',
                ['workspace-one', 'workspace-two'],
                activityLog
            );

            expect(effect).toEqual({
                queue: EnumUserQueue.user,
                name: EnumUserProcess.deleteSelf,
                data: {
                    userId: 'user-bramble',
                    ownedWorkspaceIds: ['workspace-one', 'workspace-two'],
                    activityLog,
                },
                priority: EnumQueuePriority.high,
                idempotencyKey: null,
            });
        });
    });
});
