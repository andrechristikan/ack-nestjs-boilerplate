import type { StorageSignedUploadRequestDto } from '@common/storage/dtos/request/storage.signed-upload.request.dto';
import type { IStorageSignedUpload } from '@common/storage/interfaces/storage.interface';
import { UserImportService } from '@modules/user/services/user.import.service';
import { UserImportGeneratePresignByAdminUseCase } from '@modules/user/use-cases/user.import-generate-presign-by-admin.use-case';
import type { TestingModule } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import {
    buildAuthJwtAccessContext,
    buildUser,
    buildUserContext,
} from '@test/unit/helpers/test.unit.request.helper';
import type { MockProxy } from 'vitest-mock-extended';
import { mock } from 'vitest-mock-extended';

describe('UserImportGeneratePresignByAdminUseCase', () => {
    const userImportService: MockProxy<UserImportService> =
        mock<UserImportService>();

    let useCase: UserImportGeneratePresignByAdminUseCase;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserImportGeneratePresignByAdminUseCase,
                { provide: UserImportService, useValue: userImportService },
            ],
        }).compile();
        useCase = module.get(UserImportGeneratePresignByAdminUseCase);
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
                expiresAt: new Date('2026-01-01T00:02:00.000Z'),
            };
            userImportService.generateImportPresign.mockResolvedValue(presign);

            await expect(useCase.execute(authContext, dto)).resolves.toEqual({
                data: presign,
            });
            expect(
                userImportService.generateImportPresign
            ).toHaveBeenCalledWith(authContext, { size: 2048 });
        });
    });
});
