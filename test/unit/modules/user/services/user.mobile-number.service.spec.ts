import { buildActivityLogCreateManyEffect } from '@test/unit/helpers/test.unit.activity-log-effect.helper';
import { setImmediate } from 'node:timers/promises';
import { buildDeferred } from '@test/unit/helpers/test.unit.deferred.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import type { Country } from '@generated/prisma-client/client';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import {
    buildUser,
    buildRequestContext,
    buildApiKeyContext,
    buildUserContext,
    buildAuthJwtAccessContext,
} from '@test/unit/helpers/test.unit.request.helper';
import { EnumActivityLogAction } from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { DatabaseService } from '@common/database/services/database.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { UserService } from '@modules/user/services/user.service';
import { UserVerificationService } from '@modules/user/services/user.verification.service';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { UserMobileNumberService } from '@modules/user/services/user.mobile-number.service';
import { FeatureFlagService } from '@modules/feature-flag/services/feature-flag.service';
import {
    EnumFeatureFlagKey,
    EnumFeatureFlagMetadataKey,
} from '@modules/feature-flag/enums/feature-flag.enum';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { UserMobileNumberExistException } from '@modules/user/exceptions/user.mobile-number-exist.exception';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import type { IUserMobileNumber } from '@modules/user/interfaces/user.interface';
import { UserMobileNumberRepository } from '@modules/user/repositories/user.mobile-number.repository';
import { ConfigService } from '@nestjs/config';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { TestUnitKitConfigValues } from '@test/unit/helpers/test.unit.kit.helper';

