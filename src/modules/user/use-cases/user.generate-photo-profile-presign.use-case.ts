import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import type { IStorageSignedUpload } from '@common/storage/interfaces/storage.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import type { UserGeneratePhotoProfileRequestDto } from '@modules/user/dtos/request/user.generate-photo-profile.request.dto';
import { UserProfileService } from '@modules/user/services/user.profile.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class UserGeneratePhotoProfilePresignUseCase implements IAppUseCase<
    [IAuthJwtAccessContext, UserGeneratePhotoProfileRequestDto],
    IResponseReturn<IStorageSignedUpload>
> {
    constructor(private readonly userProfileService: UserProfileService) {}

    async execute(
        authContext: IAuthJwtAccessContext,
        { extension, size }: UserGeneratePhotoProfileRequestDto
    ): Promise<IResponseReturn<IStorageSignedUpload>> {
        const presign =
            await this.userProfileService.generatePhotoProfilePresign(
                authContext.userId,
                {
                    extension,
                    size,
                }
            );

        return { data: presign };
    }
}
