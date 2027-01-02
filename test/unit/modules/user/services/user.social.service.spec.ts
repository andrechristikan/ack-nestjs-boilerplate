import { setImmediate } from 'node:timers/promises';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { HelperEncryptionService } from '@common/helper/services/helper.encryption.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import {
    EnumQueueName,
    EnumUserSocialProvider,
} from '@generated/prisma-client/client';
import type { UserSocial } from '@generated/prisma-client/client';
import { EnumAuthStatusCodeError } from '@modules/auth/enums/auth.status-code.enum';
import {
    EnumUserEncryptionPurpose,
    EnumUserProcess,
} from '@modules/user/enums/user.enum';
import type {
    IUserRevokeSocialTokenEffect,
    IUserSocialCreate,
} from '@modules/user/interfaces/user.interface';
import { UserQueue } from '@modules/user/queues/user.queue';
import { UserSocialRepository } from '@modules/user/repositories/user.social.repository';
import { UserSocialService } from '@modules/user/services/user.social.service';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { buildDeferred } from '@test/unit/helpers/test.unit.deferred.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitEncryptionSecret,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';

describe('UserSocialService', () => {
    const userSocialRepository: MockProxy<UserSocialRepository> =
        mock<UserSocialRepository>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const userQueue: MockProxy<UserQueue> = mock<UserQueue>();
    const helperEncryptionService = new HelperEncryptionService();
    let service: UserSocialService;

    const tx: MockProxy<IDatabaseTransactionClient> =
        mock<IDatabaseTransactionClient>();
    const social: UserSocial = {
        id: 'social-bramble',
        userId: 'user-bramble',
        provider: EnumUserSocialProvider.socialGoogle,
        subject: 'subject-bramble',
        encryptedToken: null,
        tokenClientId: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserSocialService,
                {
                    provide: UserSocialRepository,
                    useValue: userSocialRepository,
                },
                { provide: OutboxService, useValue: outboxService },
                { provide: UserQueue, useValue: userQueue },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
            ],
        }).compile();
        service = module.get(UserSocialService);
    });

    describe('getUserIdBySubject', () => {
        it('returns the id of the user linked to the subject', async () => {
            userSocialRepository.findOneByProviderAndSubject.mockResolvedValue(
                social
            );

            await expect(
                service.getUserIdBySubject(
                    EnumUserSocialProvider.socialGoogle,
                    'subject-bramble'
                )
            ).resolves.toBe('user-bramble');

            expect(
                userSocialRepository.findOneByProviderAndSubject
            ).toHaveBeenCalledWith(
                EnumUserSocialProvider.socialGoogle,
                'subject-bramble'
            );
        });

        it('returns null when no link holds the subject', async () => {
            userSocialRepository.findOneByProviderAndSubject.mockResolvedValue(
                null
            );

            await expect(
                service.getUserIdBySubject(
                    EnumUserSocialProvider.socialGoogle,
                    'subject-bramble'
                )
            ).resolves.toBeNull();
        });
    });

    describe('assertLinkable', () => {
        it('resolves when the user holds no link for the provider', async () => {
            userSocialRepository.findOneByUserAndProvider.mockResolvedValue(
                null
            );

            await expect(
                service.assertLinkable(
                    'user-bramble',
                    EnumUserSocialProvider.socialGoogle
                )
            ).resolves.toBeUndefined();

            expect(
                userSocialRepository.findOneByUserAndProvider
            ).toHaveBeenCalledWith(
                'user-bramble',
                EnumUserSocialProvider.socialGoogle
            );
        });

        it('throws the google invalid exception when the user holds a google link', async () => {
            userSocialRepository.findOneByUserAndProvider.mockResolvedValue(
                social
            );

            await expect(
                service.assertLinkable(
                    'user-bramble',
                    EnumUserSocialProvider.socialGoogle
                )
            ).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGoogleInvalid,
                rawError: 'Provider subject does not match the linked account',
            });
        });

        it('throws the github invalid exception when the user holds a github link', async () => {
            userSocialRepository.findOneByUserAndProvider.mockResolvedValue({
                ...social,
                provider: EnumUserSocialProvider.socialGithub,
            });

            await expect(
                service.assertLinkable(
                    'user-bramble',
                    EnumUserSocialProvider.socialGithub
                )
            ).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGithubInvalid,
                rawError: 'Provider subject does not match the linked account',
            });
        });
    });

    describe('linkInTx', () => {
        it('creates the link with the token sealed by the purpose and the user id', async () => {
            const created: IUserSocialCreate[] = [];
            userSocialRepository.createInTx.mockImplementation(
                async (_tx, data) => {
                    created.push(data);
                }
            );

            await service.linkInTx(
                tx,
                'user-bramble',
                EnumUserSocialProvider.socialGoogle,
                'subject-bramble',
                'refresh-token-bramble',
                'client-bramble',
                'user-bramble'
            );

            expect(userSocialRepository.createInTx).toHaveBeenCalledWith(tx, {
                userId: 'user-bramble',
                provider: EnumUserSocialProvider.socialGoogle,
                subject: 'subject-bramble',
                encryptedToken: expect.any(String),
                tokenClientId: 'client-bramble',
                createdBy: 'user-bramble',
            });
            expect(
                helperEncryptionService.aes256Decrypt(
                    created[0]!.encryptedToken!,
                    TestUnitKitEncryptionSecret,
                    EnumUserEncryptionPurpose.socialToken,
                    'user-bramble'
                )
            ).toBe('refresh-token-bramble');
        });

        it('creates the link with both token columns null for a null token', async () => {
            userSocialRepository.createInTx.mockResolvedValue();

            await service.linkInTx(
                tx,
                'user-bramble',
                EnumUserSocialProvider.socialGoogle,
                'subject-bramble',
                null,
                'client-bramble',
                'user-bramble'
            );

            expect(userSocialRepository.createInTx).toHaveBeenCalledWith(tx, {
                userId: 'user-bramble',
                provider: EnumUserSocialProvider.socialGoogle,
                subject: 'subject-bramble',
                encryptedToken: null,
                tokenClientId: null,
                createdBy: 'user-bramble',
            });
        });
    });

    describe('updateTokenInTx', () => {
        it('writes the sealed new token and the client id with the user id as updatedBy and adds no effect', async () => {
            const sealed: string[] = [];
            userSocialRepository.updateTokenInTx.mockImplementation(
                async (_tx, _userId, _provider, encryptedToken) => {
                    sealed.push(encryptedToken);
                }
            );

            await service.updateTokenInTx(
                tx,
                'user-bramble',
                EnumUserSocialProvider.socialGoogle,
                'new-token-bramble',
                'new-client-bramble'
            );

            expect(userSocialRepository.updateTokenInTx).toHaveBeenCalledTimes(
                1
            );
            expect(userSocialRepository.updateTokenInTx).toHaveBeenCalledWith(
                tx,
                'user-bramble',
                EnumUserSocialProvider.socialGoogle,
                expect.any(String),
                'new-client-bramble',
                'user-bramble'
            );
            expect(
                helperEncryptionService.aes256Decrypt(
                    sealed[0]!,
                    TestUnitKitEncryptionSecret,
                    EnumUserEncryptionPurpose.socialToken,
                    'user-bramble'
                )
            ).toBe('new-token-bramble');
            expect(userQueue.revokeSocialTokenEffect).not.toHaveBeenCalled();
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

        it('writes nothing for a null token', async () => {
            await service.updateTokenInTx(
                tx,
                'user-bramble',
                EnumUserSocialProvider.socialGoogle,
                null,
                'client-bramble'
            );

            expect(userSocialRepository.updateTokenInTx).not.toHaveBeenCalled();
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });
    });

    describe('getListCursor', () => {
        it('delegates the user id and the params to the repository', async () => {
            const pagination = {
                limit: 20,
                orderBy: [],
                fingerprint: 'aaaaaaaaaaaaaaaa',
            };
            const page = {
                type: EnumPaginationType.cursor as const,
                perPage: 20,
                hasNext: false,
                data: [
                    {
                        id: social.id,
                        provider: social.provider,
                        createdAt: social.createdAt,
                        updatedAt: social.updatedAt,
                    },
                ],
            };
            userSocialRepository.findWithPaginationCursor.mockResolvedValue(
                page
            );

            const result = await service.getListCursor(
                'user-bramble',
                pagination
            );

            expect(result).toBe(page);
            expect(
                userSocialRepository.findWithPaginationCursor
            ).toHaveBeenCalledWith('user-bramble', pagination);
        });
    });

    describe('decryptToken', () => {
        it('returns the token linkInTx sealed', async () => {
            const created: IUserSocialCreate[] = [];
            userSocialRepository.createInTx.mockImplementation(
                async (_tx, data) => {
                    created.push(data);
                }
            );
            await service.linkInTx(
                tx,
                'user-bramble',
                EnumUserSocialProvider.socialGoogle,
                'subject-bramble',
                'refresh-token-bramble',
                'client-bramble',
                'user-bramble'
            );

            expect(
                service.decryptToken(
                    'user-bramble',
                    created[0]!.encryptedToken!
                )
            ).toBe('refresh-token-bramble');
        });
    });

    describe('removeByUserInTx', () => {
        const effect: IUserRevokeSocialTokenEffect = {
            queue: EnumQueueName.user,
            name: EnumUserProcess.revokeSocialToken,
            data: {
                userId: 'user-bramble',
                provider: EnumUserSocialProvider.socialGithub,
                tokenClientId: 'client-bramble',
                encryptedToken: 'sealed-bramble',
            },
            priority: EnumQueuePriority.low,
            idempotencyKey: null,
        };

        it('deletes the links and adds one revoke effect for the link holding a token in one addManyInTx', async () => {
            userSocialRepository.findManyTokenByUserInTx.mockResolvedValue([
                {
                    provider: EnumUserSocialProvider.socialGithub,
                    encryptedToken: 'sealed-bramble',
                    tokenClientId: 'client-bramble',
                },
            ]);
            userSocialRepository.deleteByUserInTx.mockResolvedValue(2);
            userQueue.revokeSocialTokenEffect.mockReturnValue(effect);

            await expect(
                service.removeByUserInTx(tx, 'user-bramble')
            ).resolves.toBe(2);

            expect(
                userSocialRepository.findManyTokenByUserInTx
            ).toHaveBeenCalledWith(tx, 'user-bramble');
            expect(userSocialRepository.deleteByUserInTx).toHaveBeenCalledWith(
                tx,
                'user-bramble'
            );
            expect(userQueue.revokeSocialTokenEffect).toHaveBeenCalledTimes(1);
            expect(userQueue.revokeSocialTokenEffect).toHaveBeenCalledWith(
                'user-bramble',
                EnumUserSocialProvider.socialGithub,
                'client-bramble',
                'sealed-bramble'
            );
            expect(outboxService.addManyInTx).toHaveBeenCalledTimes(1);
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                effect,
            ]);
        });

        it('adds the revoke effects while the delete is still pending', async () => {
            const deleting = buildDeferred<number>();
            userSocialRepository.findManyTokenByUserInTx.mockResolvedValue([
                {
                    provider: EnumUserSocialProvider.socialGithub,
                    encryptedToken: 'sealed-bramble',
                    tokenClientId: 'client-bramble',
                },
            ]);
            userSocialRepository.deleteByUserInTx.mockReturnValue(
                deleting.promise
            );
            userQueue.revokeSocialTokenEffect.mockReturnValue(effect);
            outboxService.addManyInTx.mockResolvedValue([]);

            const removing = service.removeByUserInTx(tx, 'user-bramble');
            await setImmediate();

            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                effect,
            ]);

            deleting.resolve(2);

            await expect(removing).resolves.toBe(2);
        });

        it('adds no effect when no link holds a token and returns the count', async () => {
            userSocialRepository.findManyTokenByUserInTx.mockResolvedValue([]);
            userSocialRepository.deleteByUserInTx.mockResolvedValue(1);

            await expect(
                service.removeByUserInTx(tx, 'user-bramble')
            ).resolves.toBe(1);

            expect(userSocialRepository.deleteByUserInTx).toHaveBeenCalledWith(
                tx,
                'user-bramble'
            );
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
        });
    });
});