describe('UserMobileNumberService', () => {
    const userMobileNumberRepository: MockProxy<UserMobileNumberRepository> =
        mock<UserMobileNumberRepository>();
    const userService: MockProxy<UserService> = mock<UserService>();
    const userVerificationService: MockProxy<UserVerificationService> =
        mock<UserVerificationService>();
    const databaseService: MockProxy<DatabaseService> = mock<DatabaseService>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const activityLogQueue: MockProxy<ActivityLogQueue> =
        mock<ActivityLogQueue>();
    const featureFlagService: MockProxy<FeatureFlagService> =
        mock<FeatureFlagService>();
    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const userContext = buildUserContext(
        buildUser('user-marlin', 'user-marlin@example.com')
    );
    const authContext = buildAuthJwtAccessContext(userContext.user.id);
    const entry = buildActivityLogCreateManyEffect('activityLog');

    let service: UserMobileNumberService;

    const tx = {} as IDatabaseTransactionClient;
    const country: Country = {
        id: 'country-marlin',
        name: 'Marlin Coast',
        alpha2Code: 'ML',
        alpha3Code: 'MLD',
        phoneCode: ['+1'],
        continent: 'Atlantis',
        timezone: 'UTC',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
    };
    const mobileNumber: IUserMobileNumber = {
        id: 'mobile-marlin',
        userId: 'user-marlin',
        countryId: country.id,
        phoneCode: '+1',
        number: '5551234',
        isVerified: false,
        verifiedAt: null,
        isPrimary: false,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
        country,
    };

    const summary = {
        id: mobileNumber.id,
        number: mobileNumber.number,
        phoneCode: mobileNumber.phoneCode,
        isVerified: false,
        isPrimary: false,
    };

    beforeEach(async () => {
        databaseService.withTransaction.mockImplementation(
            async fn => fn(tx) as never
        );
        activityLogQueue.recordEffect.mockReturnValue(entry);

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserMobileNumberService,
                {
                    provide: UserMobileNumberRepository,
                    useValue: userMobileNumberRepository,
                },
                { provide: UserService, useValue: userService },
                {
                    provide: UserVerificationService,
                    useValue: userVerificationService,
                },
                HelperDateService,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
                { provide: DatabaseService, useValue: databaseService },
                { provide: OutboxService, useValue: outboxService },
                { provide: ActivityLogQueue, useValue: activityLogQueue },
                { provide: FeatureFlagService, useValue: featureFlagService },
            ],
        }).compile();
        service = module.get(UserMobileNumberService);
    });

    describe('getListByUser', () => {
        it('returns the mobile numbers of the user', async () => {
            userMobileNumberRepository.findManyByUser.mockResolvedValue([
                mobileNumber,
            ]);

            await expect(service.getListByUser('user-marlin')).resolves.toEqual(
                [mobileNumber]
            );
            expect(
                userMobileNumberRepository.findManyByUser
            ).toHaveBeenCalledWith('user-marlin');
        });
    });

    describe('assertCapAvailable', () => {
        it('throws UserMobileNumberCapReachedException when the live count equals the cap', async () => {
            featureFlagService.getMetadataNumber.mockResolvedValue(3);
            userMobileNumberRepository.countLiveByUser.mockResolvedValue(3);

            await expect(
                service.assertCapAvailable('user-marlin')
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.mobileNumberCapReached,
            });

            expect(featureFlagService.getMetadataNumber).toHaveBeenCalledWith(
                EnumFeatureFlagKey.mobileNumber,
                EnumFeatureFlagMetadataKey.mobileNumberMaxPerUser
            );
            expect(
                userMobileNumberRepository.countLiveByUser
            ).toHaveBeenCalledWith('user-marlin');
        });

        it('throws when the count is above a lowered cap', async () => {
            featureFlagService.getMetadataNumber.mockResolvedValue(1);
            userMobileNumberRepository.countLiveByUser.mockResolvedValue(3);

            await expect(
                service.assertCapAvailable('user-marlin')
            ).rejects.toMatchObject({
                statusCode: EnumUserStatusCodeError.mobileNumberCapReached,
            });
        });

        it('lets the add through when the count is below the cap', async () => {
            featureFlagService.getMetadataNumber.mockResolvedValue(3);
            userMobileNumberRepository.countLiveByUser.mockResolvedValue(2);

            await expect(
                service.assertCapAvailable('user-marlin')
            ).resolves.toBeUndefined();
        });

        it('passes on the failure of the flag read', async () => {
            const failure = new Error('flag unavailable');
            featureFlagService.getMetadataNumber.mockRejectedValue(failure);
            userMobileNumberRepository.countLiveByUser.mockResolvedValue(0);

            await expect(
                service.assertCapAvailable('user-marlin')
            ).rejects.toBe(failure);
        });
    });

    describe('existsMobileNumber', () => {
        const input = {
            number: '5551234',
            countryId: country.id,
            phoneCode: '+1',
        };

        it('checks the number against all rows of the user when no row is excluded', async () => {
            userMobileNumberRepository.existsMobileNumber.mockResolvedValue(
                true
            );

            await expect(
                service.existsMobileNumber('user-marlin', input, null)
            ).resolves.toBe(true);
            expect(
                userMobileNumberRepository.existsMobileNumber
            ).toHaveBeenCalledWith('user-marlin', input, null);
        });

        it('excludes the row being updated', async () => {
            userMobileNumberRepository.existsMobileNumber.mockResolvedValue(
                false
            );

            await expect(
                service.existsMobileNumber('user-marlin', input, 'mobile-1')
            ).resolves.toBe(false);
            expect(
                userMobileNumberRepository.existsMobileNumber
            ).toHaveBeenCalledWith('user-marlin', input, 'mobile-1');
        });
    });

    describe('assertMobileNumberAllowed', () => {
        it('passes when the phone code belongs to the country and the number is no duplicate', () => {
            expect(() =>
                service.assertMobileNumberAllowed(
                    country.phoneCode,
                    '+1',
                    false
                )
            ).not.toThrow();
        });

        it('throws UserMobileNumberInvalidException when the phone code does not match the country', () => {
            expect(() =>
                service.assertMobileNumberAllowed(
                    country.phoneCode,
                    '+99',
                    false
                )
            ).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.mobileNumberInvalid,
                })
            );
        });

        it('throws UserMobileNumberExistException when the number is a duplicate', () => {
            expect(() =>
                service.assertMobileNumberAllowed(country.phoneCode, '+1', true)
            ).toThrow(UserMobileNumberExistException);
        });

        it('throws UserMobileNumberInvalidException before the duplicate when both hold', () => {
            expect(() =>
                service.assertMobileNumberAllowed(
                    country.phoneCode,
                    '+99',
                    true
                )
            ).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.mobileNumberInvalid,
                })
            );
        });
    });

    describe('addMobileNumberInTx', () => {
        const input = {
            number: '5551234',
            countryId: country.id,
            phoneCode: '+1',
        };

        it('adds the mobile number, touches the user, and adds the entry on the given tx', async () => {
            userMobileNumberRepository.addInTx.mockResolvedValue(mobileNumber);

            const result = await service.addMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                input,
                true
            );

            expect(result).toBe(mobileNumber);
            expect(userMobileNumberRepository.addInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                input
            );
            expect(userService.touchUpdatedByInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                true
            );
            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                null,
                { action: EnumActivityLogAction.userMobileNumberAdded }
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entry);
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });

        it('sends the code and touches the user together', async () => {
            const send = buildDeferred<void>();
            const touch = buildDeferred<void>();
            userMobileNumberRepository.addInTx.mockResolvedValue(mobileNumber);
            userVerificationService.sendMobileInTx.mockReturnValue(
                send.promise
            );
            userService.touchUpdatedByInTx.mockReturnValue(touch.promise);

            const running = service.addMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                input,
                false
            );
            await setImmediate();

            expect(userVerificationService.sendMobileInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                mobileNumber.id,
                `+${mobileNumber.phoneCode}${mobileNumber.number}`
            );
            expect(userService.touchUpdatedByInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                false
            );

            send.resolve();
            touch.resolve();
            const result = await running;

            expect(result).toBe(mobileNumber);
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entry);
        });
    });

    describe('getOneMobileNumber', () => {
        it('returns the mobile number of the user', async () => {
            userMobileNumberRepository.findOneMobileNumber.mockResolvedValue(
                mobileNumber
            );

            await expect(
                service.getOneMobileNumber('user-marlin', mobileNumber.id)
            ).resolves.toBe(mobileNumber);
            expect(
                userMobileNumberRepository.findOneMobileNumber
            ).toHaveBeenCalledWith('user-marlin', mobileNumber.id);
        });

        it('throws UserMobileNumberNotFoundException when the mobile number does not exist', async () => {
            userMobileNumberRepository.findOneMobileNumber.mockResolvedValue(
                null
            );

            await expect(
                service.getOneMobileNumber('user-marlin', 'missing')
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.mobileNumberNotFound,
            });
        });
    });

    describe('assertMobileNumberUpdatable', () => {
        it('throws UserMobileNumberVerifiedUpdateForbiddenException for a verified number that is not the primary', () => {
            expect(() =>
                service.assertMobileNumberUpdatable({
                    ...summary,
                    isVerified: true,
                    isPrimary: false,
                })
            ).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: 51036,
                })
            );
        });

        it('throws UserMobileNumberVerifiedUpdateForbiddenException for the verified primary', () => {
            expect(() =>
                service.assertMobileNumberUpdatable({
                    ...summary,
                    isVerified: true,
                    isPrimary: true,
                })
            ).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: 51036,
                })
            );
        });

        it('returns for an unverified number', () => {
            expect(
                service.assertMobileNumberUpdatable({
                    ...summary,
                    isVerified: false,
                    isPrimary: false,
                })
            ).toBeUndefined();
        });
    });

    describe('isDestinationChanged', () => {
        const input = {
            number: summary.number,
            countryId: country.id,
            phoneCode: summary.phoneCode,
        };

        it('returns true when the number differs', () => {
            expect(
                service.isDestinationChanged(summary, {
                    ...input,
                    number: '5559999',
                })
            ).toBe(true);
        });

        it('returns true when the phone code differs', () => {
            expect(
                service.isDestinationChanged(summary, {
                    ...input,
                    phoneCode: '+99',
                })
            ).toBe(true);
        });

        it('returns false when the number and the phone code match', () => {
            expect(service.isDestinationChanged(summary, input)).toBe(false);
        });
    });

    describe('updateMobileNumberInTx', () => {
        const input = {
            number: mobileNumber.number,
            countryId: country.id,
            phoneCode: mobileNumber.phoneCode,
        };

        it('updates the mobile number without sending a code when number and phone code are unchanged', async () => {
            userMobileNumberRepository.updateInTx.mockResolvedValue(
                mobileNumber
            );

            const result = await service.updateMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                summary,
                input,
                true
            );

            expect(result).toBe(mobileNumber);
            expect(userMobileNumberRepository.updateInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                mobileNumber.id,
                input
            );
            expect(userService.touchUpdatedByInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                true
            );
            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                null,
                { action: EnumActivityLogAction.userMobileNumberUpdated }
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entry);
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
            expect(
                userVerificationService.expireActiveByMobileNumberInTx
            ).not.toHaveBeenCalled();
            expect(
                userVerificationService.sendMobileInTx
            ).not.toHaveBeenCalled();
        });

        it('sends the code on the same tx, without a separate expire, when the digits change', async () => {
            userMobileNumberRepository.updateInTx.mockResolvedValue(
                mobileNumber
            );

            await service.updateMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                summary,
                { ...input, number: '5559999' },
                false
            );

            expect(userMobileNumberRepository.updateInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                mobileNumber.id,
                { ...input, number: '5559999' }
            );
            expect(
                userVerificationService.expireActiveByMobileNumberInTx
            ).toHaveBeenCalledTimes(0);
            expect(
                userVerificationService.sendMobileInTx
            ).toHaveBeenCalledTimes(1);
            expect(userVerificationService.sendMobileInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                mobileNumber.id,
                `+${mobileNumber.phoneCode}${mobileNumber.number}`
            );
        });

        it('updates the number before the touch and the code send', async () => {
            const update = buildDeferred<IUserMobileNumber>();
            const touch = buildDeferred<void>();
            const send = buildDeferred<void>();
            userMobileNumberRepository.updateInTx.mockReturnValue(
                update.promise
            );
            userService.touchUpdatedByInTx.mockReturnValue(touch.promise);
            userVerificationService.sendMobileInTx.mockReturnValue(
                send.promise
            );

            const running = service.updateMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                summary,
                { ...input, number: '5559999' },
                false
            );
            await setImmediate();

            expect(userMobileNumberRepository.updateInTx).toHaveBeenCalledTimes(
                1
            );
            expect(userService.touchUpdatedByInTx).not.toHaveBeenCalled();
            expect(
                userVerificationService.sendMobileInTx
            ).not.toHaveBeenCalled();

            update.resolve(mobileNumber);
            await setImmediate();

            expect(userService.touchUpdatedByInTx).toHaveBeenCalledTimes(1);
            expect(
                userVerificationService.sendMobileInTx
            ).toHaveBeenCalledTimes(1);

            touch.resolve();
            send.resolve();
            await running;

            expect(userService.touchUpdatedByInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                false
            );
            expect(userVerificationService.sendMobileInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                mobileNumber.id,
                '+15551234'
            );
            expect(outboxService.addInTx).toHaveBeenCalledTimes(1);
        });

        it('sends the code on the same tx, without a separate expire, when the phone code changes', async () => {
            userMobileNumberRepository.updateInTx.mockResolvedValue(
                mobileNumber
            );

            await service.updateMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                summary,
                { ...input, phoneCode: '+99' },
                false
            );

            expect(
                userVerificationService.expireActiveByMobileNumberInTx
            ).toHaveBeenCalledTimes(0);
            expect(
                userVerificationService.sendMobileInTx
            ).toHaveBeenCalledTimes(1);
            expect(userVerificationService.sendMobileInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                mobileNumber.id,
                `+${mobileNumber.phoneCode}${mobileNumber.number}`
            );
        });

        it('passes the exception the guarded update rejected through untouched, touching nothing and sending nothing', async () => {
            const rejected = new AppUnknownException(new Error('P2025'));
            userMobileNumberRepository.updateInTx.mockRejectedValue(rejected);

            await expect(
                service.updateMobileNumberInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    authContext,
                    summary,
                    input,
                    false
                )
            ).rejects.toBe(rejected);
            expect(userService.touchUpdatedByInTx).not.toHaveBeenCalled();
            expect(outboxService.addInTx).not.toHaveBeenCalled();
            expect(
                userVerificationService.expireActiveByMobileNumberInTx
            ).not.toHaveBeenCalled();
            expect(
                userVerificationService.sendMobileInTx
            ).not.toHaveBeenCalled();
        });
    });

    describe('deleteMobileNumberInTx', () => {
        const deletedAt = new Date('2026-03-01T00:00:00.000Z');

        beforeAll(() => {
            vi.useFakeTimers();
        });

        afterAll(() => {
            vi.useRealTimers();
        });

        beforeEach(() => {
            vi.setSystemTime(deletedAt);
        });

        it('soft-deletes the mobile number at now, touches the user, expires its codes, and adds the entry on the given tx', async () => {
            userMobileNumberRepository.findOnePrimaryInTx.mockResolvedValue(
                null
            );
            userMobileNumberRepository.softDeleteInTx.mockResolvedValue();

            await expect(
                service.deleteMobileNumberInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    authContext,
                    mobileNumber.id,
                    true
                )
            ).resolves.toBeUndefined();

            expect(
                userMobileNumberRepository.softDeleteInTx
            ).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                mobileNumber.id,
                deletedAt
            );
            expect(
                userVerificationService.expireActiveByMobileNumberInTx
            ).toHaveBeenCalledWith(tx, mobileNumber.id);
            expect(userService.touchUpdatedByInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                true
            );
            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                null,
                { action: EnumActivityLogAction.userMobileNumberDeleted }
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entry);
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });

        it('touches the user and soft-deletes the primary, then sets primary on the other verified number with the smaller verifiedAt', async () => {
            const calls: string[] = [];
            userService.touchUpdatedByInTx.mockImplementation(async () => {
                calls.push('touch');
            });
            const primary = { ...summary, isVerified: true, isPrimary: true };
            userMobileNumberRepository.findOnePrimaryInTx.mockResolvedValue(
                primary
            );
            userMobileNumberRepository.softDeleteInTx.mockImplementation(
                async () => {
                    calls.push('softDelete');
                }
            );
            userMobileNumberRepository.findOneEarliestVerifiedExceptInTx.mockResolvedValue(
                { ...summary, id: 'mobile-early', isVerified: true }
            );
            userMobileNumberRepository.setPrimaryInTx.mockImplementation(
                async () => {
                    calls.push('setPrimary');

                    return true;
                }
            );

            await service.deleteMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                mobileNumber.id,
                false
            );

            expect(
                userMobileNumberRepository.findOneEarliestVerifiedExceptInTx
            ).toHaveBeenCalledWith(tx, 'user-marlin', mobileNumber.id);
            expect(
                userMobileNumberRepository.setPrimaryInTx
            ).toHaveBeenCalledWith(tx, 'user-marlin', 'mobile-early');
            expect(calls).toEqual(['touch', 'softDelete', 'setPrimary']);
            expect(outboxService.addInTx).toHaveBeenCalledTimes(1);
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entry);
        });

        it('leaves the user with no primary when no verified number is left', async () => {
            userMobileNumberRepository.findOnePrimaryInTx.mockResolvedValue({
                ...summary,
                isPrimary: true,
            });
            userMobileNumberRepository.softDeleteInTx.mockResolvedValue();
            userMobileNumberRepository.findOneEarliestVerifiedExceptInTx.mockResolvedValue(
                null
            );

            await service.deleteMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                mobileNumber.id,
                false
            );

            expect(
                userMobileNumberRepository.setPrimaryInTx
            ).not.toHaveBeenCalled();
        });

        it('hands nothing on when the deleted number is a verified number that is not the primary', async () => {
            userMobileNumberRepository.findOnePrimaryInTx.mockResolvedValue({
                ...summary,
                id: 'mobile-other',
                isVerified: true,
                isPrimary: true,
            });
            userMobileNumberRepository.softDeleteInTx.mockResolvedValue();

            await service.deleteMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                mobileNumber.id,
                false
            );

            expect(
                userMobileNumberRepository.softDeleteInTx
            ).toHaveBeenCalledTimes(1);
            expect(
                userMobileNumberRepository.findOneEarliestVerifiedExceptInTx
            ).not.toHaveBeenCalled();
            expect(
                userMobileNumberRepository.setPrimaryInTx
            ).not.toHaveBeenCalled();
        });

        it('hands nothing on when the deleted number is an unverified number and the user has no primary', async () => {
            userMobileNumberRepository.findOnePrimaryInTx.mockResolvedValue(
                null
            );
            userMobileNumberRepository.softDeleteInTx.mockResolvedValue();

            await service.deleteMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                mobileNumber.id,
                false
            );

            expect(
                userMobileNumberRepository.softDeleteInTx
            ).toHaveBeenCalledTimes(1);
            expect(
                userMobileNumberRepository.findOneEarliestVerifiedExceptInTx
            ).not.toHaveBeenCalled();
            expect(
                userMobileNumberRepository.setPrimaryInTx
            ).not.toHaveBeenCalled();
        });

        it('passes the exception the guarded soft delete rejected through untouched, expiring nothing and adding no entry', async () => {
            const rejected = new AppUnknownException(new Error('P2025'));
            userMobileNumberRepository.findOnePrimaryInTx.mockResolvedValue(
                null
            );
            userMobileNumberRepository.softDeleteInTx.mockRejectedValue(
                rejected
            );

            await expect(
                service.deleteMobileNumberInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    authContext,
                    mobileNumber.id,
                    false
                )
            ).rejects.toBe(rejected);
            expect(outboxService.addInTx).not.toHaveBeenCalled();
            expect(
                userVerificationService.expireActiveByMobileNumberInTx
            ).not.toHaveBeenCalled();
            expect(
                userMobileNumberRepository.setPrimaryInTx
            ).not.toHaveBeenCalled();
        });
    });

    describe('getOneUnverifiedMobileNumber', () => {
        it('returns the unverified mobile number of the user', async () => {
            userMobileNumberRepository.findOneMobileNumber.mockResolvedValue(
                mobileNumber
            );

            await expect(
                service.getOneUnverifiedMobileNumber(
                    'user-marlin',
                    mobileNumber.id
                )
            ).resolves.toBe(mobileNumber);
        });

        it('throws UserMobileNumberNotFoundException before any verified check', async () => {
            userMobileNumberRepository.findOneMobileNumber.mockResolvedValue(
                null
            );

            await expect(
                service.getOneUnverifiedMobileNumber('user-marlin', 'missing')
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.mobileNumberNotFound,
            });
        });

        it('throws UserMobileNumberAlreadyVerifiedException for a verified number', async () => {
            userMobileNumberRepository.findOneMobileNumber.mockResolvedValue({
                ...mobileNumber,
                isVerified: true,
            });

            await expect(
                service.getOneUnverifiedMobileNumber(
                    'user-marlin',
                    mobileNumber.id
                )
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.mobileNumberAlreadyVerified,
            });
        });
    });

    describe('getOneVerifiedMobileNumber', () => {
        it('returns the verified mobile number of the user', async () => {
            const verified = { ...mobileNumber, isVerified: true };
            userMobileNumberRepository.findOneMobileNumber.mockResolvedValue(
                verified
            );

            await expect(
                service.getOneVerifiedMobileNumber(
                    'user-marlin',
                    mobileNumber.id
                )
            ).resolves.toBe(verified);
        });

        it("throws UserMobileNumberNotFoundException when the number is not the user's", async () => {
            userMobileNumberRepository.findOneMobileNumber.mockResolvedValue(
                null
            );

            await expect(
                service.getOneVerifiedMobileNumber('user-marlin', 'missing')
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.mobileNumberNotFound,
            });
        });

        it('throws UserMobileNumberNotVerifiedException for an unverified number', async () => {
            userMobileNumberRepository.findOneMobileNumber.mockResolvedValue(
                mobileNumber
            );

            await expect(
                service.getOneVerifiedMobileNumber(
                    'user-marlin',
                    mobileNumber.id
                )
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.mobileNumberNotVerified,
            });
        });
    });

    describe('updatePrimaryInTx', () => {
        it('clears the current primary, then sets the chosen number primary', async () => {
            userMobileNumberRepository.clearPrimaryInTx.mockResolvedValue();
            userMobileNumberRepository.setPrimaryInTx.mockResolvedValue(true);

            await service.updatePrimaryInTx(tx, 'user-marlin', mobileNumber.id);

            expect(
                userMobileNumberRepository.clearPrimaryInTx
            ).toHaveBeenCalledWith(tx, 'user-marlin');
            expect(
                userMobileNumberRepository.setPrimaryInTx
            ).toHaveBeenCalledWith(tx, 'user-marlin', mobileNumber.id);
            expect(
                userMobileNumberRepository.clearPrimaryInTx
            ).toHaveBeenCalledBefore(userMobileNumberRepository.setPrimaryInTx);
        });

        it('throws UserMobileNumberNotFoundException when the guarded set matches no row', async () => {
            userMobileNumberRepository.clearPrimaryInTx.mockResolvedValue();
            userMobileNumberRepository.setPrimaryInTx.mockResolvedValue(false);

            await expect(
                service.updatePrimaryInTx(tx, 'user-marlin', mobileNumber.id)
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.mobileNumberNotFound,
            });
        });
    });

    describe('markVerifiedInTx', () => {
        const verifiedAt = new Date('2026-03-01T00:00:00.000Z');

        beforeAll(() => {
            vi.useFakeTimers();
        });

        afterAll(() => {
            vi.useRealTimers();
        });

        beforeEach(() => {
            vi.setSystemTime(verifiedAt);
        });

        it('marks the number verified at now on the given tx', async () => {
            userMobileNumberRepository.markVerifiedInTx.mockResolvedValue(true);

            await service.markVerifiedInTx(tx, 'user-marlin', mobileNumber.id);

            expect(
                userMobileNumberRepository.markVerifiedInTx
            ).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                mobileNumber.id,
                verifiedAt
            );
        });

        it('throws UserTokenInvalidException when the guard is lost', async () => {
            userMobileNumberRepository.markVerifiedInTx.mockResolvedValue(
                false
            );

            await expect(
                service.markVerifiedInTx(tx, 'user-marlin', mobileNumber.id)
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.tokenInvalid,
            });
        });
    });

    describe('setFirstPrimaryInTx', () => {
        it('sets the number primary on the given tx when the user has no primary', async () => {
            userMobileNumberRepository.findOnePrimaryInTx.mockResolvedValue(
                null
            );
            userMobileNumberRepository.setPrimaryInTx.mockResolvedValue(true);

            await service.setFirstPrimaryInTx(
                tx,
                'user-marlin',
                mobileNumber.id
            );

            expect(
                userMobileNumberRepository.findOnePrimaryInTx
            ).toHaveBeenCalledWith(tx, 'user-marlin');
            expect(
                userMobileNumberRepository.setPrimaryInTx
            ).toHaveBeenCalledWith(tx, 'user-marlin', mobileNumber.id);
        });

        it('leaves a second verified number non-primary when the user has a primary', async () => {
            userMobileNumberRepository.findOnePrimaryInTx.mockResolvedValue({
                id: 'mobile-other',
                number: '5559999',
                phoneCode: '+1',
                isVerified: true,
                isPrimary: true,
            });

            await service.setFirstPrimaryInTx(
                tx,
                'user-marlin',
                mobileNumber.id
            );

            expect(
                userMobileNumberRepository.setPrimaryInTx
            ).not.toHaveBeenCalled();
        });

        it('returns silently when the guarded set matches no row', async () => {
            userMobileNumberRepository.findOnePrimaryInTx.mockResolvedValue(
                null
            );
            userMobileNumberRepository.setPrimaryInTx.mockResolvedValue(false);

            await expect(
                service.setFirstPrimaryInTx(tx, 'user-marlin', mobileNumber.id)
            ).resolves.toBeUndefined();
        });
    });

    describe('moveFromInTx', () => {
        it('sets the earliest verified number other than the given one primary', async () => {
            userMobileNumberRepository.findOneEarliestVerifiedExceptInTx.mockResolvedValue(
                { ...summary, id: 'mobile-early', isVerified: true }
            );
            userMobileNumberRepository.setPrimaryInTx.mockResolvedValue(true);

            await service.moveFromInTx(tx, 'user-marlin', mobileNumber.id);

            expect(
                userMobileNumberRepository.findOneEarliestVerifiedExceptInTx
            ).toHaveBeenCalledWith(tx, 'user-marlin', mobileNumber.id);
            expect(
                userMobileNumberRepository.setPrimaryInTx
            ).toHaveBeenCalledWith(tx, 'user-marlin', 'mobile-early');
        });

        it('leaves no primary when no candidate exists', async () => {
            userMobileNumberRepository.findOneEarliestVerifiedExceptInTx.mockResolvedValue(
                null
            );

            await service.moveFromInTx(tx, 'user-marlin', mobileNumber.id);

            expect(
                userMobileNumberRepository.setPrimaryInTx
            ).not.toHaveBeenCalled();
        });
    });

    describe('getPrimaryDialableByUser', () => {
        it('returns the plus sign, the phone code, and the number of the verified primary', async () => {
            userMobileNumberRepository.findOnePrimaryVerifiedByUser.mockResolvedValue(
                {
                    id: 'mobile-marlin',
                    number: '81234',
                    phoneCode: '62',
                    isVerified: true,
                    isPrimary: true,
                }
            );

            await expect(
                service.getPrimaryDialableByUser('user-marlin')
            ).resolves.toBe('+6281234');
            expect(
                userMobileNumberRepository.findOnePrimaryVerifiedByUser
            ).toHaveBeenCalledWith('user-marlin');
        });

        it('returns null when the user has no verified primary', async () => {
            userMobileNumberRepository.findOnePrimaryVerifiedByUser.mockResolvedValue(
                null
            );

            await expect(
                service.getPrimaryDialableByUser('user-marlin')
            ).resolves.toBeNull();
        });
    });

    describe('toDialableNumber', () => {
        it('joins the plus sign, the phone code, and the number', () => {
            expect(
                service.toDialableNumber({
                    ...mobileNumber,
                    phoneCode: '62',
                    number: '81234',
                })
            ).toBe('+6281234');
        });
    });

    describe('softDeleteByUserInTx', () => {
        it('soft-deletes every mobile number of the user at the given time on the given transaction', async () => {
            const deletedAt = new Date('2026-03-01T00:00:00.000Z');

            await service.softDeleteByUserInTx(tx, 'user-marlin', deletedAt);

            expect(
                userMobileNumberRepository.softDeleteByUserInTx
            ).toHaveBeenCalledWith(tx, 'user-marlin', deletedAt);
        });
    });

    describe('checkMobileNumber', () => {
        it('returns true when the phone code belongs to the country', () => {
            expect(service['checkMobileNumber'](['+1', '+44'], '+1')).toBe(
                true
            );
        });

        it('returns false when the phone code does not belong to the country', () => {
            expect(service['checkMobileNumber'](['+1', '+44'], '+33')).toBe(
                false
            );
        });
    });
});
