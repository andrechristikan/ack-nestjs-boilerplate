import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import type { IUser } from '@modules/user/interfaces/user.interface';
import { UserService } from '@modules/user/services/user.service';
import { UserGetOneUseCase } from '@modules/user/use-cases/user.get-one.use-case';
import type { TestingModule } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import { buildUser } from '@test/unit/helpers/test.unit.request.helper';
import type { MockProxy } from 'vitest-mock-extended';
import { mock } from 'vitest-mock-extended';

describe('UserGetOneUseCase', () => {
    const objectStorageService: MockProxy<ObjectStorageService> =
        mock<ObjectStorageService>();
    const userService: MockProxy<UserService> = mock<UserService>();

    let useCase: UserGetOneUseCase;

    const baseUser: IUser = buildUser('user-cinder', 'cinder@example.com');

    beforeEach(async () => {
        objectStorageService.toAssetResponse.mockImplementation(asset =>
            asset === null
                ? null
                : {
                      key: asset.key,
                      visibility: asset.visibility,
                      contentType: asset.contentType,
                      url: 'https://cdn.example.com/photo.png',
                  }
        );
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                {
                    provide: ObjectStorageService,
                    useValue: objectStorageService,
                },
                UserGetOneUseCase,
                { provide: UserService, useValue: userService },
            ],
        }).compile();
        useCase = module.get(UserGetOneUseCase);
    });

    describe('execute', () => {
        it('wraps the user in a response envelope', async () => {
            const user = {
                ...baseUser,
                photo: {
                    key: 'photo-profile/user-cinder/photo.png',
                    visibility: 'public' as const,
                    contentType: 'image/png',
                    size: 1024,
                    etag: null,
                },
            };
            userService.getOne.mockResolvedValue({
                ...user,
                mobileNumbers: [],
                country: {
                    id: user.countryId,
                    name: 'Cinder Coast',
                    alpha2Code: 'CD',
                    alpha3Code: 'CDL',
                    phoneCode: ['+1'],
                    continent: 'Atlantis',
                    timezone: 'UTC',
                    createdAt: new Date('2026-01-01T00:00:00.000Z'),
                    createdBy: null,
                    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
                    updatedBy: null,
                },
            });

            await expect(useCase.execute(user.id)).resolves.toMatchObject({
                data: {
                    id: user.id,
                    photo: {
                        key: user.photo.key,
                        url: 'https://cdn.example.com/photo.png',
                    },
                },
            });
        });
    });
});
