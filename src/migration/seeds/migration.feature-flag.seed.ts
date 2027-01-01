import { CacheService } from '@common/cache/services/cache.service';
import { EnumAppEnvironment } from '@app/enums/app.enum';
import { DatabaseService } from '@common/database/services/database.service';
import { MigrationSeedBase } from '@migration/bases/migration.seed.base';
import { MigrationFeatureFlagData } from '@migration/data/migration.feature-flag.data';
import { MigrationUserSuperAdminId } from '@migration/data/migration.user.data';
import type { IMigrationSeed } from '@migration/interfaces/migration.seed.interface';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@generated/prisma-client/client';
import { Command } from 'nest-commander';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';

@Command({
    name: 'featureFlag',
    description: 'Seed/Remove Feature Flags',
    allowUnknownOptions: false,
})
export class MigrationFeatureFlagSeed
    extends MigrationSeedBase
    implements IMigrationSeed
{
    private readonly logger = new Logger(MigrationFeatureFlagSeed.name);

    private readonly env: EnumAppEnvironment;
    private readonly featureFlags: Prisma.FeatureFlagCreateInput[] = [];
    private readonly seedTransactionTimeoutInMs: number;

    constructor(
        protected override readonly cacheService: CacheService,
        private readonly databaseService: DatabaseService,
        private readonly configService: ConfigService
    ) {
        super(cacheService);

        this.env = this.configService.get<EnumAppEnvironment>('app.env')!;
        this.featureFlags = MigrationFeatureFlagData[this.env];
        this.seedTransactionTimeoutInMs = this.configService.get<number>(
            'database.seedTransactionTimeoutInMs'
        )!;
    }

    async seed(): Promise<void> {
        this.logger.log('Seeding Feature Flags...');
        this.logger.log(
            { count: this.featureFlags.length },
            'Found feature flags to seed'
        );

        try {
            await this.databaseService.withTransaction(
                async tx => {
                    const upsertFeatureFlags = this.featureFlags.map(
                        featureFlag =>
                            tx.featureFlag.upsert({
                                where: {
                                    key: featureFlag.key,
                                },
                                create: {
                                    ...featureFlag,
                                    createdBy: MigrationUserSuperAdminId,
                                    updatedBy: MigrationUserSuperAdminId,
                                },
                                update: {
                                    updatedBy: MigrationUserSuperAdminId,
                                },
                            })
                    );
                    await Promise.all(upsertFeatureFlags);
                },
                { timeout: this.seedTransactionTimeoutInMs }
            );
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(
                error,
                'Seeding feature flags failed'
            );
        }

        this.logger.log('Feature Flags seeded successfully.');

        return;
    }

    async remove(): Promise<void> {
        this.logger.log('Removing back Feature Flags...');

        try {
            await this.databaseService.withTransaction(
                async tx => {
                    // Sequential by design: side effects whose order is part of the contract
                    await tx.featureFlagTarget.deleteMany({});
                    await tx.featureFlag.deleteMany({});
                },
                { timeout: this.seedTransactionTimeoutInMs }
            );
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(
                error,
                'Removing feature flags failed'
            );
        }

        this.logger.log('Feature Flags removed successfully.');

        return;
    }
}
