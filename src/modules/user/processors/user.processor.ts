import type {
    IUserDeleteImportPayload,
    IUserDeletePhotoPayload,
    IUserDeleteSelfPayload,
    IUserExportByAdminPayload,
    IUserImportByAdminEncryptedPayload,
    IUserRevokeSocialTokenEncryptedPayload,
} from '@modules/user/interfaces/user.interface';
import { UserProcessDeleteImportUseCase } from '@modules/user/use-cases/user.process-delete-import.use-case';
import { UserProcessDeletePhotoUseCase } from '@modules/user/use-cases/user.process-delete-photo.use-case';
import { UserProcessDeleteSelfUseCase } from '@modules/user/use-cases/user.process-delete-self.use-case';
import { UserProcessExportByAdminUseCase } from '@modules/user/use-cases/user.process-export-by-admin.use-case';
import { UserProcessImportByAdminUseCase } from '@modules/user/use-cases/user.process-import-by-admin.use-case';
import { UserProcessRevokeSocialTokenUseCase } from '@modules/user/use-cases/user.process-revoke-social-token.use-case';
import { Job } from 'bullmq';
import { OutboxProcessorBase } from '@common/outbox/bases/outbox.processor.base';
import { QueueProcessor } from '@common/queue/decorators/queue.decorator';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumUserProcess } from '@modules/user/enums/user.enum';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';

@QueueProcessor(EnumQueueName.user)
export class UserProcessor extends OutboxProcessorBase {
    constructor(
        private readonly userProcessDeletePhotoUseCase: UserProcessDeletePhotoUseCase,
        private readonly userProcessDeleteImportUseCase: UserProcessDeleteImportUseCase,
        private readonly userProcessImportByAdminUseCase: UserProcessImportByAdminUseCase,
        private readonly userProcessExportByAdminUseCase: UserProcessExportByAdminUseCase,
        private readonly userProcessDeleteSelfUseCase: UserProcessDeleteSelfUseCase,
        private readonly userProcessRevokeSocialTokenUseCase: UserProcessRevokeSocialTokenUseCase
    ) {
        super();
    }

    protected async handle(
        job: Job<unknown, IQueueResponse, EnumUserProcess>,
        data: unknown,
        outboxId: string | null
    ): Promise<IQueueResponse> {
        switch (job.name) {
            case EnumUserProcess.deletePhoto:
                return await this.userProcessDeletePhotoUseCase.execute(
                    data as IUserDeletePhotoPayload
                );
            case EnumUserProcess.deleteImport:
                return await this.userProcessDeleteImportUseCase.execute(
                    data as IUserDeleteImportPayload
                );
            case EnumUserProcess.importByAdmin: {
                if (outboxId === null) {
                    this.throwUnrecoverable('user.queue.error.outboxIdMissing');
                }

                return await this.userProcessImportByAdminUseCase.execute(
                    outboxId,
                    data as IUserImportByAdminEncryptedPayload
                );
            }
            case EnumUserProcess.exportByAdmin: {
                if (outboxId === null) {
                    this.throwUnrecoverable('user.queue.error.outboxIdMissing');
                }

                return await this.userProcessExportByAdminUseCase.execute(
                    outboxId,
                    data as IUserExportByAdminPayload
                );
            }
            case EnumUserProcess.deleteSelf:
                return await this.userProcessDeleteSelfUseCase.execute(
                    data as IUserDeleteSelfPayload
                );
            case EnumUserProcess.revokeSocialToken:
                return await this.userProcessRevokeSocialTokenUseCase.execute(
                    data as IUserRevokeSocialTokenEncryptedPayload
                );
            default:
                this.throwUnknownProcess(
                    'user.queue.error.unknownProcess',
                    job.name
                );
        }
    }
}
