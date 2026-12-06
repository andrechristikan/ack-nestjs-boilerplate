import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { IDatabaseErrorContract } from '@common/database/interfaces/database.interface';
import { FeatureFlagNotFoundException } from '@modules/feature-flag/exceptions/feature-flag.not-found.exception';

/** @public */
export const FeatureFlagDatabaseErrorContract = {
    [EnumDatabasePrismaErrorCode.recordNotFound]: FeatureFlagNotFoundException,
} satisfies IDatabaseErrorContract;
