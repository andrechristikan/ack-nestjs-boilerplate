import { CacheService } from '@common/cache/services/cache.service';
import { EnumAppEnvironment } from '@app/enums/app.enum';
import { DatabaseService } from '@common/database/services/database.service';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { HelperArrayService } from '@common/helper/services/helper.array.service';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { faker } from '@faker-js/faker';
import { MigrationSeedBase } from '@migration/bases/migration.seed.base';
import {
    MigrationUserData,
    MigrationUserSuperAdminId,
} from '@migration/data/migration.user.data';
import type { IMigrationUserData } from '@migration/interfaces/migration.interface';
import type { IMigrationSeed } from '@migration/interfaces/migration.seed.interface';
import { AuthPasswordService } from '@modules/auth/services/auth.password.service';
import { UserTermPolicyContract } from '@modules/user/contracts/user.term-policy.contract';
import { UserVerificationUtil } from '@modules/user/utils/user.verification.util';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    EnumActivityLogAction,
    EnumNotificationChannel,
    EnumNotificationType,
    EnumPasswordHistoryType,
    EnumTermPolicyStatus,
    EnumUserSignUpFrom,
    EnumUserSignUpWith,
    EnumUserStatus,
    Prisma,
} from '@generated/prisma-client/client';
import { Command } from 'nest-commander';
import { ActivityLogUtil } from '@modules/activity-log/utils/activity-log.util';
import type { IRequestLog } from '@common/request/interfaces/request.interface';
import { RequestUtil } from '@common/request/utils/request.util';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';

