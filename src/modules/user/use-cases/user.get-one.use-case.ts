import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import type { UserProfileResponseDto } from '@modules/user/dtos/response/user.profile.response.dto';
import { UserService } from '@modules/user/services/user.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class UserGetOneUseCase implements IAppUseCase<
    [string],
    IResponseReturn<UserProfileResponseDto>
> {
    constructor(
        private readonly userService: UserService,
        private readonly objectStorageService: ObjectStorageService
    ) {}

    async execute(
        id: string
    ): Promise<IResponseReturn<UserProfileResponseDto>> {
        const user = await this.userService.getOne(id);

        const photo = this.objectStorageService.toAssetResponse(user.photo);
        return { data: { ...user, photo } };
    }
}
