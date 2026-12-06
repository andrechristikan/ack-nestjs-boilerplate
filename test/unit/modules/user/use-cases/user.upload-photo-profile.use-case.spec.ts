import { EnumAppStatusCodeError } from '@app/enums/app.status-code.enum';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import type { IStoredAsset } from '@common/storage/interfaces/storage.interface';
import type { UserPhoto } from '@generated/prisma-client/client';
import { EnumStorageVisibility } from '@generated/prisma-client/client';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { UserPhotoSizeExceededException } from '@modules/user/exceptions/user.photo-size-exceeded.exception';
import { UserProfileService } from '@modules/user/services/user.profile.service';
import { UserUploadPhotoProfileUseCase } from '@modules/user/use-cases/user.upload-photo-profile.use-case';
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

describe('UserUploadPhotoProfileUseCase', () => {
    const userProfileService: MockProxy<UserProfileService> =
        mock<UserProfileService>();
    const databaseService: MockProxy<DatabaseService> = mock<DatabaseService>();
    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const tx = {} as IDatabaseTransactionClient;
    const photo: IStoredAsset = {
        key: 'photo-profile/user-sable/random.png',
        size: 2048,
        visibility: EnumStorageVisibility.public,
        contentType: 'image/png',
        etag: null,
    };
    const previousPhoto: UserPhoto = {
        key: 'photo-profile/user-sable/previous.png',
        visibility: EnumStorageVisibility.public,
        contentType: 'image/png',
        size: 1024,
        etag: null,
    };

    const userContext = buildUserContext({
        ...buildUser('user-sable', 'user-sable@example.com'),
        photo: previousPhoto,
    });
    const authContext = buildAuthJwtAccessContext(userContext.user.id);

    let useCase: UserUploadPhotoProfileUseCase;

    beforeEach(async () => {
        databaseService.withTransaction.mockImplementation(
            async fn => fn(tx) as never
        );

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserUploadPhotoProfileUseCase,
                { provide: UserProfileService, useValue: userProfileService },
                { provide: DatabaseService, useValue: databaseService },
            ],
        }).compile();
        useCase = module.get(UserUploadPhotoProfileUseCase);
    });

    describe('execute', () => {
        it('prepares the upload then passes userContext.user.photo to replacePhotoProfileInTx in one transaction', async () => {
            userProfileService.prepareUploadPhotoProfile.mockResolvedValue(
                photo
            );

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext,
                    photo
                )
            ).resolves.toEqual({});

            expect(
                userProfileService.prepareUploadPhotoProfile
            ).toHaveBeenCalledWith(authContext, photo);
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
                userProfileService.prepareUploadPhotoProfile
            ).toHaveBeenCalledBefore(databaseService.withTransaction);
        });

        it('leaves withTransaction uncalled when prepareUploadPhotoProfile throws', async () => {
            userProfileService.prepareUploadPhotoProfile.mockRejectedValue(
                new UserPhotoSizeExceededException()
            );

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext,
                    photo
                )
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.photoSizeExceeded,
            });

            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });

        it('rethrows an AppBaseException raised in the transaction', async () => {
            const error = new UserPhotoSizeExceededException();
            userProfileService.prepareUploadPhotoProfile.mockResolvedValue(
                photo
            );
            userProfileService.replacePhotoProfileInTx.mockRejectedValue(error);

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext,
                    photo
                )
            ).rejects.toBe(error);
        });

        it('wraps an unknown error raised in the transaction', async () => {
            userProfileService.prepareUploadPhotoProfile.mockResolvedValue(
                photo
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
                    photo
                )
            ).rejects.toMatchObject({
                statusCode: EnumAppStatusCodeError.unknown,
            });
        });
    });
});