@Command({
    name: 'user',
    description: 'Seed/Remove Users',
    allowUnknownOptions: false,
})
export class MigrationUserSeed
    extends MigrationSeedBase
    implements IMigrationSeed
{
    private readonly logger = new Logger(MigrationUserSeed.name);

    private readonly env: EnumAppEnvironment;
    private readonly users: IMigrationUserData[] = [];
    private readonly seedTransactionTimeoutInMs: number;

    constructor(
        protected override readonly cacheService: CacheService,
        private readonly databaseService: DatabaseService,
        private readonly configService: ConfigService,
        private readonly databaseUtil: DatabaseUtil,
        private readonly authPasswordService: AuthPasswordService,
        private readonly userVerificationUtil: UserVerificationUtil,
        private readonly helperArrayService: HelperArrayService,
        private readonly helperDateService: HelperDateService,
        private readonly activityLogUtil: ActivityLogUtil,
        private readonly requestUtil: RequestUtil
    ) {
        super(cacheService);

        this.env = this.configService.get<EnumAppEnvironment>('app.env')!;
        this.users = MigrationUserData[this.env];
        this.seedTransactionTimeoutInMs = this.configService.get<number>(
            'database.seedTransactionTimeoutInMs'
        )!;
    }

    async seed(): Promise<void> {
        this.logger.log('Seeding Users...');
        this.logger.log({ count: this.users.length }, 'Found users to seed');

        const roleNames = this.users.map(user => user.role);
        const uniqueRoles = this.helperArrayService.unique(roleNames);
        const countryCodes = this.users.map(user => user.country);
        const uniqueCountries = this.helperArrayService.unique(countryCodes);
        const emails = this.users.map(user => user.email.toLowerCase());

        // Sequential by design: a cheap check before the expensive or external work it guards
        const [roles, countries, publishedTermPolicies, existingUsers] =
            await Promise.all([
                this.databaseService.client.role.findMany({
                    where: { name: { in: uniqueRoles } },
                    select: { id: true, name: true },
                }),
                this.databaseService.client.country.findMany({
                    where: { alpha2Code: { in: uniqueCountries } },
                    select: { id: true, alpha2Code: true },
                }),
                this.databaseService.client.termPolicy.findMany({
                    where: {
                        type: { in: [...UserTermPolicyContract.requiredTypes] },
                        status: EnumTermPolicyStatus.published,
                    },
                    orderBy: { version: Prisma.SortOrder.desc },
                    select: { id: true, type: true },
                }),
                this.databaseService.client.user.findMany({
                    where: { email: { in: emails } },
                    select: { id: true, email: true },
                }),
            ]);

        if (roles.length !== uniqueRoles.length) {
            this.logger.warn('Roles not found for users, cannot seed.');
            return;
        }

        if (countries.length !== uniqueCountries.length) {
            this.logger.warn('Countries not found for users, cannot seed.');
            return;
        }

        const termPolicies = UserTermPolicyContract.requiredTypes.flatMap(
            type =>
                publishedTermPolicies
                    .filter(policy => policy.type === type)
                    .slice(0, 1)
        );
        if (
            termPolicies.length !== UserTermPolicyContract.requiredTypes.length
        ) {
            this.logger.warn('TermPolicies not found for users, cannot seed.');
            return;
        }

        const existingEmails = new Set(existingUsers.map(user => user.email));
        const roleIdByName = new Map(roles.map(role => [role.name, role.id]));
        const countryIdByCode = new Map(
            countries.map(country => [country.alpha2Code, country.id])
        );

        try {
            const today = this.helperDateService.now();

            const userAgent = this.requestUtil.parseUserAgent(
                faker.internet.userAgent()
            );
            const ip = faker.internet.ip();
            const requestLog: IRequestLog = {
                userAgent,
                ipAddress: ip,
                geoLocation: null,
            };

            const plainPasswords = this.users.map(user => {
                if (user.password !== null) {
                    return user.password;
                }
                return this.authPasswordService.createRandom();
            });
            const createPasswords = plainPasswords.map(plainPassword =>
                this.authPasswordService.create(plainPassword)
            );
            const passwords = await Promise.all(createPasswords);
            const rows = this.users.map((user, index) => {
                const email = user.email.toLowerCase();
                const generatedUserId = this.databaseUtil.createId();
                const userId = user.id ?? generatedUserId;

                let createdActivity: Prisma.ActivityLogCreateManyUserInput;
                if (userId === MigrationUserSuperAdminId) {
                    createdActivity =
                        this.activityLogUtil.buildCreateManyUserData(
                            MigrationUserSuperAdminId,
                            null,
                            EnumActivityLogAction.userCreated,
                            requestLog,
                            {}
                        );
                } else {
                    createdActivity =
                        this.activityLogUtil.buildCreateManyUserData(
                            MigrationUserSuperAdminId,
                            null,
                            EnumActivityLogAction.userCreatedByAdmin,
                            requestLog,
                            {
                                actorUserId: MigrationUserSuperAdminId,
                                timestamp: today,
                            }
                        );
                }

                const password = passwords[index]!;
                const verification =
                    this.userVerificationUtil.createVerified(email);

                return {
                    user,
                    email,
                    userId,
                    countryId: countryIdByCode.get(user.country)!,
                    roleId: roleIdByName.get(user.role)!,
                    password,
                    generatedPassword:
                        user.password === null ? plainPasswords[index]! : null,
                    verification,
                    activityLogs: [
                        createdActivity,
                        this.activityLogUtil.buildCreateManyUserData(
                            MigrationUserSuperAdminId,
                            null,
                            EnumActivityLogAction.userEmailVerified,
                            requestLog,
                            {}
                        ),
                        ...termPolicies.map(() =>
                            this.activityLogUtil.buildCreateManyUserData(
                                userId,
                                null,
                                EnumActivityLogAction.userTermPolicyAccepted,
                                requestLog,
                                {}
                            )
                        ),
                    ],
                    isNew: !existingEmails.has(email),
                };
            });
            const adminCreateRows: Prisma.ActivityLogCreateManyInput[] = rows
                .filter(
                    row => row.isNew && row.userId !== MigrationUserSuperAdminId
                )
                .map(row => {
                    const adminCreateData =
                        this.activityLogUtil.buildCreateManyUserData(
                            MigrationUserSuperAdminId,
                            null,
                            EnumActivityLogAction.adminUserCreated,
                            requestLog,
                            {
                                targetUserId: row.userId,
                                targetUsername: row.user.username,
                                timestamp: today,
                            }
                        );

                    return {
                        userId: MigrationUserSuperAdminId,
                        ...adminCreateData,
                    };
                });

            await this.databaseService.withTransaction(
                async tx => {
                    const upsertUsers = rows.map(row => {
                        const {
                            passwordCreated,
                            passwordHash,
                            passwordPeriodExpired,
                        } = row.password;
                        const { reference, token, type, action } =
                            row.verification;

                        return tx.user.upsert({
                            where: {
                                email: row.email,
                            },
                            create: {
                                id: row.userId,
                                email: row.email,
                                name: row.user.name,
                                countryId: row.countryId,
                                roleId: row.roleId,
                                password: passwordHash,
                                passwordCreated,
                                passwordExpired: null,
                                passwordAttempt: 0,
                                signUpAt: today,
                                isVerified: true,
                                verifiedAt: today,
                                signUpWith: EnumUserSignUpWith.credential,
                                signUpFrom: EnumUserSignUpFrom.system,
                                status: EnumUserStatus.active,
                                username: row.user.username,
                                deletedAt: null,
                                createdBy: MigrationUserSuperAdminId,
                                updatedBy: MigrationUserSuperAdminId,
                                passwordHistories: {
                                    create: {
                                        password: passwordHash,
                                        type: EnumPasswordHistoryType.admin,
                                        expiredAt: passwordPeriodExpired,
                                        createdAt: passwordCreated,
                                        createdBy: MigrationUserSuperAdminId,
                                    },
                                },
                                verifications: {
                                    create: {
                                        expiredAt: today,
                                        verifiedAt: today,
                                        reference,
                                        token,
                                        type,
                                        action,
                                        createdBy: MigrationUserSuperAdminId,
                                        updatedBy: MigrationUserSuperAdminId,
                                        to: row.user.email,
                                        isUsed: true,
                                    },
                                },
                                activityLogs: {
                                    createMany: {
                                        data: row.activityLogs,
                                    },
                                },
                                acceptances: {
                                    createMany: {
                                        data: termPolicies.map(termPolicy => ({
                                            termPolicyId: termPolicy.id,
                                            createdBy:
                                                MigrationUserSuperAdminId,
                                        })),
                                    },
                                },
                                notificationSettings: {
                                    createMany: {
                                        data: Object.values(
                                            EnumNotificationChannel
                                        )
                                            .map(channel =>
                                                Object.values(
                                                    EnumNotificationType
                                                ).map(notificationType => ({
                                                    channel,
                                                    type: notificationType,
                                                    isActive: true,
                                                    createdBy:
                                                        MigrationUserSuperAdminId,
                                                    updatedBy:
                                                        MigrationUserSuperAdminId,
                                                }))
                                            )
                                            .flat(),
                                    },
                                },
                                mfa: {
                                    create: {
                                        backupCodes: [],
                                        lockedUntil: null,
                                        createdBy: MigrationUserSuperAdminId,
                                        updatedBy: MigrationUserSuperAdminId,
                                    },
                                },
                            },
                            update: {
                                updatedBy: MigrationUserSuperAdminId,
                            },
                        });
                    });

                    let createAdminEntries: Promise<Prisma.BatchPayload> =
                        Promise.resolve({
                            count: 0,
                        });
                    if (adminCreateRows.length > 0) {
                        createAdminEntries = tx.activityLog.createMany({
                            data: adminCreateRows,
                        });
                    }

                    await Promise.all([...upsertUsers, createAdminEntries]);
                },
                { timeout: this.seedTransactionTimeoutInMs }
            );

            const printed = rows.filter(
                row => row.isNew && row.generatedPassword !== null
            );
            if (printed.length > 0) {
                process.stdout.write('Generated user passwords, shown once:\n');
                for (const row of printed) {
                    process.stdout.write(
                        `${row.email} ${row.generatedPassword}\n`
                    );
                }
            }
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(error, 'Seeding users failed');
        }

        this.logger.log('Users seeded successfully.');

        return;
    }

    async remove(): Promise<void> {
        this.logger.log('Removing back Users...');

        try {
            await this.databaseService.withTransaction(
                async tx => {
                    // Sequential by design: side effects whose order is part of the contract
                    await Promise.all([
                        tx.notificationDelivery.deleteMany({}),
                        tx.termPolicyRecipient.deleteMany({}),
                        tx.notificationUserSetting.deleteMany({}),
                        tx.projectMember.deleteMany({}),
                        tx.workspaceJoinRequest.deleteMany({}),
                        tx.workspaceInvite.deleteMany({}),
                        tx.workspaceMember.deleteMany({}),
                        tx.mfaChallenge.deleteMany({}),
                        tx.mfaTotp.deleteMany({}),
                        tx.mfa.deleteMany({}),
                        tx.session.deleteMany({}),
                        tx.verification.deleteMany({}),
                        tx.passwordHistory.deleteMany({}),
                        tx.forgotPassword.deleteMany({}),
                        tx.activityLog.deleteMany({}),
                        tx.termPolicyUserAcceptance.deleteMany({}),
                        tx.featureFlagTarget.deleteMany({}),
                        tx.userSocial.deleteMany({}),
                        tx.mfaPasskey.deleteMany({}),
                    ]);
                    await Promise.all([
                        tx.notification.deleteMany({}),
                        tx.deviceOwnership.deleteMany({}),
                        tx.userMobileNumber.deleteMany({}),
                    ]);
                    await tx.user.deleteMany({});
                },
                { timeout: this.seedTransactionTimeoutInMs }
            );
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(error, 'Removing users failed');
        }

        this.logger.log('Users removed completed.');

        return;
    }
}
