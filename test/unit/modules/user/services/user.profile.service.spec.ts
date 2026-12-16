import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { EnumFileExtensionImage } from '@common/file/enums/file.enum';
import { FileService } from '@common/file/services/file.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import {
    EnumStorageConfirmRefusal,
    EnumStorageConfirmStatus,
} from '@common/storage/enums/storage.enum';
import type {
    IStorageConfirmed,
    IStorageSignedUpload,
    IStoredAsset,
} from '@common/storage/interfaces/storage.interface';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import type { Country, UserPhoto } from '@generated/prisma-client/client';
import {
    EnumActivityLogAction,
    EnumRoleType,
    EnumStorageDisk,
    EnumUserGender,
    EnumUserSignUpFrom,
    EnumUserSignUpWith,
    EnumUserStatus,
} from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import type { IRoleWithPolicies } from '@modules/role/interfaces/role.interface';
import { EnumUserProcess, EnumUserQueue } from '@modules/user/enums/user.enum';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { UserNotFoundException } from '@modules/user/exceptions/user.not-found.exception';
import type {
    IUserDeletePhotoEffect,
    IUserProfile,
} from '@modules/user/interfaces/user.interface';
import { UserQueue } from '@modules/user/queues/user.queue';
import { UserRepository } from '@modules/user/repositories/user.repository';
import { UserProfileService } from '@modules/user/services/user.profile.service';
import { ConfigService } from '@nestjs/config';
import type { TestingModule } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import { buildActivityLogCreateManyEffect } from '@test/unit/helpers/test.unit.activity-log-effect.helper';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { buildDeferred } from '@test/unit/helpers/test.unit.deferred.helper';
import { TestUnitKitConfigValues } from '@test/unit/helpers/test.unit.kit.helper';
import {
    buildApiKeyContext,
    buildAuthJwtAccessContext,
    buildRequestContext,
    buildUser,
    buildUserContext,
} from '@test/unit/helpers/test.unit.request.helper';
import { setImmediate } from 'node:timers/promises';
import type { MockProxy } from 'vitest-mock-extended';
import { mock } from 'vitest-mock-extended';

