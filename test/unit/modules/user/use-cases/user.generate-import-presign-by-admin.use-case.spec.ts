import type { StorageSignedUploadRequestDto } from '@common/storage/dtos/request/storage.signed-upload.request.dto';
import type { IStorageSignedUpload } from '@common/storage/interfaces/storage.interface';
import { UserImportService } from '@modules/user/services/user.import.service';
import { UserGenerateImportPresignByAdminUseCase } from '@modules/user/use-cases/user.generate-import-presign-by-admin.use-case';
import type { TestingModule } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import {
    buildAuthJwtAccessContext,
    buildUser,
    buildUserContext,
} from '@test/unit/helpers/test.unit.request.helper';
import type { MockProxy } from 'vitest-mock-extended';
import { mock } from 'vitest-mock-extended';

describe('UserGenerateImportPresignByAdminUseCase', () => {
    const userImportService: MockProxy<UserImportService> =
        mock<UserImportService>();

    let useCase: UserGenerateImportPresignByAdminUseCase;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserGenerateImportPresignByAdminUseCase,
                { provide: UserImportService, useValue: userImportService },
            ],
        }).compile();
        useCase = module.get(UserGenerateImportPresignByAdminUseCase);
    });

    describe('execute', () => {
        const userContext = buildUserContext(
            buildUser('admin-sable', 'admin-sable@example.com')
        );
        const authContext = buildAuthJwtAccessContext(userContext.user.id);

        it('wraps the import presign of the admin in a response envelope', async () => {
            const dto: StorageSignedUploadRequestDto = { size: 2048 };
            const presign: IStorageSignedUpload = {
                key: 'temporary/imports/users/admin-sable/random.csv',
                url: 'https://s3.example.com/presign',
                method: 'PUT',
                headers: {},
                expiresInMs: 120_000,
            };
            userImportService.generateImportPresignByAdmin.mockResolvedValue(
                presign
            );

            await expect(useCase.execute(authContext, dto)).resolves.toEqual({
                data: presign,
            });
            expect(
                userImportService.generateImportPresignByAdmin
            ).toHaveBeenCalledWith(authContext, { size: 2048 });
        });
    });
});
