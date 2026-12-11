import { EnumFileExtensionImage } from '@common/file/enums/file.enum';
import type { IStorageSignedUpload } from '@common/storage/interfaces/storage.interface';
import type { UserGeneratePhotoProfileRequestDto } from '@modules/user/dtos/request/user.generate-photo-profile.request.dto';
import { UserProfileService } from '@modules/user/services/user.profile.service';
import { UserGeneratePhotoProfilePresignUseCase } from '@modules/user/use-cases/user.generate-photo-profile-presign.use-case';
import type { TestingModule } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import {
    buildAuthJwtAccessContext,
    buildUser,
    buildUserContext,
} from '@test/unit/helpers/test.unit.request.helper';
import type { MockProxy } from 'vitest-mock-extended';
import { mock } from 'vitest-mock-extended';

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
                expiresAt: new Date('2026-01-01T00:02:00.000Z'),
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
