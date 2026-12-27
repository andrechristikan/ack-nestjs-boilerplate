import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import { DatabaseService } from '@common/database/services/database.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import type { StorageSignedUploadCompleteRequestDto } from '@common/storage/dtos/request/storage.signed-upload-complete.request.dto';
import type { IStorageConfirm } from '@common/storage/interfaces/storage.interface';
import type { UserImportResponseDto } from '@modules/user/dtos/response/user.import.response.dto';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import type { IUserImport } from '@modules/user/interfaces/user.interface';
import { UserImportService } from '@modules/user/services/user.import.service';
import { UserQueue } from '@modules/user/queues/user.queue';
import { Injectable } from '@nestjs/common';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class UserImportByAdminUseCase implements IAppUseCase<
    [
        IRequestContext,
        IApiKeyContext,
        IAuthJwtAccessContext,
        StorageSignedUploadCompleteRequestDto,
    ],
    IResponseReturn<UserImportResponseDto>
> {
    constructor(
        private readonly userQueue: UserQueue,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly userImportService: UserImportService,
        private readonly databaseService: DatabaseService,
        private readonly outboxService: OutboxService
    ) {}

    private async validateImport(
        confirm: IStorageConfirm
    ): Promise<IUserImport[]> {
        const { body } =
            this.userImportService.assertImportConfirmedByAdmin(confirm);
        const data = await this.userImportService.readImportRowsByAdmin(body);
        const rows = data.map(({ email, name, username }) => ({
            email,
            name: name ?? null,
            username,
        }));
        const emails = rows.map(item => item.email);
        const usernames = rows.map(item => item.username);
        const { existingEmails, usernameChecks } =
            await this.userImportService.getImportByAdminChecks(
                emails,
                usernames
            );
        this.userImportService.assertEmailsAvailable(existingEmails);
        this.userImportService.assertImportByAdminRows(rows, usernameChecks);

        return rows;
    }

    async execute(
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        { key }: StorageSignedUploadCompleteRequestDto
    ): Promise<IResponseReturn<UserImportResponseDto>> {
        const confirm = await this.userImportService.checkImportByAdmin(
            authContext,
            { key }
        );
        const asset = { disk: EnumStorageDisk.private, key };

        let rows: IUserImport[];
        try {
            rows = await this.validateImport(confirm);
        } catch (err: unknown) {
            const isRefusal = this.userImportService.isImportRefusal(err);
            if (err instanceof AppBaseException) {
                if (isRefusal) {
                    await this.databaseService.withTransaction(async tx =>
                        this.userImportService.deleteRejectedImportInTx(
                            tx,
                            authContext,
                            asset
                        )
                    );
                }

                throw err;
            }

            throw new AppUnknownException(err);
        }

        const activityLog = this.activityLogQueue.toPayload(
            requestContext,
            apiKeyContext,
            authContext,
            null
        );
        const importEffect = this.userQueue.importByAdminEffect(
            rows,
            activityLog
        );
        const deleteEffect = this.userQueue.deleteImportEffect(
            authContext.userId,
            asset
        );
        const [outboxId] = await this.databaseService.withTransaction(
            async tx =>
                this.outboxService.addManyInTx(tx, [importEffect, deleteEffect])
        );

        return { data: { outboxId: outboxId! } };
    }
}
