import { CacheService } from '@common/cache/services/cache.service';
import { EnumAppEnvironment } from '@app/enums/app.enum';
import { DatabaseService } from '@common/database/services/database.service';
import { MigrationSeedBase } from '@migration/bases/migration.seed.base';
import { MigrationCountryData } from '@migration/data/migration.country.data';
import { MigrationUserSuperAdminId } from '@migration/data/migration.user.data';
import type { IMigrationSeed } from '@migration/interfaces/migration.seed.interface';
import type { Prisma } from '@generated/prisma-client/client';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Command } from 'nest-commander';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';

@Command({
    name: 'country',
    description: 'Seed/Remove Countries',
    allowUnknownOptions: false,
})
export class MigrationCountrySeed
    extends MigrationSeedBase
    implements IMigrationSeed
{
    private readonly logger = new Logger(MigrationCountrySeed.name);

    private readonly env: EnumAppEnvironment;
    private readonly countries: Prisma.CountryCreateInput[] = [];
    private readonly seedTransactionTimeoutInMs: number;

    constructor(
        protected override readonly cacheService: CacheService,
        private readonly databaseService: DatabaseService,
        private readonly configService: ConfigService
    ) {
        super(cacheService);

        this.env = this.configService.get<EnumAppEnvironment>('app.env')!;
        this.countries = MigrationCountryData[this.env];
        this.seedTransactionTimeoutInMs = this.configService.get<number>(
            'database.seedTransactionTimeoutInMs'
        )!;
    }

    async seed(): Promise<void> {
        this.logger.log('Seeding Countries...');
        this.logger.log(
            { count: this.countries.length },
            'Found countries to seed'
        );

        try {
            await this.databaseService.withTransaction(
                async tx => {
                    const upsertCountries = this.countries.map(country =>
                        tx.country.upsert({
                            where: {
                                alpha2Code: country.alpha2Code,
                            },
                            create: {
                                ...country,
                                createdBy: MigrationUserSuperAdminId,
                                updatedBy: MigrationUserSuperAdminId,
                            },
                            update: {
                                updatedBy: MigrationUserSuperAdminId,
                            },
                        })
                    );
                    await Promise.all(upsertCountries);
                },
                { timeout: this.seedTransactionTimeoutInMs }
            );
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(error, 'Seeding countries failed');
        }

        this.logger.log('Countries seeded successfully.');

        return;
    }

    async remove(): Promise<void> {
        this.logger.log('Removing back Countries...');

        try {
            await this.databaseService.client.country.deleteMany({
                where: {},
            });
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(error, 'Removing countries failed');
        }

        this.logger.log('Countries removed successfully.');

        return;
    }
}
