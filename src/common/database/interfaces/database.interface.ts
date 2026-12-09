import type { AppBaseException } from '@app/exceptions/app.base.exception';
import type { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { Prisma } from '@generated/prisma-client/client';

type IDatabaseScalarFieldEnum<M extends Prisma.ModelName> =
    (typeof Prisma)[`${M}ScalarFieldEnum`];

export type IDatabaseScalarField = {
    [
        M in Prisma.ModelName
    ]: IDatabaseScalarFieldEnum<M>[keyof IDatabaseScalarFieldEnum<M>];
}[Prisma.ModelName];

export type IDatabaseExceptionClass = new () => AppBaseException;

export interface IDatabaseErrorContract {
    [EnumDatabasePrismaErrorCode.recordNotFound]?: IDatabaseExceptionClass;
    [EnumDatabasePrismaErrorCode.uniqueConstraint]?: {
        [F in IDatabaseScalarField]?: IDatabaseExceptionClass;
    };
}
