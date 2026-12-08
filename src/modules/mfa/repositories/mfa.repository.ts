import { DatabaseRepositoryBase } from '@common/database/bases/database.repository.base';
import { DatabaseEmptyErrorContract } from '@common/database/contracts/database.empty-error.contract';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import { DatabaseUtil } from '@common/database/utils/database.util';
import {
    MfaRefSelect,
    MfaWithBackupCodesInclude,
} from '@modules/mfa/constants/mfa.constant';
import type { IMfa, IMfaCreate } from '@modules/mfa/interfaces/mfa.interface';
import type { IMfaRepository } from '@modules/mfa/interfaces/mfa.repository.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class MfaRepository
    extends DatabaseRepositoryBase
    implements IMfaRepository
{
    protected override readonly errorContract = DatabaseEmptyErrorContract;

    constructor(
        private readonly databaseService: DatabaseService,
        protected override readonly databaseUtil: DatabaseUtil
    ) {
        super();
    }

    async findOneByUserId(userId: string): Promise<IMfa | null> {
        return this.databaseService.client.mfa.findUnique({
            where: { userId },
            include: MfaWithBackupCodesInclude,
        });
    }

    async findOneByUserIdInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<IMfa | null> {
        return tx.mfa.findUnique({
            where: { userId },
            include: MfaWithBackupCodesInclude,
        });
    }

    async createManyInTx(
        tx: IDatabaseTransactionClient,
        entries: IMfaCreate[]
    ): Promise<void> {
        await tx.mfa.createMany({
            data: entries.map(({ userId, createdBy }) => ({
                userId,
                lockedUntil: null,
                createdBy,
            })),
        });
    }

    async deleteByUserInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<void> {
        await tx.mfa.deleteMany({ where: { userId } });
    }

    async incrementAttemptInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        maxAttempt: number,
        lockedUntil: Date,
        updatedBy: string
    ): Promise<boolean> {
        const { attempt } = await tx.mfa.update({
            where: { userId },
            data: { attempt: { increment: 1 }, updatedBy },
            select: MfaRefSelect,
        });
        if (attempt < maxAttempt) {
            return false;
        }

        await tx.mfa.update({
            where: { userId },
            data: { attempt: 0, lockedUntil, updatedBy },
        });

        return true;
    }

    async resetAttemptInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        updatedBy: string | null
    ): Promise<void> {
        await tx.mfa.updateMany({
            where: { userId },
            data: { attempt: 0, lockedUntil: null, updatedBy },
        });
    }

    async createBackupCodesInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        backupCodesHashed: string[]
    ): Promise<boolean> {
        const mfa = await tx.mfa.findUnique({
            where: { userId, backupCodes: { none: { usedAt: null } } },
            select: MfaRefSelect,
        });
        if (mfa === null) {
            return false;
        }

        const { count } = await tx.mfaBackupCode.createMany({
            data: backupCodesHashed.map(codeHash => ({
                mfaId: mfa.id,
                codeHash,
            })),
        });

        return count > 0;
    }

    async regenerateBackupCodesInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        backupCodesHashed: string[]
    ): Promise<boolean> {
        const mfa = await tx.mfa.findUnique({
            where: { userId },
            select: MfaRefSelect,
        });
        if (mfa === null) {
            return false;
        }

        await tx.mfaBackupCode.deleteMany({ where: { mfaId: mfa.id } });
        const { count } = await tx.mfaBackupCode.createMany({
            data: backupCodesHashed.map(codeHash => ({
                mfaId: mfa.id,
                codeHash,
            })),
        });

        return count > 0;
    }

    async clearBackupCodesInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<void> {
        await tx.mfaBackupCode.deleteMany({ where: { mfa: { userId } } });
    }

    async consumeBackupCodeInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        backupCodeHash: string,
        usedAt: Date,
        updatedBy: string
    ): Promise<boolean> {
        try {
            const { count } = await tx.mfaBackupCode.updateMany({
                where: {
                    codeHash: backupCodeHash,
                    usedAt: null,
                    mfa: { userId },
                },
                data: { usedAt, updatedBy },
            });

            return count > 0;
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async resetByAdminInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<void> {
        await Promise.all([
            tx.mfaBackupCode.deleteMany({ where: { mfa: { userId } } }),
            tx.mfa.updateMany({
                where: { userId },
                data: { attempt: 0, lockedUntil: null },
            }),
        ]);
    }
}
