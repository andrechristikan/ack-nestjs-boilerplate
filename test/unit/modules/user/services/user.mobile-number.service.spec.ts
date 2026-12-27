import { setImmediate } from 'node:timers/promises';
import { buildDeferred } from '@test/unit/helpers/test.unit.deferred.helper';
import { buildActivityLogCreateManyEffect } from '@test/unit/helpers/test.unit.activity-log-effect.helper';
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
import { UserMobileNumberExistException } from '@modules/user/exceptions/user.mobile-number-exist.exception';
import { UserMobileNumberNotFoundException } from '@modules/user/exceptions/user.mobile-number-not-found.exception';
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
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
        country,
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

        it('starts the insert and the user touch before either settles', async () => {
            const inserted = buildDeferred<IUserMobileNumber>();
            const touched = buildDeferred<void>();
            userMobileNumberRepository.addInTx.mockReturnValue(
                inserted.promise
            );
            userService.touchUpdatedByInTx.mockReturnValue(touched.promise);

            const running = service.addMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                input,
                false
            );
            await setImmediate();

            expect(userMobileNumberRepository.addInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                input
            );
            expect(userService.touchUpdatedByInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                false
            );
            expect(outboxService.addInTx).not.toHaveBeenCalled();

            inserted.resolve(mobileNumber);
            touched.resolve();

            await expect(running).resolves.toBe(mobileNumber);
        });

        it('rejects and adds no entry when the insert fails', async () => {
            const failure = new Error('insert failed');
            userMobileNumberRepository.addInTx.mockRejectedValue(failure);

            await expect(
                service.addMobileNumberInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    authContext,
                    input,
                    false
                )
            ).rejects.toBe(failure);
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

        it('rejects and adds no entry when the user touch fails', async () => {
            const failure = new Error('touch failed');
            userMobileNumberRepository.addInTx.mockResolvedValue(mobileNumber);
            userService.touchUpdatedByInTx.mockRejectedValue(failure);

            await expect(
                service.addMobileNumberInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    authContext,
                    input,
                    false
                )
            ).rejects.toBe(failure);
            expect(outboxService.addInTx).not.toHaveBeenCalled();
        });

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

    describe('updateMobileNumberInTx', () => {
        const input = {
            number: mobileNumber.number,
            countryId: country.id,
            phoneCode: mobileNumber.phoneCode,
        };

        it('updates the mobile number keeping verification when number and phone code are unchanged', async () => {
            const verified = { ...mobileNumber, isVerified: true };
            userMobileNumberRepository.updateInTx.mockResolvedValue(verified);

            const result = await service.updateMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                verified,
                input,
                true
            );

            expect(result).toBe(verified);
            expect(userMobileNumberRepository.updateInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                mobileNumber.id,
                input,
                true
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
        });

        it('resets verification and expires the number active codes on the same tx when the digits change', async () => {
            userMobileNumberRepository.updateInTx.mockResolvedValue(
                mobileNumber
            );

            await service.updateMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                { ...mobileNumber, isVerified: true },
                { ...input, number: '5559999' },
                false
            );

            expect(userMobileNumberRepository.updateInTx).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                mobileNumber.id,
                { ...input, number: '5559999' },
                false
            );
            expect(
                userVerificationService.expireActiveByMobileNumberInTx
            ).toHaveBeenCalledWith(tx, mobileNumber.id);
        });

        it('expires the number active codes while the user touch is pending', async () => {
            const touched = buildDeferred<void>();
            userMobileNumberRepository.updateInTx.mockResolvedValue(
                mobileNumber
            );
            userService.touchUpdatedByInTx.mockReturnValue(touched.promise);

            const running = service.updateMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                mobileNumber,
                { ...input, number: '5559999' },
                false
            );
            await setImmediate();

            expect(
                userVerificationService.expireActiveByMobileNumberInTx
            ).toHaveBeenCalledWith(tx, mobileNumber.id);
            expect(outboxService.addInTx).not.toHaveBeenCalled();

            touched.resolve();

            await expect(running).resolves.toBe(mobileNumber);
        });

        it('expires the number active codes on the same tx when the phone code changes', async () => {
            userMobileNumberRepository.updateInTx.mockResolvedValue(
                mobileNumber
            );

            await service.updateMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                mobileNumber,
                { ...input, phoneCode: '+99' },
                false
            );

            expect(
                userVerificationService.expireActiveByMobileNumberInTx
            ).toHaveBeenCalledWith(tx, mobileNumber.id);
        });

        it('passes the UserMobileNumberNotFoundException the guarded update rejected through untouched', async () => {
            const rejected = new UserMobileNumberNotFoundException();
            userMobileNumberRepository.updateInTx.mockRejectedValue(rejected);

            await expect(
                service.updateMobileNumberInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    authContext,
                    mobileNumber,
                    input,
                    false
                )
            ).rejects.toBe(rejected);
            expect(userService.touchUpdatedByInTx).not.toHaveBeenCalled();
            expect(outboxService.addInTx).not.toHaveBeenCalled();
            expect(
                userVerificationService.expireActiveByMobileNumberInTx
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

        it('expires the number active codes while the user touch is pending', async () => {
            const touched = buildDeferred<void>();
            userMobileNumberRepository.softDeleteInTx.mockResolvedValue();
            userService.touchUpdatedByInTx.mockReturnValue(touched.promise);

            const running = service.deleteMobileNumberInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                mobileNumber.id,
                false
            );
            await setImmediate();

            expect(
                userVerificationService.expireActiveByMobileNumberInTx
            ).toHaveBeenCalledWith(tx, mobileNumber.id);
            expect(outboxService.addInTx).not.toHaveBeenCalled();

            touched.resolve();

            await expect(running).resolves.toBeUndefined();
        });

        it('passes a repository rejection through and expires nothing', async () => {
            const failure = new Error('delete failed');
            userMobileNumberRepository.softDeleteInTx.mockRejectedValue(
                failure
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
            ).rejects.toBe(failure);
            expect(userService.touchUpdatedByInTx).not.toHaveBeenCalled();
            expect(outboxService.addInTx).not.toHaveBeenCalled();
            expect(
                userVerificationService.expireActiveByMobileNumberInTx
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
            userMobileNumberRepository.markVerifiedInTx.mockResolvedValue();

            await expect(
                service.markVerifiedInTx(tx, 'user-marlin', mobileNumber.id)
            ).resolves.toBeUndefined();

            expect(
                userMobileNumberRepository.markVerifiedInTx
            ).toHaveBeenCalledWith(
                tx,
                'user-marlin',
                mobileNumber.id,
                verifiedAt
            );
        });

        it('passes a repository rejection through', async () => {
            const failure = new Error('verify failed');
            userMobileNumberRepository.markVerifiedInTx.mockRejectedValue(
                failure
            );

            await expect(
                service.markVerifiedInTx(tx, 'user-marlin', mobileNumber.id)
            ).rejects.toBe(failure);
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
