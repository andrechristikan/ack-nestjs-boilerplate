import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { IDatabaseErrorContract } from '@common/database/interfaces/database.interface';
import { DeviceNotFoundException } from '@modules/device/exceptions/device.not-found.exception';

/** @public */
export const DeviceOwnershipDatabaseErrorContract = {
    [EnumDatabasePrismaErrorCode.recordNotFound]: DeviceNotFoundException,
} satisfies IDatabaseErrorContract;
