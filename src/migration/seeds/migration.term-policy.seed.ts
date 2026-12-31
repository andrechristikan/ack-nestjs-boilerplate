import { CacheService } from '@common/cache/services/cache.service';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { EnumAppEnvironment } from '@app/enums/app.enum';
import { EnumAwsS3Accessibility } from '@generated/prisma-client/client';
import { AwsS3Service } from '@common/aws/services/aws.s3.service';
import { DatabaseService } from '@common/database/services/database.service';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { EnumFileExtensionTemplate } from '@common/file/enums/file.enum';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import {
    EnumTermPolicyStatus,
    EnumTermPolicyType,
} from '@generated/prisma-client/client';
import { MigrationSeedBase } from '@migration/bases/migration.seed.base';
import { MigrationTermPolicyData } from '@migration/data/migration.term-policy.data';
import { MigrationUserSuperAdminId } from '@migration/data/migration.user.data';
import type { IMigrationTermPolicyData } from '@migration/interfaces/migration.interface';
import type { IMigrationSeed } from '@migration/interfaces/migration.seed.interface';
import { TermPolicyDefaultRequiredTypes } from '@modules/term-policy/constants/term-policy.constant';
import type { ITermPolicyContent } from '@modules/term-policy/interfaces/term-policy.interface';
import { TermPolicyUtil } from '@modules/term-policy/utils/term-policy.util';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'fs';
import { Command } from 'nest-commander';
import { join } from 'path';

@Command({
    name: 'termPolicy',
    description: 'Seed/Remove Term Policies',
    allowUnknownOptions: false,
})
export class MigrationTermPolicySeed
    extends MigrationSeedBase
    implements IMigrationSeed
{
    private readonly logger = new Logger(MigrationTermPolicySeed.name);

    private readonly env: EnumAppEnvironment;
    private readonly termPolicies: IMigrationTermPolicyData[] = [];
    private readonly seedTransactionTimeoutInMs: number;

    constructor(
        protected override readonly cacheService: CacheService,
        private readonly databaseService: DatabaseService,
        private readonly configService: ConfigService,
        private readonly awsS3Service: AwsS3Service,
        private readonly termPolicyUtil: TermPolicyUtil,
        private readonly helperDateService: HelperDateService
    ) {
        super(cacheService);

        this.env = this.configService.get<EnumAppEnvironment>('app.env')!;
        this.termPolicies = MigrationTermPolicyData[this.env];
        this.seedTransactionTimeoutInMs = this.configService.get<number>(
            'database.seedTransactionTimeoutInMs'
        )!;
    }

    private readTemplate(type: EnumTermPolicyType): Buffer {
        const templateDir = join(
            import.meta.dirname,
            '../../modules/term-policy/templates'
        );

        switch (type) {
            case EnumTermPolicyType.termsOfService:
                return readFileSync(
                    join(templateDir, 'term-policy.term.en.hbs')
                );
            case EnumTermPolicyType.privacy:
                return readFileSync(
                    join(templateDir, 'term-policy.privacy.en.hbs')
                );
            case EnumTermPolicyType.cookies:
                return readFileSync(
                    join(templateDir, 'term-policy.cookies.en.hbs')
                );
            case EnumTermPolicyType.marketing:
                return readFileSync(
                    join(templateDir, 'term-policy.marketing.en.hbs')
                );
        }
    }

    private async buildContent({
        type,
        version,
    }: IMigrationTermPolicyData): Promise<ITermPolicyContent> {
        const file = this.readTemplate(type);
        const key = this.termPolicyUtil.getContentKey(
            type,
            version,
            EnumMessageLanguage.en,
            { extension: EnumFileExtensionTemplate.hbs }
        );

        const privateItem = await this.awsS3Service.putItem(
            { file, key, size: file.length },
            { forceUpdate: true, access: EnumAwsS3Accessibility.private }
        );

        const publicPath = this.termPolicyUtil.getContentPublicPath(
            type,
            version
        );
        const publicItem = await this.awsS3Service.copyItem(
            privateItem,
            publicPath,
            {
                accessFrom: EnumAwsS3Accessibility.private,
                accessTo: EnumAwsS3Accessibility.public,
            }
        );

        return { language: EnumMessageLanguage.en, ...publicItem };
    }

    async seed(): Promise<void> {
        this.logger.log('Seeding TermPolicies...');
        this.logger.log(
            { count: this.termPolicies.length },
            'Found term policies to seed'
        );

        try {
            const keys = this.termPolicies.map(({ type, version }) => ({
                type,
                version,
            }));
            const existing =
                await this.databaseService.client.termPolicy.findMany({
                    where: {
                        OR: keys,
                    },
                    select: { type: true, version: true },
                });
            const existingKeys = new Set(
                existing.map(row => `${row.type}:${row.version}`)
            );
            const missing = this.termPolicies.filter(
                termPolicy =>
                    !existingKeys.has(
                        `${termPolicy.type}:${termPolicy.version}`
                    )
            );

            const rows = await Promise.all(
                missing.map(async termPolicy => {
                    const content = await this.buildContent(termPolicy);

                    return { ...termPolicy, content };
                })
            );
            const publishedAt = this.helperDateService.now();

            await this.databaseService.withTransaction(
                async tx => {
                    await Promise.all(
                        rows.map(({ type, version, content }) =>
                            tx.termPolicy.upsert({
                                where: { type_version: { type, version } },
                                create: {
                                    type,
                                    version,
                                    contents: {
                                        create: {
                                            ...content,
                                            createdBy:
                                                MigrationUserSuperAdminId,
                                            updatedBy:
                                                MigrationUserSuperAdminId,
                                        },
                                    },
                                    status: EnumTermPolicyStatus.published,
                                    publishedAt,
                                    createdBy: MigrationUserSuperAdminId,
                                    updatedBy: MigrationUserSuperAdminId,
                                },
                                update: {
                                    updatedBy: MigrationUserSuperAdminId,
                                },
                            })
                        )
                    );
                },
                { timeout: this.seedTransactionTimeoutInMs }
            );

            const published =
                await this.databaseService.client.termPolicy.findMany({
                    where: {
                        type: { in: TermPolicyDefaultRequiredTypes },
                        status: EnumTermPolicyStatus.published,
                    },
                    select: { type: true },
                });
            const publishedTypes = new Set(published.map(row => row.type));
            const unpublished = TermPolicyDefaultRequiredTypes.filter(
                type => !publishedTypes.has(type)
            );
            if (unpublished.length > 0) {
                throw new AppUnknownException(
                    null,
                    `Required term policies not published: ${unpublished.join(', ')}`
                );
            }
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(
                error,
                'Seeding term policies failed'
            );
        }

        this.logger.log('TermPolicies seeded successfully.');

        return;
    }

    async remove(): Promise<void> {
        this.logger.log('Removing back TermPolicies...');

        try {
            await this.databaseService.withTransaction(
                async tx => {
                    await tx.termPolicyUserAcceptance.deleteMany({});
                    await tx.termPolicyRecipient.deleteMany({});
                    await tx.termPolicy.deleteMany({});
                },
                { timeout: this.seedTransactionTimeoutInMs }
            );
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(
                error,
                'Removing term policies failed'
            );
        }

        this.logger.log('TermPolicies removed successfully.');

        return;
    }
}
