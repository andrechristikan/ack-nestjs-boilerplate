import { CacheService } from '@common/cache/services/cache.service';
import { EnumAppEnvironment } from '@app/enums/app.enum';
import { DatabaseService } from '@common/database/services/database.service';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { MigrationSeedBase } from '@migration/bases/migration.seed.base';
import {
    MigrationUserData,
    MigrationUserSuperAdminId,
} from '@migration/data/migration.user.data';
import type { IMigrationUserData } from '@migration/interfaces/migration.interface';
import type { IMigrationSeed } from '@migration/interfaces/migration.seed.interface';
import {
    EnumWorkspaceMemberRole,
    Prisma,
} from '@generated/prisma-client/client';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Command } from 'nest-commander';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';

@Command({
    name: 'workspace',
    description: 'Seed/Remove Default Workspaces',
    allowUnknownOptions: false,
})
export class MigrationWorkspaceSeed
    extends MigrationSeedBase
    implements IMigrationSeed
{
    private readonly logger = new Logger(MigrationWorkspaceSeed.name);

    private readonly env: EnumAppEnvironment;
    private readonly personalNamePattern: string;
    private readonly slugPrefix: string;
    private readonly slugMaxLength: number;
    private readonly slugMaxAttempts: number;
    private readonly seedTransactionTimeoutInMs: number;
    private readonly users: IMigrationUserData[] = [];

    constructor(
        protected override readonly cacheService: CacheService,
        private readonly databaseService: DatabaseService,
        private readonly databaseUtil: DatabaseUtil,
        private readonly configService: ConfigService,
        private readonly helperStringService: HelperStringService
    ) {
        super(cacheService);

        this.env = this.configService.get<EnumAppEnvironment>('app.env')!;
        this.users = MigrationUserData[this.env];

        this.personalNamePattern = this.configService.get<string>(
            'workspace.personalNamePattern'
        )!;
        this.slugPrefix = this.configService.get<string>(
            'workspace.slugPrefix'
        )!;
        this.slugMaxLength = this.configService.get<number>(
            'workspace.slugMaxLength'
        )!;
        this.slugMaxAttempts = this.configService.get<number>(
            'workspace.slugMaxAttempts'
        )!;
        this.seedTransactionTimeoutInMs = this.configService.get<number>(
            'database.seedTransactionTimeoutInMs'
        )!;
    }

    private drawSlugCandidates(): string[] {
        return Array.from({ length: this.slugMaxAttempts }, () =>
            this.helperStringService.generateSlug(
                this.slugPrefix,
                this.slugMaxLength
            )
        );
    }

    private buildPersonalName(username: string): string {
        return this.personalNamePattern.replace('{username}', () => username);
    }

    private async createDefaultWorkspace(user: {
        id: string;
        username: string;
    }): Promise<void> {
        const slugCandidates = this.drawSlugCandidates();

        const name = this.buildPersonalName(user.username);

        let collision: unknown = null;

        for (const slug of slugCandidates) {
            try {
                await this.databaseService.withTransaction(
                    async tx => {
                        const workspace = await tx.workspace.create({
                            data: {
                                name,
                                slug,
                                deletedAt: null,
                                createdBy: MigrationUserSuperAdminId,
                                updatedBy: MigrationUserSuperAdminId,
                            },
                        });
                        await tx.workspaceMember.create({
                            data: {
                                workspaceId: workspace.id,
                                userId: user.id,
                                role: EnumWorkspaceMemberRole.owner,
                                createdBy: MigrationUserSuperAdminId,
                                updatedBy: MigrationUserSuperAdminId,
                            },
                        });
                        await tx.workspaceAiSetting.create({
                            data: {
                                workspaceId: workspace.id,
                                aiEnabled: false,
                                aiProvider: null,
                                aiModel: null,
                                aiApiKeyEncrypted: null,
                                createdBy: MigrationUserSuperAdminId,
                                updatedBy: MigrationUserSuperAdminId,
                            },
                        });
                    },
                    { timeout: this.seedTransactionTimeoutInMs }
                );

                return;
            } catch (error: unknown) {
                const isSlugCollision = this.databaseUtil.isUniqueCollision(
                    error,
                    'slug'
                );
                if (!isSlugCollision) {
                    if (error instanceof AppBaseException) {
                        throw error;
                    }

                    throw new AppUnknownException(
                        error,
                        'Creating the default workspace failed'
                    );
                }

                collision = error;
            }
        }

        throw new AppUnknownException(
            collision,
            'Generating a unique default workspace slug failed'
        );
    }

    async seed(): Promise<void> {
        this.logger.log('Seeding Workspaces...');

        const emails = this.users.map(user => user.email.toLowerCase());
        const seededUsers = await this.databaseService.client.user.findMany({
            where: {
                email: {
                    in: emails,
                },
            },
            select: {
                id: true,
                username: true,
            },
        });

        if (seededUsers.length !== emails.length) {
            this.logger.warn('Seeded users not found, cannot seed workspaces.');
            return;
        }

        this.logger.log(
            { count: seededUsers.length },
            'Found users to seed a default workspace for'
        );

        try {
            await Promise.all(
                seededUsers.map(async user => {
                    const ownedCount =
                        await this.databaseService.client.workspaceMember.count(
                            {
                                where: {
                                    userId: user.id,
                                    role: EnumWorkspaceMemberRole.owner,
                                    workspace: {
                                        deletedAt: null,
                                    },
                                },
                            }
                        );
                    if (ownedCount > 0) {
                        return;
                    }

                    await this.createDefaultWorkspace(user);
                })
            );
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(error, 'Seeding workspaces failed');
        }

        this.logger.log('Workspaces seeded successfully.');

        return;
    }

    async remove(): Promise<void> {
        this.logger.log('Removing back Workspaces...');

        try {
            const emails = this.users.map(user => user.email.toLowerCase());
            const seededUsers = await this.databaseService.client.user.findMany(
                {
                    where: {
                        email: {
                            in: emails,
                        },
                    },
                    select: {
                        id: true,
                        username: true,
                    },
                }
            );

            if (seededUsers.length === 0) {
                this.logger.log('No seeded users found, nothing to remove.');
                return;
            }

            const seededWorkspaces =
                await this.databaseService.client.workspace.findMany({
                    where: {
                        OR: seededUsers.map<Prisma.WorkspaceWhereInput>(
                            user => {
                                const name = this.buildPersonalName(
                                    user.username
                                );

                                return {
                                    name,
                                    members: {
                                        some: {
                                            userId: user.id,
                                            role: EnumWorkspaceMemberRole.owner,
                                        },
                                    },
                                };
                            }
                        ),
                    },
                    select: {
                        id: true,
                    },
                });
            const workspaceIds = seededWorkspaces.map(
                workspace => workspace.id
            );

            if (workspaceIds.length === 0) {
                this.logger.log(
                    'No seeded workspaces found, nothing to remove.'
                );
                return;
            }

            await this.databaseService.withTransaction(
                async tx => {
                    const seededProjects = await tx.project.findMany({
                        where: {
                            workspaceId: {
                                in: workspaceIds,
                            },
                        },
                        select: {
                            id: true,
                        },
                    });
                    const projectIds = seededProjects.map(
                        project => project.id
                    );

                    await tx.projectMember.deleteMany({
                        where: {
                            projectId: {
                                in: projectIds,
                            },
                        },
                    });
                    await tx.workspaceInvite.deleteMany({
                        where: {
                            workspaceId: {
                                in: workspaceIds,
                            },
                        },
                    });
                    await tx.workspaceJoinRequest.deleteMany({
                        where: {
                            workspaceId: {
                                in: workspaceIds,
                            },
                        },
                    });
                    await tx.project.deleteMany({
                        where: {
                            workspaceId: {
                                in: workspaceIds,
                            },
                        },
                    });
                    await tx.activityLog.deleteMany({
                        where: {
                            workspaceId: {
                                in: workspaceIds,
                            },
                        },
                    });
                    await tx.workspaceMember.deleteMany({
                        where: {
                            workspaceId: {
                                in: workspaceIds,
                            },
                        },
                    });
                    await tx.workspaceAiSetting.deleteMany({
                        where: {
                            workspaceId: {
                                in: workspaceIds,
                            },
                        },
                    });
                    await tx.workspace.deleteMany({
                        where: {
                            id: {
                                in: workspaceIds,
                            },
                        },
                    });
                },
                { timeout: this.seedTransactionTimeoutInMs }
            );
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(error, 'Removing workspaces failed');
        }

        this.logger.log('Workspaces removed completed.');

        return;
    }
}
