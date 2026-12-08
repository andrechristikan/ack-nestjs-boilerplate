import { DatabaseService } from '@common/database/services/database.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import { EnumActivityLogAction } from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import type { IMfaTotpSetup } from '@modules/mfa/interfaces/mfa.interface';
import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import { MfaService } from '@modules/mfa/services/mfa.service';
import { MfaTotpService } from '@modules/mfa/services/mfa.totp.service';
import { UserPasswordService } from '@modules/user/services/user.password.service';
import type { IUserContext } from '@modules/user/interfaces/user.interface';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class MfaSetupTotpUseCase implements IAppUseCase<
    [IRequestContext, IApiKeyContext, IAuthJwtAccessContext, IUserContext],
    IResponseReturn<IMfaTotpSetup>
> {
    constructor(
        private readonly mfaService: MfaService,
        private readonly mfaTotpService: MfaTotpService,
        private readonly userPasswordService: UserPasswordService,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly databaseService: DatabaseService,
        private readonly outboxService: OutboxService
    ) {}

    async execute(
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        userContext: IUserContext
    ): Promise<IResponseReturn<IMfaTotpSetup>> {
        const { user } = userContext;
        this.userPasswordService.assertPasswordSet(user);
        // Sequential by design: a write after its checks
        const [state] = await Promise.all([
            this.mfaService.getFactorState(authContext.userId),
            this.mfaService.assertEnrollmentAllowed(EnumMfaMethod.totp),
        ]);
        this.mfaTotpService.assertSetupAllowed(state.totp);

        const setup = await this.databaseService.withTransaction(async tx => {
            const totpSetup = await this.mfaTotpService.setupInTx(
                tx,
                authContext.userId,
                user.email
            );
            const entry = this.activityLogQueue.recordEffect(
                requestContext,
                apiKeyContext,
                authContext,
                null,
                {
                    action: EnumActivityLogAction.userMfaTotpSetUp,
                    userId: authContext.userId,
                    createdBy: authContext.userId,
                }
            );
            await this.outboxService.addInTx(tx, entry);

            return totpSetup;
        });

        return { data: setup };
    }
}
