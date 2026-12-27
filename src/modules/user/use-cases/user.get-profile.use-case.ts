import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import { CountryService } from '@modules/country/services/country.service';
import type {
    IUserContext,
    IUserProfileView,
} from '@modules/user/interfaces/user.interface';
import { UserMobileNumberService } from '@modules/user/services/user.mobile-number.service';
import { UserProfileService } from '@modules/user/services/user.profile.service';
import { UserUtil } from '@modules/user/utils/user.util';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';

@Injectable()
export class UserGetProfileUseCase implements IAppUseCase<
    [IUserContext],
    IResponseReturn<IUserProfileView>
> {
    constructor(
        private readonly userProfileService: UserProfileService,
        private readonly countryService: CountryService,
        private readonly userMobileNumberService: UserMobileNumberService,
        private readonly userUtil: UserUtil
    ) {}

    async execute({
        user,
    }: IUserContext): Promise<IResponseReturn<IUserProfileView>> {
        const [country, mobileNumbers] = await Promise.all([
            this.countryService.getOne(user.countryId),
            this.userMobileNumberService.getListByUser(user.id),
        ]);

        const profile = { ...user, country, mobileNumbers };
        const censored = this.userUtil.toCensoredProfile(profile);

        const data = this.userProfileService.toProfileView(censored);

        return { data };
    }
}
