import { buildActivityLogCreateManyEffect } from '@test/unit/helpers/test.unit.activity-log-effect.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import {
    EnumActivityLogAction,
    EnumAwsS3Accessibility,
} from '@generated/prisma-client/client';
import type { UserPhoto } from '@generated/prisma-client/client';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { UserProfileService } from '@modules/user/services/user.profile.service';
import { UserDeletePhotoProfileUseCase } from '@modules/user/use-cases/user.delete-photo-profile.use-case';
import {
    buildUser,
    buildRequestContext,
    buildApiKeyContext,
    buildUserContext,
    buildAuthJwtAccessContext,
} from '@test/unit/helpers/test.unit.request.helper';

describe('UserDeletePhotoProfileUseCase', () => {
    const userProfileService: MockProxy<UserProfileService> =
        mock<UserProfileService>();
    const activityLogQueue: MockProxy<ActivityLogQueue> =
        mock<ActivityLogQueue>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const databaseService: MockProxy<DatabaseService> = mock<DatabaseService>();
    const tx = {} as IDatabaseTransactionClient;
    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const entry = buildActivityLogCreateManyEffect('activityLog');
    const photo: UserPhoto = {
        bucket: 'bucket',
        key: 'photo-profile/user-sable/current.png',
        cdnUrl: null,
        completedUrl: 'https://cdn.example.com/current.png',
        mime: 'image/png',
        extension: 'png',
        access: EnumAwsS3Accessibility.public,
        size: 1024,
    };
    const userWithPhotoContext = buildUserContext({
        ...buildUser('user-sable', 'user-sable@example.com'),
        photo,
    });
    const userWithoutPhotoContext = buildUserContext({
        ...buildUser('user-sable', 'user-sable@example.com'),
        photo: null,
    });
    const authContext = buildAuthJwtAccessContext(userWithPhotoContext.user.id);

    let useCase: UserDeletePhotoProfileUseCase;

    beforeEach(async () => {
        activityLogQueue.recordEffect.mockReturnValue(entry);
        databaseService.withTransaction.mockImplementation(
            async fn => fn(tx) as never
        );

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserDeletePhotoProfileUseCase,
                { provide: UserProfileService, useValue: userProfileService },
                { provide: ActivityLogQueue, useValue: activityLogQueue },
                { provide: OutboxService, useValue: outboxService },
                { provide: DatabaseService, useValue: databaseService },
            ],
        }).compile();
        useCase = module.get(UserDeletePhotoProfileUseCase);
    });

    describe('execute', () => {
        it('resolves an empty response and writes nothing when the user has no photo', async () => {
            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userWithoutPhotoContext
                )
            ).resolves.toEqual({});

            expect(databaseService.withTransaction).not.toHaveBeenCalled();
            expect(
                userProfileService.clearPhotoProfileInTx
            ).not.toHaveBeenCalled();
            expect(
                userProfileService.deleteOwnedPhotoObjectInTx
            ).not.toHaveBeenCalled();
            expect(activityLogQueue.recordEffect).not.toHaveBeenCalled();
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

        it('resolves an empty response and opens one transaction when the user has a photo', async () => {
            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userWithPhotoContext
                )
            ).resolves.toEqual({});

            expect(databaseService.withTransaction).toHaveBeenCalledTimes(1);
        });

        it('clears the photo and adds the delete row of the current photo on one transaction', async () => {
            await useCase.execute(
                requestContext,
                apiKeyContext,
                authContext,
                userWithPhotoContext
            );

            expect(
                userProfileService.clearPhotoProfileInTx
            ).toHaveBeenCalledWith(tx, authContext.userId);
            expect(
                userProfileService.deleteOwnedPhotoObjectInTx
            ).toHaveBeenCalledWith(tx, authContext.userId, photo);
        });

        it('adds the userPhotoProfileDeleted entry on the transaction after the clear', async () => {
            await useCase.execute(
                requestContext,
                apiKeyContext,
                authContext,
                userWithPhotoContext
            );

            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                null,
                { action: EnumActivityLogAction.userPhotoProfileDeleted }
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entry);
            expect(
                userProfileService.clearPhotoProfileInTx
            ).toHaveBeenCalledBefore(outboxService.addInTx);
        });

        it('rejects with the clear error and adds no entry when the clear fails', async () => {
            const cause = new Error('clear exploded');
            userProfileService.clearPhotoProfileInTx.mockRejectedValue(cause);

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userWithPhotoContext
                )
            ).rejects.toBe(cause);

            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

        it('rejects with the delete error and adds no entry when the delete row fails', async () => {
            const cause = new Error('delete exploded');
            userProfileService.deleteOwnedPhotoObjectInTx.mockRejectedValue(
                cause
            );

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userWithPhotoContext
                )
            ).rejects.toBe(cause);

            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });
    });
});
