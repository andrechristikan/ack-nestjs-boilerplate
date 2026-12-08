import { EnumAppEnvironment } from '@app/enums/app.enum';
import { CacheService } from '@common/cache/services/cache.service';
import { DatabaseService } from '@common/database/services/database.service';
import { MigrationSeedBase } from '@migration/bases/migration.seed.base';
import { MigrationRoleData } from '@migration/data/migration.role.data';
import { MigrationUserSuperAdminId } from '@migration/data/migration.user.data';
import type { IMigrationRoleData } from '@migration/interfaces/migration.interface';
import type { IMigrationSeed } from '@migration/interfaces/migration.seed.interface';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Command } from 'nest-commander';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';

@Command({
    name: 'role',
    description: 'Seed/Remove Roles',
    allowUnknownOptions: false,
})
export class MigrationRoleSeed
    extends MigrationSeedBase
    implements IMigrationSeed
{
    private readonly logger = new Logger(MigrationRoleSeed.name);

    private readonly env: EnumAppEnvironment;
    private readonly roles: IMigrationRoleData[] = [];
    private readonly seedTransactionTimeoutInMs: number;

    constructor(
        protected override readonly cacheService: CacheService,
        private readonly databaseService: DatabaseService,
        private readonly configService: ConfigService
    ) {
        super(cacheService);

        this.env = this.configService.get<EnumAppEnvironment>('app.env')!;
        this.roles = MigrationRoleData[this.env];
        this.seedTransactionTimeoutInMs = this.configService.get<number>(
            'database.seedTransactionTimeoutInMs'
        )!;
    }

    async seed(): Promise<void> {
        this.logger.log('Seeding Roles...');
        this.logger.log({ count: this.roles.length }, 'Found roles to seed');

        try {
            await this.databaseService.withTransaction(
                async tx => {
                    const upsertRoles = this.roles.map(role =>
                        tx.role.upsert({
                            where: {
                                name: role.name.toLowerCase(),
                            },
                            create: {
                                name: role.name.toLowerCase(),
                                description: role.description,
                                type: role.type,
                                isImmutable: role.isImmutable,
                                createdBy: MigrationUserSuperAdminId,
                                updatedBy: MigrationUserSuperAdminId,
                            },
                            update: {
                                updatedBy: MigrationUserSuperAdminId,
                            },
                        })
                    );
                    await Promise.all(upsertRoles);
                },
                { timeout: this.seedTransactionTimeoutInMs }
            );
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(error, 'Seeding roles failed');
        }

        this.logger.log('Roles seeded successfully.');

        return;
    }

    async remove(): Promise<void> {
        this.logger.log('Removing back Roles...');

        try {
            await this.databaseService.client.role.deleteMany({});
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(error, 'Removing roles failed');
        }

        this.logger.log('Roles removed successfully.');

        return;
    }
}
