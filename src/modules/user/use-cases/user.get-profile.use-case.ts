import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { CountryService } from '@modules/country/services/country.service';
import type { UserProfileResponseDto } from '@modules/user/dtos/response/user.profile.response.dto';
import type { IUserContext } from '@modules/user/interfaces/user.interface';
import { UserMobileNumberService } from '@modules/user/services/user.mobile-number.service';
import { UserUtil } from '@modules/user/utils/user.util';
import { Injectable } from '@nestjs/common';

@Injectable()
export class UserGetProfileUseCase implements IAppUseCase<
    [IUserContext],
    IResponseReturn<UserProfileResponseDto>
> {
    constructor(
        private readonly objectStorageService: ObjectStorageService,
        private readonly countryService: CountryService,
        private readonly userMobileNumberService: UserMobileNumberService,
        private readonly userUtil: UserUtil
    ) {}

    async execute({
        user,
    }: IUserContext): Promise<IResponseReturn<UserProfileResponseDto>> {
        const [country, mobileNumbers] = await Promise.all([
            this.countryService.getOne(user.countryId),
            this.userMobileNumberService.getListByUser(user.id),
        ]);

        const profile = { ...user, country, mobileNumbers };
        const censored = this.userUtil.toCensoredProfile(profile);

        const photo = this.objectStorageService.toAssetResponse(censored.photo);
        return { data: { ...censored, photo } };
    }
}
