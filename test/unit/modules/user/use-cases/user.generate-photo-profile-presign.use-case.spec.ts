import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumFileExtensionImage } from '@common/file/enums/file.enum';
import type { IStorageSignedUpload } from '@common/storage/interfaces/storage.interface';
import { UserProfileService } from '@modules/user/services/user.profile.service';
import type { UserGeneratePhotoProfileRequestDto } from '@modules/user/dtos/request/user.generate-photo-profile.request.dto';
import { UserGeneratePhotoProfilePresignUseCase } from '@modules/user/use-cases/user.generate-photo-profile-presign.use-case';
import {
    buildUser,
    buildUserContext,
    buildAuthJwtAccessContext,
} from '@test/unit/helpers/test.unit.request.helper';

describe('UserGeneratePhotoProfilePresignUseCase', () => {
    const userProfileService: MockProxy<UserProfileService> =
        mock<UserProfileService>();

    let useCase: UserGeneratePhotoProfilePresignUseCase;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserGeneratePhotoProfilePresignUseCase,
                { provide: UserProfileService, useValue: userProfileService },
            ],
        }).compile();
        useCase = module.get(UserGeneratePhotoProfilePresignUseCase);
    });

    describe('execute', () => {
        const userContext = buildUserContext(
            buildUser('user-sable', 'sable@example.com')
        );
        const authContext = buildAuthJwtAccessContext(userContext.user.id);
        it('wraps the presign in a response envelope', async () => {
            const dto: UserGeneratePhotoProfileRequestDto = {
                extension: EnumFileExtensionImage.png,
                size: 2048,
            };
            const presign: IStorageSignedUpload = {
                key: 'photo-profile/user-sable/random.png',
                url: 'https://s3.example.com/presign',
                method: 'PUT',
                headers: {},
                expiresInMs: 120_000,
            };
            userProfileService.generatePhotoProfilePresign.mockResolvedValue(
                presign
            );

            await expect(useCase.execute(authContext, dto)).resolves.toEqual({
                data: presign,
            });
            expect(
                userProfileService.generatePhotoProfilePresign
            ).toHaveBeenCalledWith('user-sable', {
                extension: dto.extension,
                size: dto.size,
            });
        });
    });
});
