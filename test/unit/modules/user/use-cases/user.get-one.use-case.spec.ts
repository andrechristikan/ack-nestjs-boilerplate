import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { UserService } from '@modules/user/services/user.service';
import { UserProfileService } from '@modules/user/services/user.profile.service';
import type { IUserProfileView } from '@modules/user/interfaces/user.interface';
import { UserGetOneUseCase } from '@modules/user/use-cases/user.get-one.use-case';
import { buildUser } from '@test/unit/helpers/test.unit.request.helper';

describe('UserGetOneUseCase', () => {
    const userProfileService: MockProxy<UserProfileService> =
        mock<UserProfileService>();
    const userService: MockProxy<UserService> = mock<UserService>();

    let useCase: UserGetOneUseCase;

    const baseUser = buildUser('user-cinder', 'cinder@example.com');
    const country = {
        id: baseUser.countryId,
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
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserGetOneUseCase,
                { provide: UserService, useValue: userService },
                { provide: UserProfileService, useValue: userProfileService },
            ],
        }).compile();
        useCase = module.get(UserGetOneUseCase);
    });

    describe('execute', () => {
        it('returns the profile view of the user in a response envelope', async () => {
            const user = {
                ...baseUser,
                photo: {
                    key: 'photo-profile/user-cinder/photo.png',
                    disk: 'public' as const,
                    contentType: 'image/png',
                    size: 1024,
                    etag: null,
                },
                mobileNumbers: [],
                country,
            };
            const view: IUserProfileView = {
                ...user,
                photo: {
                    key: user.photo.key,
                    contentType: user.photo.contentType,
                    size: user.photo.size,
                    url: 'https://cdn.example.com/photo.png',
                },
            };
            userService.getOne.mockResolvedValue(user);
            userProfileService.toProfileView.mockReturnValue(view);

            await expect(useCase.execute(user.id)).resolves.toEqual({
                data: view,
            });

            expect(userService.getOne).toHaveBeenCalledWith(user.id);
            expect(userProfileService.toProfileView).toHaveBeenCalledWith(user);
        });
    });
});
