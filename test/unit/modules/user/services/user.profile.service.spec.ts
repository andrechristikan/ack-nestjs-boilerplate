import { EnumFileStatusCodeError } from '@common/file/enums/file.status-code.enum';
import { EnumAppStatusCodeError } from '@app/enums/app.status-code.enum';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { FileSniffSizeInBytes } from '@common/file/constants/file.constant';
import { EnumFileExtensionImage } from '@common/file/enums/file.enum';
import { FileService } from '@common/file/services/file.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import { StorageObjectNotFoundException } from '@common/storage/exceptions/storage.object-not-found.exception';
import type {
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
        fileService.extractMimeFromFilename.mockReturnValue('image/png');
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
                { contentType: 'image/png', size: 2048 }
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

        it('rejects an extension without a MIME type before signing an upload', async () => {
            fileService.extractMimeFromFilename.mockReturnValue(null);

            await expect(
                service.generatePhotoProfilePresign(profile.id, {
                    extension: EnumFileExtensionImage.png,
                    size: photoMaxSizeInBytes,
                })
            ).rejects.toMatchObject({
                module: 'file',
                statusCode: EnumFileStatusCodeError.extensionInvalid,
            });
            expect(fileService.extractMimeFromFilename).toHaveBeenCalledWith(
                'photo.png'
            );
            expect(
                objectStorageService.createSignedUpload
            ).not.toHaveBeenCalled();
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

        const head = Buffer.from('persimmon-head');

        beforeEach(() => {
            objectStorageService.readBytes.mockResolvedValue(head);
            fileService.isContentOfExtension.mockResolvedValue(true);
        });

        it('returns an invalid check without writing when the head is not the extension', async () => {
            objectStorageService.stat.mockResolvedValue(aws);
            fileService.isContentOfExtension.mockResolvedValue(false);

            await expect(
                service.checkPhotoProfile(authContext, { key: aws.key })
            ).resolves.toEqual({
                isSizeAllowed: true,
                isContentValid: false,
                photo: aws,
            });
            expect(fileService.isContentOfExtension).toHaveBeenCalledWith(
                head,
                'png'
            );
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

        it('reads the head with the key, the configured sniff size, and the public access', async () => {
            objectStorageService.stat.mockResolvedValue(aws);

            await service.checkPhotoProfile(authContext, { key: aws.key });

            expect(objectStorageService.readBytes).toHaveBeenCalledWith(
                { key: aws.key, disk: EnumStorageDisk.public },
                FileSniffSizeInBytes
            );
        });

        it('throws UserPhotoKeyInvalidException when the head read returns null', async () => {
            objectStorageService.stat.mockResolvedValue(aws);
            objectStorageService.readBytes.mockRejectedValue(
                new StorageObjectNotFoundException()
            );

            await expect(
                service.checkPhotoProfile(authContext, { key: aws.key })
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.photoKeyInvalid,
            });
        });

        it('heads the uploaded object, returns the headed item, and never reads the user', async () => {
            objectStorageService.stat.mockResolvedValue(aws);

            await expect(
                service.checkPhotoProfile(authContext, { key: aws.key })
            ).resolves.toEqual({
                isSizeAllowed: true,
                isContentValid: true,
                photo: aws,
            });
            expect(objectStorageService.stat).toHaveBeenCalledWith({
                key: aws.key,
                disk: EnumStorageDisk.public,
            });
            expect(userRepository.findOneById).not.toHaveBeenCalled();
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

        it('returns the size verdict of the headed object, not a client size, without throwing', async () => {
            const oversize: IStoredAsset = {
                ...aws,
                size: photoMaxSizeInBytes + 1,
            };
            objectStorageService.stat.mockResolvedValue(oversize);

            await expect(
                service.checkPhotoProfile(authContext, { key: aws.key })
            ).resolves.toEqual({
                isSizeAllowed: false,
                isContentValid: true,
                photo: oversize,
            });
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

        it('reads the head bytes while the object check is still pending', async () => {
            const itemCheck = buildDeferred<IStoredAsset>();
            objectStorageService.stat.mockReturnValue(itemCheck.promise);

            const running = service.checkPhotoProfile(authContext, {
                key: aws.key,
            });

            expect(objectStorageService.readBytes).toHaveBeenCalledWith(
                { key: aws.key, disk: EnumStorageDisk.public },
                FileSniffSizeInBytes
            );

            itemCheck.resolve(aws);
            await running;
        });

        it('throws UserPhotoKeyInvalidException when the object was never uploaded', async () => {
            objectStorageService.stat.mockRejectedValue(
                new StorageObjectNotFoundException()
            );
            objectStorageService.readBytes.mockRejectedValue(
                new StorageObjectNotFoundException()
            );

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
            'throws UserPhotoKeyInvalidException and heads nothing when the key %s is outside the user photo path',
            async foreignKey => {
                await expect(
                    service.checkPhotoProfile(authContext, {
                        key: foreignKey,
                    })
                ).rejects.toMatchObject({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.photoKeyInvalid,
                });
                expect(objectStorageService.stat).not.toHaveBeenCalled();
            }
        );

        it('rethrows an AppBaseException raised while checking', async () => {
            const error = new UserNotFoundException();
            objectStorageService.stat.mockRejectedValue(error);

            await expect(
                service.checkPhotoProfile(authContext, { key: aws.key })
            ).rejects.toBe(error);
        });

        it('wraps an unknown error raised while checking', async () => {
            const error = new Error('boom');
            objectStorageService.stat.mockRejectedValue(error);

            await expect(
                service.checkPhotoProfile(authContext, { key: aws.key })
            ).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                rawError: error,
            });
        });
    });

    describe('assertPhotoContentValid', () => {
        const aws: IStoredAsset = {
            key: 'photo-profile/user-persimmon/random.png',
            size: 2048,
            disk: EnumStorageDisk.public,
            contentType: 'image/png',
            etag: null,
        };

        it('throws UserPhotoContentInvalidException for invalid content', () => {
            expect(() =>
                service.assertPhotoContentValid({
                    isSizeAllowed: true,
                    isContentValid: false,
                    photo: aws,
                })
            ).toThrowError(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.photoContentInvalid,
                })
            );
        });

        it('returns for valid content', () => {
            expect(() =>
                service.assertPhotoContentValid({
                    isSizeAllowed: true,
                    isContentValid: true,
                    photo: aws,
                })
            ).not.toThrow();
        });
    });

    describe('assertPhotoSizeAllowed', () => {
        const aws: IStoredAsset = {
            key: 'photo-profile/user-persimmon/random.png',
            size: 2048,
            disk: EnumStorageDisk.public,
            contentType: 'image/png',
            etag: null,
        };

        it('throws UserPhotoSizeExceededException for an oversize object', () => {
            expect(() =>
                service.assertPhotoSizeAllowed({
                    isSizeAllowed: false,
                    isContentValid: true,
                    photo: aws,
                })
            ).toThrowError(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.photoSizeExceeded,
                })
            );
        });

        it('returns for an object within the cap', () => {
            expect(() =>
                service.assertPhotoSizeAllowed({
                    isSizeAllowed: true,
                    isContentValid: true,
                    photo: aws,
                })
            ).not.toThrow();
        });
    });

    describe('isPhotoProfileRejected', () => {
        const aws: IStoredAsset = {
            key: 'photo-profile/user-persimmon/random.png',
            size: 2048,
            disk: EnumStorageDisk.public,
            contentType: 'image/png',
            etag: null,
        };

        it.each([
            [true, true, false],
            [false, true, true],
            [true, false, true],
            [false, false, true],
        ])(
            'answers for isSizeAllowed %s and isContentValid %s that the photo is rejected: %s',
            (isSizeAllowed, isContentValid, expected) => {
                expect(
                    service.isPhotoProfileRejected({
                        isSizeAllowed,
                        isContentValid,
                        photo: aws,
                    })
                ).toBe(expected);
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

    describe('prepareUploadPhotoProfile', () => {
        const photo: IStoredAsset = {
            key: 'photo-profile/user-persimmon/upload.png',
            disk: EnumStorageDisk.public,
            contentType: 'image/png',
            size: 2048,
            etag: null,
        };

        it('returns the streamed asset without uploading or reading the user', async () => {
            await expect(
                service.prepareUploadPhotoProfile(authContext, photo)
            ).resolves.toEqual(photo);
            expect(objectStorageService.store).not.toHaveBeenCalled();
            expect(userRepository.findOneById).not.toHaveBeenCalled();
        });

        it('rejects an asset outside the authenticated user scope', async () => {
            await expect(
                service.prepareUploadPhotoProfile(authContext, {
                    ...photo,
                    key: 'photo-profile/user-other/upload.png',
                })
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.photoKeyInvalid,
            });
        });

        it('rejects a private asset as a profile photo', async () => {
            await expect(
                service.prepareUploadPhotoProfile(authContext, {
                    ...photo,
                    disk: EnumStorageDisk.private,
                })
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.photoKeyInvalid,
            });
        });

        it('rejects an asset above the photo size limit', async () => {
            await expect(
                service.prepareUploadPhotoProfile(authContext, {
                    ...photo,
                    size: photoMaxSizeInBytes + 1,
                })
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.photoSizeExceeded,
            });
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
