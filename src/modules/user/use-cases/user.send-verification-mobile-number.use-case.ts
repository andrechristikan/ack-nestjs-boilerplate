import { DatabaseService } from '@common/database/services/database.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import { EnumActivityLogAction } from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { UserMobileNumberService } from '@modules/user/services/user.mobile-number.service';
import { UserVerificationService } from '@modules/user/services/user.verification.service';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class UserSendVerificationMobileNumberUseCase implements IAppUseCase<
    [IRequestContext, IApiKeyContext, IAuthJwtAccessContext, string],
    IResponseReturn<void>
> {
    constructor(
        private readonly userMobileNumberService: UserMobileNumberService,
        private readonly userVerificationService: UserVerificationService,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly databaseService: DatabaseService,
        private readonly outboxService: OutboxService
    ) {}

    async execute(
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        mobileNumberId: string
    ): Promise<IResponseReturn<void>> {
        const { userId } = authContext;
        const [mobileNumber, isResendable] = await Promise.all([
            this.userMobileNumberService.getOneUnverifiedMobileNumber(
                userId,
                mobileNumberId
            ),
            this.userVerificationService.isMobileResendable(
                userId,
                mobileNumberId
            ),
        ]);
        this.userVerificationService.assertMobileSendAvailable();
        if (!isResendable) {
            return {};
        }

        const to = this.userMobileNumberService.toDialableNumber(mobileNumber);
        await this.databaseService.withTransaction(async tx => {
            await this.userVerificationService.sendMobileInTx(
                tx,
                userId,
                mobileNumberId,
                to
            );
            const entry = this.activityLogQueue.recordEffect(
                requestContext,
                apiKeyContext,
                authContext,
                null,
                {
                    action: EnumActivityLogAction.userVerificationMobileNumberSent,
                }
            );
            await this.outboxService.addInTx(tx, entry);
        });

        return {};
    }
}
