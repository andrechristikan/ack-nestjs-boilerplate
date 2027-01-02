import { FeatureFlagDisabledException } from '@modules/feature-flag/exceptions/feature-flag.disabled.exception';
import { buildDeferred } from '@test/unit/helpers/test.unit.deferred.helper';
import { buildMfaFactorState } from '@test/unit/helpers/test.unit.mfa.helper';
import { MfaService } from '@modules/mfa/services/mfa.service';
import { ConfigService } from '@nestjs/config';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import {
    EnumActivityLogAction,
    EnumQueueName,
} from '@generated/prisma-client/client';
import { EnumActivityLogProcess } from '@modules/activity-log/enums/activity-log.enum';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import type { IActivityLogCreateManyEffect } from '@modules/activity-log/interfaces/activity-log.interface';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import { MfaTotpAlreadyEnabledException } from '@modules/mfa/exceptions/mfa.totp-already-enabled.exception';
import type { IMfaTotpSetup } from '@modules/mfa/interfaces/mfa.interface';
import { MfaTotpService } from '@modules/mfa/services/mfa.totp.service';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { UserPasswordNotSetException } from '@modules/user/exceptions/user.password-not-set.exception';
import { UserPasswordService } from '@modules/user/services/user.password.service';
import { MfaSetupTotpUseCase } from '@modules/mfa/use-cases/mfa.setup-totp.use-case';
import {
    buildRequestContext,
    buildApiKeyContext,
    buildAuthJwtAccessContext,
    buildUser,
    buildUserContext,
} from '@test/unit/helpers/test.unit.request.helper';

describe('MfaSetupTotpUseCase', () => {
    const mfaService: MockProxy<MfaService> = mock<MfaService>();
    const mfaTotpService: MockProxy<MfaTotpService> = mock<MfaTotpService>();
    const databaseService: MockProxy<DatabaseService> = mock<DatabaseService>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const userPasswordService: MockProxy<UserPasswordService> =
        mock<UserPasswordService>();
    const activityLogQueue: MockProxy<ActivityLogQueue> =
        mock<ActivityLogQueue>();

    let useCase: MfaSetupTotpUseCase;

    const user = buildUser('user-marten', 'marten@example.com');
    const tx: MockProxy<IDatabaseTransactionClient> =
        mock<IDatabaseTransactionClient>();
    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const authContext = buildAuthJwtAccessContext(user.id);
    const factorState = buildMfaFactorState('user-marten');
    const userContext = buildUserContext(user);
    const entryEffect: IActivityLogCreateManyEffect = {
        queue: EnumQueueName.activityLog,
        name: EnumActivityLogProcess.createMany,
        data: { rows: [] },
        priority: EnumQueuePriority.low,
        idempotencyKey: null,
    };
    const setup: IMfaTotpSetup = {
        secret: 'secret',
        otpauthUrl: 'otpauth://totp/secret',
    };

    beforeEach(async () => {
        databaseService.withTransaction.mockImplementation(
            async fn => fn(tx) as never
        );
        mfaService.getFactorState.mockResolvedValue(factorState);
        mfaTotpService.setupInTx.mockResolvedValue(setup);
        activityLogQueue.recordEffect.mockReturnValue(entryEffect);

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                MfaSetupTotpUseCase,
                { provide: MfaService, useValue: mfaService },
                { provide: MfaTotpService, useValue: mfaTotpService },
                { provide: UserPasswordService, useValue: userPasswordService },
                { provide: ActivityLogQueue, useValue: activityLogQueue },
                { provide: DatabaseService, useValue: databaseService },
                { provide: OutboxService, useValue: outboxService },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
            ],
        }).compile();
        useCase = module.get(MfaSetupTotpUseCase);
    });

    describe('execute', () => {
        it('rejects a user with no password before any read', async () => {
            userPasswordService.assertPasswordSet.mockImplementation(() => {
                throw new UserPasswordNotSetException();
            });

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext
                )
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.passwordNotSet,
            });

            expect(userPasswordService.assertPasswordSet).toHaveBeenCalledWith(
                user
            );
            expect(mfaService.getFactorState).not.toHaveBeenCalled();
            expect(mfaService.assertEnrollmentAllowed).not.toHaveBeenCalled();
        });

        it('rejects with the enrollment gate exception and calls no other collaborator', async () => {
            const failure = new FeatureFlagDisabledException();
            mfaService.assertEnrollmentAllowed.mockRejectedValue(failure);

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext
                )
            ).rejects.toBe(failure);

            expect(mfaService.assertEnrollmentAllowed).toHaveBeenCalledWith(
                EnumMfaMethod.totp
            );
            expect(mfaTotpService.setupInTx).not.toHaveBeenCalled();
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });

        it('stores the pending secret and adds the setup entry on one transaction, and returns the setup', async () => {
            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext
                )
            ).resolves.toEqual({ data: setup });

            expect(mfaService.getFactorState).toHaveBeenCalledTimes(1);
            expect(mfaService.getFactorState).toHaveBeenCalledWith(
                'user-marten'
            );
            expect(mfaTotpService.setupInTx).toHaveBeenCalledWith(
                tx,
                'user-marten',
                'marten@example.com'
            );
            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                {
                    action: EnumActivityLogAction.userMfaTotpSetUp,
                    userId: 'user-marten',
                    createdBy: 'user-marten',
                }
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entryEffect);
            expect(databaseService.withTransaction).toHaveBeenCalledTimes(1);
        });

        it('reads the state with the enrollment gate, then asserts the setup on the state row before the transaction', async () => {
            const gate = buildDeferred<void>();
            mfaService.assertEnrollmentAllowed.mockReturnValue(gate.promise);
            mfaService.getFactorState.mockImplementation(async () => {
                gate.resolve();

                return factorState;
            });

            await useCase.execute(
                requestContext,
                apiKeyContext,
                authContext,
                userContext
            );

            expect(mfaTotpService.assertSetupAllowed).toHaveBeenCalledWith(
                factorState.totp
            );
            expect(mfaService.getFactorState).toHaveBeenCalledBefore(
                mfaTotpService.assertSetupAllowed
            );
            expect(mfaTotpService.assertSetupAllowed).toHaveBeenCalledBefore(
                databaseService.withTransaction
            );
        });

        it('passes on the refusal of a confirmed TOTP, opening no transaction', async () => {
            const failure = new MfaTotpAlreadyEnabledException();
            mfaTotpService.assertSetupAllowed.mockImplementation(() => {
                throw failure;
            });

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext
                )
            ).rejects.toBe(failure);

            expect(databaseService.withTransaction).not.toHaveBeenCalled();
            expect(mfaTotpService.setupInTx).not.toHaveBeenCalled();
        });

        it('rethrows the typed exception of the setup statement untouched', async () => {
            const failure = new MfaTotpAlreadyEnabledException();
            mfaTotpService.setupInTx.mockRejectedValue(failure);

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext
                )
            ).rejects.toBe(failure);
        });

        it('rethrows any other failure of the transaction untouched', async () => {
            const cause = new Error('boom');
            databaseService.withTransaction.mockRejectedValue(cause);

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    userContext
                )
            ).rejects.toBe(cause);
        });
    });
});
