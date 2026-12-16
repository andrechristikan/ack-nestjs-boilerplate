import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { DeviceSharedListRequestDto } from '@modules/device/dtos/request/device.shared-list.request.dto';
import type { DeviceOwnershipResponseDto } from '@modules/device/dtos/response/device.ownership.response.dto';
import { DeviceService } from '@modules/device/services/device.service';
import { Injectable } from '@nestjs/common';
import {
    DeviceCursorOrderBy,
    DeviceSharedListCursorScope,
} from '@modules/device/constants/device.list.constant';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import { EnumDeviceCursorOrderBy } from '@modules/device/enums/device.enum';

@Injectable()
export class DeviceGetListCursorUseCase implements IAppUseCase<
    [IAuthJwtAccessContext, DeviceSharedListRequestDto],
    IResponsePaginationReturn<DeviceOwnershipResponseDto>
> {
    constructor(
        private readonly deviceService: DeviceService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly objectStorageService: ObjectStorageService,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        authContext: IAuthJwtAccessContext,
        query: DeviceSharedListRequestDto
    ): Promise<IResponsePaginationReturn<DeviceOwnershipResponseDto>> {
        const { params, storePatch } = this.paginationQueryUtil.cursor(query, {
            scope: DeviceSharedListCursorScope,
            orderBy: DeviceCursorOrderBy,
            defaultOrderBy: EnumDeviceCursorOrderBy.latest,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        const { data, ...others } = await this.deviceService.getListCursor(
            authContext.userId,
            authContext.sessionId,
            params
        );
        const deviceOwnerships: DeviceOwnershipResponseDto[] = data.map(
            deviceOwnership => {
                const photo = this.objectStorageService.toAssetResponse(
                    deviceOwnership.revokedBy?.photo ?? null
                );
                return {
                    ...deviceOwnership,
                    revokedBy: deviceOwnership.revokedBy
                        ? { ...deviceOwnership.revokedBy, photo }
                        : null,
                    activeSessionCount: deviceOwnership._count.sessions,
                    isCurrentDevice: deviceOwnership.sessions.length > 0,
                };
            }
        );

        return {
            data: deviceOwnerships,
            ...others,
        };
    }
}