describe('UserProfileService', () => {
    const userRepository: MockProxy<UserRepository> = mock<UserRepository>();
    const objectStorageService: MockProxy<ObjectStorageService> =
        mock<ObjectStorageService>();
    const fileService: MockProxy<FileService> = mock<FileService>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const activityLogQueue: MockProxy<ActivityLogQueue> =
        mock<ActivityLogQueue>();
    const userQueue: MockProxy<UserQueue> = mock<UserQueue>();
    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const userContext = buildUserContext(
        buildUser('user-persimmon', 'user-persimmon@example.com')
    );
    const authContext = buildAuthJwtAccessContext(userContext.user.id);
    const entry = buildActivityLogCreateManyEffect('activityLog');
    const photoMaxSizeInBytes = 2048;
    const configValues: Record<string, unknown> = {
        ...TestUnitKitConfigValues,
        'user.photo.scopePrefixPattern': 'photo-profile/{userId}/',
        'user.photo.maxSizeInBytes': photoMaxSizeInBytes,
    };

    let service: UserProfileService;

    const role: IRoleWithPolicies = {
        id: 'role-persimmon',
        name: 'user',
        description: null,
        type: EnumRoleType.user,
        isImmutable: false,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
        policies: [],
    };
    const country: Country = {
        id: 'country-persimmon',
        name: 'Amber Coast',
        alpha2Code: 'PL',
        alpha3Code: 'PLD',
        phoneCode: ['+1'],
        continent: 'Atlantis',
        timezone: 'UTC',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
    };
    const profile: IUserProfile = {
        id: 'user-persimmon',
        name: 'Persimmon Vale',
        username: 'persimmonVale',
        isVerified: true,
        verifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        email: 'persimmon@example.com',
        roleId: role.id,
        password: 'hashed-password',
        passwordExpired: new Date('2026-06-01T00:00:00.000Z'),
        passwordCreated: new Date('2026-01-01T00:00:00.000Z'),
        passwordAttempt: 0,
        passwordLockedUntil: null,
        signUpAt: new Date('2026-01-01T00:00:00.000Z'),
        signUpFrom: EnumUserSignUpFrom.website,
        signUpWith: EnumUserSignUpWith.credential,
        status: EnumUserStatus.active,
        gender: EnumUserGender.female,
        countryId: country.id,
        lastLoginAt: null,
        lastIpAddress: null,
        lastLoginFrom: null,
        lastLoginWith: null,
        lastWorkspaceId: null,
        lastWorkspaceChangedAt: null,
        photo: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
        role,
        mobileNumbers: [],
        country,
    };

    const previousPhoto: UserPhoto = {
        key: 'photo-profile/user-persimmon/previous.png',
        disk: 'public',
        contentType: 'image/png',
        size: 1024,
        etag: null,
    };

    const tx = {} as IDatabaseTransactionClient;
    const deletePhotoEffect: IUserDeletePhotoEffect = {
        queue: EnumUserQueue.user,
        name: EnumUserProcess.deletePhoto,
        data: {
            userId: 'user-persimmon',
            disk: 'public',
            key: 'photo-profile/user-persimmon/previous.png',
        },
        priority: EnumQueuePriority.low,
        idempotencyKey: null,
    };

    beforeEach(async () => {
        fileService.extractExtensionFromFilename.mockReturnValue('png');
        activityLogQueue.recordEffect.mockReturnValue(entry);
        userQueue.deletePhotoEffect.mockReturnValue(deletePhotoEffect);

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserProfileService,
                { provide: UserRepository, useValue: userRepository },
                {
                    provide: ObjectStorageService,
                    useValue: objectStorageService,
                },
                { provide: FileService, useValue: fileService },
                { provide: OutboxService, useValue: outboxService },
                { provide: ActivityLogQueue, useValue: activityLogQueue },
                { provide: UserQueue, useValue: userQueue },
                {
                    provide: ConfigService,
                    useValue: buildConfigService(configValues),
                },
            ],
        }).compile();
        service = module.get(UserProfileService);
    });

    describe('updateProfileInTx', () => {
        it('updates the profile on the given transaction', async () => {
            await service.updateProfileInTx(tx, profile.id, {
                name: 'New Name',
                countryId: country.id,
                gender: EnumUserGender.male,
            });

            expect(userRepository.updateProfileInTx).toHaveBeenCalledWith(
                tx,
                profile.id,
                {
                    name: 'New Name',
                    countryId: country.id,
                    gender: EnumUserGender.male,
                }
            );
        });
    });

    describe('clearPhotoProfileInTx', () => {
        it('clears the photo on the given transaction and resolves with no value', async () => {
            const result = await service.clearPhotoProfileInTx(tx, profile.id);

            expect(result).toBeUndefined();
            expect(userRepository.clearPhotoProfileInTx).toHaveBeenCalledWith(
                tx,
                profile.id
            );
        });
    });

    describe('generatePhotoProfilePresign', () => {
        const presign: IStorageSignedUpload = {
            key: 'photo-profile/user-persimmon/random.png',
            url: 'https://s3.example.com/presign',
            method: 'PUT',
            headers: {},
            expiresAt: new Date('2026-01-01T00:02:00.000Z'),
        };

        it('returns the presign when S3 answers', async () => {
            fileService.createRandomFilename.mockReturnValue(
                'photo-profile/user-persimmon/random.png'
            );
            objectStorageService.createSignedUpload.mockResolvedValue(presign);

            await expect(
                service.generatePhotoProfilePresign(profile.id, {
                    extension: EnumFileExtensionImage.png,
                    size: 2048,
                })
            ).resolves.toBe(presign);
            expect(
                objectStorageService.createSignedUpload
            ).toHaveBeenCalledWith(
                {
                    disk: EnumStorageDisk.public,
                    scopePrefix: 'photo-profile/user-persimmon/',
                },
                { extension: EnumFileExtensionImage.png, size: 2048 }
            );
        });

        it('presigns a size at the configured maximum', async () => {
            fileService.createRandomFilename.mockReturnValue(
                'photo-profile/user-persimmon/random.png'
            );
            objectStorageService.createSignedUpload.mockResolvedValue(presign);

            await expect(
                service.generatePhotoProfilePresign(profile.id, {
                    extension: EnumFileExtensionImage.png,
                    size: photoMaxSizeInBytes,
                })
            ).resolves.toBe(presign);
        });

        it('passes the jpg extension to the signed upload unchanged', async () => {
            objectStorageService.createSignedUpload.mockResolvedValue(presign);

            await service.generatePhotoProfilePresign(profile.id, {
                extension: EnumFileExtensionImage.jpg,
                size: 2048,
            });

            expect(
                objectStorageService.createSignedUpload
            ).toHaveBeenCalledWith(
                expect.objectContaining({ disk: EnumStorageDisk.public }),
                { extension: EnumFileExtensionImage.jpg, size: 2048 }
            );
        });

        it('throws UserPhotoSizeExceededException above the configured maximum', async () => {
            const call = service.generatePhotoProfilePresign(profile.id, {
                extension: EnumFileExtensionImage.png,
                size: photoMaxSizeInBytes + 1,
            });

            await expect(call).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.photoSizeExceeded,
            });
            expect(
                objectStorageService.createSignedUpload
            ).not.toHaveBeenCalled();
        });
    });

    describe('checkPhotoProfile', () => {
        const aws: IStoredAsset = {
            key: 'photo-profile/user-persimmon/random.png',
            size: 2048,
            disk: EnumStorageDisk.public,
            contentType: 'image/png',
            etag: null,
        };

        const confirmed: IStorageConfirmed = {
            status: EnumStorageConfirmStatus.confirmed,
            asset: aws,
            body: null,
        };

        beforeEach(() => {
            fileService.extractExtensionFromFilename.mockReturnValue('png');
            objectStorageService.confirm.mockResolvedValue(confirmed);
        });

        it('confirms the key on the public disk with the key extension and the photo cap, and returns the verdict', async () => {
            await expect(
                service.checkPhotoProfile(authContext, { key: aws.key })
            ).resolves.toBe(confirmed);
            expect(objectStorageService.confirm).toHaveBeenCalledWith(
                { key: aws.key, disk: EnumStorageDisk.public },
                EnumFileExtensionImage.png,
                photoMaxSizeInBytes
            );
            expect(userRepository.findOneById).not.toHaveBeenCalled();
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

        it.each([
            EnumStorageConfirmRefusal.empty,
            EnumStorageConfirmRefusal.tooLarge,
            EnumStorageConfirmRefusal.invalidContent,
        ])(
            'returns the %s refusal without throwing or writing',
            async status => {
                objectStorageService.confirm.mockResolvedValue({ status });

                await expect(
                    service.checkPhotoProfile(authContext, { key: aws.key })
                ).resolves.toEqual({ status });
                expect(outboxService.addInTx).not.toHaveBeenCalled();
            }
        );

        it('returns an invalidContent refusal and confirms nothing when the key extension is not an image', async () => {
            fileService.extractExtensionFromFilename.mockReturnValue('csv');

            await expect(
                service.checkPhotoProfile(authContext, {
                    key: 'photo-profile/user-persimmon/a.csv',
                })
            ).resolves.toEqual({
                status: EnumStorageConfirmRefusal.invalidContent,
            });
            expect(objectStorageService.confirm).not.toHaveBeenCalled();
        });

        it('throws UserPhotoKeyInvalidException when the object was never uploaded', async () => {
            objectStorageService.confirm.mockResolvedValue({
                status: EnumStorageConfirmRefusal.missing,
            });

            await expect(
                service.checkPhotoProfile(authContext, { key: aws.key })
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.photoKeyInvalid,
            });
        });

        it.each([
            'photo-profile/user-other/random.png',
            'photo-profile/user-persimmon-sibling/random.png',
            'term-policies/privacy/1/en.pdf',
        ])(
            'throws UserPhotoKeyInvalidException and confirms nothing when the key %s is outside the user photo path',
            async foreignKey => {
                await expect(
                    service.checkPhotoProfile(authContext, {
                        key: foreignKey,
                    })
                ).rejects.toMatchObject({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.photoKeyInvalid,
                });
                expect(objectStorageService.confirm).not.toHaveBeenCalled();
            }
        );

        it('rethrows an AppBaseException raised while checking', async () => {
            const error = new UserNotFoundException();
            objectStorageService.confirm.mockRejectedValue(error);

            await expect(
                service.checkPhotoProfile(authContext, { key: aws.key })
            ).rejects.toBe(error);
        });
    });

    describe('assertPhotoProfileConfirmed', () => {
        const aws: IStoredAsset = {
            key: 'photo-profile/user-persimmon/random.png',
            size: 2048,
            disk: EnumStorageDisk.public,
            contentType: 'image/png',
            etag: null,
        };

        it('returns the confirmed verdict', () => {
            const confirmed: IStorageConfirmed = {
                status: EnumStorageConfirmStatus.confirmed,
                asset: aws,
                body: null,
            };

            expect(service.assertPhotoProfileConfirmed(confirmed)).toBe(
                confirmed
            );
        });

        it.each([
            [
                EnumStorageConfirmRefusal.empty,
                EnumUserStatusCodeError.photoContentInvalid,
            ],
            [
                EnumStorageConfirmRefusal.invalidContent,
                EnumUserStatusCodeError.photoContentInvalid,
            ],
            [
                EnumStorageConfirmRefusal.tooLarge,
                EnumUserStatusCodeError.photoSizeExceeded,
            ],
            [
                EnumStorageConfirmRefusal.missing,
                EnumUserStatusCodeError.photoKeyInvalid,
            ],
        ])(
            'throws the photo exception of the %s refusal',
            (status, statusCode) => {
                expect(() =>
                    service.assertPhotoProfileConfirmed({ status })
                ).toThrowError(
                    expect.objectContaining({ module: 'user', statusCode })
                );
            }
        );
    });

    describe('deleteRejectedPhotoInTx', () => {
        it('adds the delete effect of the rejected photo on the given tx', async () => {
            const aws: IStoredAsset = {
                key: 'photo-profile/user-persimmon/random.png',
                size: 2048,
                disk: EnumStorageDisk.public,
                contentType: 'image/png',
                etag: null,
            };

            await service.deleteRejectedPhotoInTx(tx, profile.id, aws);

            expect(userQueue.deletePhotoEffect).toHaveBeenCalledWith(
                profile.id,
                aws
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(
                tx,
                deletePhotoEffect
            );
        });
    });

    describe('replacePhotoProfileInTx', () => {
        const aws: IStoredAsset = {
            key: 'photo-profile/user-persimmon/random.png',
            size: 2048,
            disk: EnumStorageDisk.public,
            contentType: 'image/png',
            etag: null,
        };

        it('writes the photo and adds the previous photo delete row and the entry on the given tx when a different photo exists', async () => {
            await service.replacePhotoProfileInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                previousPhoto,
                aws
            );

            expect(userRepository.updatePhotoProfileInTx).toHaveBeenCalledWith(
                tx,
                profile.id,
                aws
            );
            expect(userQueue.deletePhotoEffect).toHaveBeenCalledWith(
                profile.id,
                previousPhoto
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(
                tx,
                deletePhotoEffect
            );
            expect(outboxService.addInTx).toHaveBeenCalledAfter(
                userRepository.updatePhotoProfileInTx
            );
            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                null,
                { action: EnumActivityLogAction.userPhotoProfileUpdated }
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entry);
        });

        it('adds the previous photo delete row while the photo write is pending and adds no entry when it fails', async () => {
            const written = buildDeferred<never>();
            const failure = new Error('write failed');
            userRepository.updatePhotoProfileInTx.mockReturnValue(
                written.promise
            );

            const running = service.replacePhotoProfileInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                previousPhoto,
                aws
            );
            await setImmediate();

            expect(outboxService.addInTx).toHaveBeenCalledWith(
                tx,
                deletePhotoEffect
            );

            written.reject(failure);

            await expect(running).rejects.toBe(failure);
            expect(outboxService.addInTx).not.toHaveBeenCalledWith(tx, entry);
        });

        it('adds only the entry when the user has no previous photo', async () => {
            await service.replacePhotoProfileInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                null,
                aws
            );

            expect(outboxService.addInTx).toHaveBeenCalledTimes(1);
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entry);
        });

        it.each([
            'photo-profile/user-other/previous.png',
            'photo-profile/user-persimmon-sibling/previous.png',
            'term-policies/privacy/1/en.pdf',
        ])(
            'adds no delete row when the previous photo key %s sits outside the user prefix',
            async foreignKey => {
                await service.replacePhotoProfileInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    authContext,
                    { ...previousPhoto, key: foreignKey },
                    aws
                );

                expect(outboxService.addInTx).toHaveBeenCalledTimes(1);
            }
        );

        it('adds no delete row when the previous photo has the same disk and key', async () => {
            await service.replacePhotoProfileInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                { ...previousPhoto, key: aws.key },
                aws
            );

            expect(outboxService.addInTx).toHaveBeenCalledTimes(1);
        });

        it('adds the delete row when the previous photo has the same key on another disk', async () => {
            await service.replacePhotoProfileInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                {
                    ...previousPhoto,
                    key: aws.key,
                    disk: EnumStorageDisk.private,
                },
                aws
            );

            expect(userQueue.deletePhotoEffect).toHaveBeenCalledWith(
                profile.id,
                {
                    ...previousPhoto,
                    key: aws.key,
                    disk: EnumStorageDisk.private,
                }
            );
            expect(outboxService.addInTx).toHaveBeenCalledTimes(2);
        });
    });

    describe('claimUsernameInTx', () => {
        const username: Lowercase<string> = 'persimmon';

        it('claims the username and adds the entry on the given tx', async () => {
            await service.claimUsernameInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                username
            );

            expect(userRepository.claimUsernameInTx).toHaveBeenCalledWith(
                tx,
                profile.id,
                { username }
            );
            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                null,
                { action: EnumActivityLogAction.userUsernameClaimed }
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entry);
            expect(outboxService.addInTx).toHaveBeenCalledAfter(
                userRepository.claimUsernameInTx
            );
        });
    });

    describe('deleteOwnedPhotoInTx', () => {
        it('adds the delete row of a photo under the profile path of the user on the given tx', async () => {
            await service.deleteOwnedPhotoInTx(tx, profile.id, previousPhoto);

            expect(outboxService.addInTx).toHaveBeenCalledTimes(1);
            expect(userQueue.deletePhotoEffect).toHaveBeenCalledWith(
                profile.id,
                previousPhoto
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(
                tx,
                deletePhotoEffect
            );
        });

        it('adds no row for a photo outside the profile path of the user', async () => {
            await service.deleteOwnedPhotoInTx(tx, profile.id, {
                ...previousPhoto,
                key: 'photo-profile/user-other/previous.png',
            });

            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

        it('adds no row for a user without a photo', async () => {
            await service.deleteOwnedPhotoInTx(tx, profile.id, null);

            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });
    });

    describe('deletePhotoObject', () => {
        const asset = {
            key: 'photo-profile/user-persimmon/previous.png',
            disk: EnumStorageDisk.public,
        };

        it('deletes the photo object on the disk the reference names', async () => {
            await service.deletePhotoObject(asset);

            expect(objectStorageService.delete).toHaveBeenCalledWith(asset);
        });

        it('rethrows the S3 failure', async () => {
            const failure = new Error('s3 down');
            objectStorageService.delete.mockRejectedValue(failure);

            const rejection = service.deletePhotoObject(asset);

            await expect(rejection).rejects.toBe(failure);
        });
    });

    describe('createPhotoScopePrefix', () => {
        it('substitutes the user id in the configured path', () => {
            expect(service['createPhotoScopePrefix']('user-marigold')).toBe(
                'photo-profile/user-marigold/'
            );
        });

        it('keeps a replacement pattern in the user id literal', () => {
            expect(service['createPhotoScopePrefix']('$&')).toBe(
                'photo-profile/$&/'
            );
        });
    });

    describe('isPhotoProfileKeyOwned', () => {
        it('returns true when the key sits under the user photo path', () => {
            expect(
                service['isPhotoProfileKeyOwned'](
                    'user-marigold',
                    'photo-profile/user-marigold/random.png'
                )
            ).toBe(true);
        });

        it.each([
            'photo-profile/user-other/random.png',
            'photo-profile/user-marigold-sibling/random.png',
            'photo-profile/user-marigold/',
            'term-policies/privacy/1/en.pdf',
        ])(
            'returns false when the key %s sits outside the user photo path',
            key => {
                expect(
                    service['isPhotoProfileKeyOwned']('user-marigold', key)
                ).toBe(false);
            }
        );
    });

    describe('isPhotoSizeAllowed', () => {
        it('returns true at the configured maximum', () => {
            expect(service['isPhotoSizeAllowed'](photoMaxSizeInBytes)).toBe(
                true
            );
        });

        it('returns false above the configured maximum', () => {
            expect(service['isPhotoSizeAllowed'](photoMaxSizeInBytes + 1)).toBe(
                false
            );
        });
    });
});
