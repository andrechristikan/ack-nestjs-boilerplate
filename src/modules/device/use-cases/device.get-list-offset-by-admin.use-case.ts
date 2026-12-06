import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { Prisma } from '@generated/prisma-client/client';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationFilterUtil } from '@common/pagination/utils/pagination.filter.util';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { DeviceAdminListRequestDto } from '@modules/device/dtos/request/device.admin-list.request.dto';
import type { DeviceOwnershipResponseDto } from '@modules/device/dtos/response/device.ownership.response.dto';
import { DeviceService } from '@modules/device/services/device.service';
import { Injectable } from '@nestjs/common';
import { DeviceOrderBy } from '@modules/device/constants/device.list.constant';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { EnumDeviceOrderBy } from '@modules/device/enums/device.enum';

@Injectable()
export class DeviceGetListOffsetByAdminUseCase implements IAppUseCase<
    [string, DeviceAdminListRequestDto],
    IResponsePaginationReturn<DeviceOwnershipResponseDto>
> {
    constructor(
        private readonly deviceService: DeviceService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly paginationFilterUtil: PaginationFilterUtil,
        private readonly objectStorageService: ObjectStorageService,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        userId: string,
        query: DeviceAdminListRequestDto
    ): Promise<IResponsePaginationReturn<DeviceOwnershipResponseDto>> {
        const { params, storePatch } = this.paginationQueryUtil.offset(query, {
            orderBy: DeviceOrderBy,
            defaultOrderBy: EnumDeviceOrderBy.latest,
        });
        const isRevoked = this.paginationFilterUtil.equalBoolean(
            Prisma.DeviceOwnershipScalarFieldEnum.isRevoked,
            query.isRevoked
        );
        this.requestStoreService.merge(PaginationStoreKey, {
            ...storePatch,
            filters: {
                ...storePatch.filters,
                ...(isRevoked?.storeFilter ?? {}),
            },
        });

        const { data, ...others } =
            await this.deviceService.getListOffsetByAdmin(
                userId,
                params,
                isRevoked?.where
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
                    isCurrentDevice: false,
                };
            }
        );

        return {
            data: deviceOwnerships,
            ...others,
        };
    }
}
