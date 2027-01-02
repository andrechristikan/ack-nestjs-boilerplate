import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import type { IUserProfileView } from '@modules/user/interfaces/user.interface';
import { UserService } from '@modules/user/services/user.service';
import { UserProfileService } from '@modules/user/services/user.profile.service';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';

@Injectable()
export class UserGetOneUseCase implements IAppUseCase<
    [string],
    IResponseReturn<IUserProfileView>
> {
    constructor(
        private readonly userService: UserService,
        private readonly userProfileService: UserProfileService
    ) {}

    async execute(id: string): Promise<IResponseReturn<IUserProfileView>> {
        const user = await this.userService.getOne(id);

        const data = this.userProfileService.toProfileView(user);

        return { data };
    }
}
