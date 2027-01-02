import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import type { StorageSignedUploadRequestDto } from '@common/storage/dtos/request/storage.signed-upload.request.dto';
import type { IStorageSignedUpload } from '@common/storage/interfaces/storage.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import { UserImportService } from '@modules/user/services/user.import.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class UserGenerateImportPresignByAdminUseCase implements IAppUseCase<
    [IAuthJwtAccessContext, StorageSignedUploadRequestDto],
    IResponseReturn<IStorageSignedUpload>
> {
    constructor(private readonly userImportService: UserImportService) {}

    async execute(
        authContext: IAuthJwtAccessContext,
        { size }: StorageSignedUploadRequestDto
    ): Promise<IResponseReturn<IStorageSignedUpload>> {
        const presign =
            await this.userImportService.generateImportPresignByAdmin(
                authContext,
                { size }
            );

        return { data: presign };
    }
}
