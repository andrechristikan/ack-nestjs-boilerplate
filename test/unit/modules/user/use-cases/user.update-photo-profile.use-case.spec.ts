import { EnumAppStatusCodeError } from '@app/enums/app.status-code.enum';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import {
    EnumStorageConfirmRefusal,
    EnumStorageConfirmStatus,
} from '@common/storage/enums/storage.enum';
import type {
    IStorageConfirm,
    IStorageConfirmed,
    IStoredAsset,
} from '@common/storage/interfaces/storage.interface';
import type { UserPhoto } from '@generated/prisma-client/client';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import type { UserUpdateProfilePhotoRequestDto } from '@modules/user/dtos/request/user.update-profile-photo.request.dto';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { UserPhotoContentInvalidException } from '@modules/user/exceptions/user.photo-content-invalid.exception';
import { UserPhotoKeyInvalidException } from '@modules/user/exceptions/user.photo-key-invalid.exception';
import { UserPhotoSizeExceededException } from '@modules/user/exceptions/user.photo-size-exceeded.exception';
import { UserProfileService } from '@modules/user/services/user.profile.service';
import { UserUpdatePhotoProfileUseCase } from '@modules/user/use-cases/user.update-photo-profile.use-case';
import type { TestingModule } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import {
    buildApiKeyContext,
    buildAuthJwtAccessContext,
    buildRequestContext,
    buildUser,
    buildUserContext,
} from '@test/unit/helpers/test.unit.request.helper';
import type { MockProxy } from 'vitest-mock-extended';
import { mock } from 'vitest-mock-extended';

describe('UserUpdatePhotoProfileUseCase', () => {
    const userProfileService: MockProxy<UserProfileService> =
        mock<UserProfileService>();
    const databaseService: MockProxy<DatabaseService> = mock<DatabaseService>();
    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const tx = {} as IDatabaseTransactionClient;
    const dto: UserUpdateProfilePhotoRequestDto = {
        key: 'photo-profile/user-sable/random.png',
    };
    const photo: IStoredAsset = {
        key: dto.key,
        size: 2048,
        disk: EnumStorageDisk.public,
        contentType: 'image/png',
        etag: null,
    };
    const previousPhoto: UserPhoto = {
        key: 'photo-profile/user-sable/previous.png',
        disk: EnumStorageDisk.public,
        contentType: 'image/png',
        size: 1024,
        etag: null,
    };

    const userContext = buildUserContext({
        ...buildUser('user-sable', 'user-sable@example.com'),
        photo: previousPhoto,
    });
    const authContext = buildAuthJwtAccessContext(userContext.user.id);

    let useCase: UserUpdatePhotoProfileUseCase;

    beforeEach(async () => {
        databaseService.withTransaction.mockImplementation(
            async fn => fn(tx) as never
        );

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserUpdatePhotoProfileUseCase,
                { provide: UserProfileService, useValue: userProfileService },
                { provide: DatabaseService, useValue: databaseService },
            ],
        }).compile();
        useCase = module.get(UserUpdatePhotoProfileUseCase);
    });

    describe('execute', () => {
        it.each([
            [
                EnumStorageConfirmRefusal.invalidContent,
                new UserPhotoContentInvalidException(),
                EnumUserStatusCodeError.photoContentInvalid,
            ],
            [
                EnumStorageConfirmRefusal.empty,
                new UserPhotoContentInvalidException(),
                EnumUserStatusCodeError.photoContentInvalid,
            ],
            [
                EnumStorageConfirmRefusal.tooLarge,
                new UserPhotoSizeExceededException(),
                EnumUserStatusCodeError.photoSizeExceeded,
            ],
        ])(
            'opens one transaction holding deleteRejectedPhotoInTx then throws the photo exception of the %s refusal, and replacePhotoProfileInTx is not called',
            async (status, exception, statusCode) => {
                const confirm: IStorageConfirm = { status };
                userProfileService.checkPhotoProfile.mockResolvedValue(confirm);
                userProfileService.assertPhotoProfileConfirmed.mockImplementation(
                    () => {
                        throw exception;
                    }
                );

                await expect(
                    useCase.execute(
                        requestContext,
                        apiKeyContext,
                        authContext,
                        userContext,
                        dto
                    )
                ).rejects.toMatchObject({ module: 'user', statusCode });

                expect(
                    userProfileService.checkPhotoProfile
                ).toHaveBeenCalledWith(authContext, { key: dto.key });
                expect(databaseService.withTransaction).toHaveBeenCalledTimes(
                    1
                );
                expect(
                    userProfileService.deleteRejectedPhotoInTx
                ).toHaveBeenCalledWith(tx, authContext.userId, {
                    key: dto.key,
                    disk: EnumStorageDisk.public,
                });
                expect(
                    userProfileService.assertPhotoProfileConfirmed
                ).toHaveBeenCalledWith(confirm);
                expect(
                    userProfileService.deleteRejectedPhotoInTx
                ).toHaveBeenCalledBefore(
                    userProfileService.assertPhotoProfileConfirmed
                );
                expect(
                    userProfileService.replacePhotoProfileInTx
                ).not.toHaveBeenCalled();
            }
        );

        it('passes userContext.user.photo and the confirmed asset to replacePhotoProfileInTx for a confirmed photo', async () => {
            const confirm: IStorageConfirmed = {
                status: EnumStorageConfirmStatus.confirmed,
                asset: photo,
                body: null,
            };
            userProfileService.checkPhotoProfile.mockResolvedValue(confirm);
            userProfileService.assertPhotoProfileConfirmed.mockReturnValue(
                confirm
            );

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext,
                    dto
                )
            ).resolves.toEqual({});

            expect(databaseService.withTransaction).toHaveBeenCalledTimes(1);
            expect(
                userProfileService.replacePhotoProfileInTx
            ).toHaveBeenCalledWith(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                previousPhoto,
                photo
            );
            expect(
                userProfileService.deleteRejectedPhotoInTx
            ).not.toHaveBeenCalled();
        });

        it('leaves withTransaction uncalled when checkPhotoProfile throws', async () => {
            userProfileService.checkPhotoProfile.mockRejectedValue(
                new UserPhotoKeyInvalidException()
            );

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext,
                    dto
                )
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.photoKeyInvalid,
            });

            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });

        it('wraps an unknown error raised in the transaction', async () => {
            const confirm: IStorageConfirmed = {
                status: EnumStorageConfirmStatus.confirmed,
                asset: photo,
                body: null,
            };
            userProfileService.checkPhotoProfile.mockResolvedValue(confirm);
            userProfileService.assertPhotoProfileConfirmed.mockReturnValue(
                confirm
            );
            userProfileService.replacePhotoProfileInTx.mockRejectedValue(
                new Error('boom')
            );

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext,
                    dto
                )
            ).rejects.toMatchObject({
                statusCode: EnumAppStatusCodeError.unknown,
            });
        });
    });
});
