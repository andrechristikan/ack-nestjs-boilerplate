import { DatabaseService } from '@common/database/services/database.service';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import type { IOutboxEffect } from '@common/outbox/interfaces/outbox.interface';
import { OutboxService } from '@common/outbox/services/outbox.service';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import { EnumActivityLogAction } from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { DeviceService } from '@modules/device/services/device.service';
import { RoleService } from '@modules/role/services/role.service';
import { SessionService } from '@modules/session/services/session.service';
import { UserService } from '@modules/user/services/user.service';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import type { IUserContext } from '@modules/user/interfaces/user.interface';

@Injectable()
export class DeviceRemoveByAdminUseCase implements IAppUseCase<
    [
        IRequestContext,
        IApiKeyContext,
        IAuthJwtAccessContext,
        IUserContext,
        string,
        string,
    ],
    IResponseReturn<void>
> {
    constructor(
        private readonly sessionService: SessionService,
        private readonly deviceService: DeviceService,
        private readonly roleService: RoleService,
        private readonly userService: UserService,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly databaseService: DatabaseService,
        private readonly outboxService: OutboxService,
        private readonly helperDateService: HelperDateService
    ) {}

    async execute(
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        userContext: IUserContext,
        userId: string,
        deviceOwnershipId: string
    ): Promise<IResponseReturn<void>> {
        // Sequential by design: a write after its checks
        const [target] = await Promise.all([
            this.userService.getOneWithRole(userId),
            this.deviceService.assertOwnershipUnrevoked(
                userId,
                deviceOwnershipId
            ),
        ]);
        this.roleService.assertActorOutranks(
            userContext.user.role.type,
            target.role.type
        );
        this.userService.assertUnblocked(target);

        const removedBy = authContext.userId;
        const isOwnedByOther = this.deviceService.isOwnedByOther(
            userId,
            removedBy
        );
        const now = this.helperDateService.now();
        await this.databaseService.withTransaction(async tx => {
            const revokedSessions =
                await this.sessionService.revokeByDeviceOwnershipInTx(
                    tx,
                    userId,
                    deviceOwnershipId,
                    removedBy,
                    now
                );
            const deviceOwnership =
                await this.deviceService.removeOwnershipInTx(
                    tx,
                    userId,
                    deviceOwnershipId,
                    removedBy,
                    now
                );

            const actorMetadata =
                this.deviceService.mapActivityLogActorMetadata(
                    deviceOwnership,
                    revokedSessions.length,
                    now
                );
            const entries: IOutboxEffect[] = [
                this.activityLogQueue.recordEffect(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    {
                        action: EnumActivityLogAction.adminDeviceRemoved,
                        metadata: actorMetadata,
                    }
                ),
            ];

            if (isOwnedByOther) {
                const targetMetadata =
                    this.deviceService.mapActivityLogTargetMetadata(
                        deviceOwnership,
                        removedBy,
                        revokedSessions.length,
                        now
                    );
                const targetEntry = this.activityLogQueue.recordEffect(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    {
                        action: EnumActivityLogAction.userDeviceRemovedByAdmin,
                        userId,
                        createdBy: removedBy,
                        metadata: targetMetadata,
                    }
                );
                entries.push(targetEntry);
            }
            await this.outboxService.addManyInTx(tx, entries);
        });

        return {};
    }
}
