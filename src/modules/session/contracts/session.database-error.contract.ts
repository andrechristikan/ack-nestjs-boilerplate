import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { IDatabaseErrorContract } from '@common/database/interfaces/database.interface';
import { SessionNotFoundException } from '@modules/session/exceptions/session.not-found.exception';

/** @public */
export const SessionDatabaseErrorContract = {
    [EnumDatabasePrismaErrorCode.recordNotFound]: SessionNotFoundException,
} satisfies IDatabaseErrorContract;
