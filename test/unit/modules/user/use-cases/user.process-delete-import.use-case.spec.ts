import { MessageService } from '@common/message/services/message.service';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import type { IUserDeleteImportPayload } from '@modules/user/interfaces/user.interface';
import { UserImportService } from '@modules/user/services/user.import.service';
import { UserProcessDeleteImportUseCase } from '@modules/user/use-cases/user.process-delete-import.use-case';
import type { TestingModule } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import type { MockProxy } from 'vitest-mock-extended';
import { mock } from 'vitest-mock-extended';

describe('UserProcessDeleteImportUseCase', () => {
    const messageService: MockProxy<MessageService> = mock<MessageService>();
    const userImportService: MockProxy<UserImportService> =
        mock<UserImportService>();

    let useCase: UserProcessDeleteImportUseCase;

    const payload: IUserDeleteImportPayload = {
        userId: 'admin-1',
        disk: EnumStorageDisk.private,
        key: 'temporary/imports/users/admin-1/upload.csv',
    };

    beforeEach(async () => {
        messageService.setMessage.mockImplementation((path: string) => path);

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                { provide: MessageService, useValue: messageService },
                UserProcessDeleteImportUseCase,
                { provide: UserImportService, useValue: userImportService },
            ],
        }).compile();

        useCase = module.get(UserProcessDeleteImportUseCase);
    });

    describe('execute', () => {
        it('hands the stored disk and key to the user import domain and reports the key', async () => {
            const result = await useCase.execute(payload);

            expect(userImportService.deleteImportObject).toHaveBeenCalledWith({
                disk: EnumStorageDisk.private,
                key: payload.key,
            });
            expect(result).toEqual({
                message: 'user.queue.deleteImport',
                key: payload.key,
            });
        });

        it('rethrows the domain failure so BullMQ retries the job', async () => {
            const failure = new Error('s3 down');
            userImportService.deleteImportObject.mockRejectedValue(failure);

            const rejection = useCase.execute(payload);

            await expect(rejection).rejects.toBe(failure);
        });
    });
});
