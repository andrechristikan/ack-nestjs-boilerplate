import type { AuthSocialService } from '@modules/auth/services/auth.social.service';
import { EnumAuthStatusCodeError } from '@modules/auth/enums/auth.status-code.enum';
import { EnumUserSocialProvider } from '@generated/prisma-client/client';
import type { AuthSocialNonce } from '@generated/prisma-client/client';
import {
    buildAuthSocialServiceDoubles,
    createAuthSocialService,
} from '@test/unit/helpers/test.unit.auth.helper';

describe('AuthSocialService', () => {
    const doubles = buildAuthSocialServiceDoubles();
    let service: AuthSocialService;

    beforeEach(async () => {
        service = await createAuthSocialService({}, doubles);
    });

    describe('revoke', () => {
        it('reaches the GitHub adapter with the client id and token', async () => {
            doubles.authSocialGithubService.revoke.mockResolvedValue(undefined);

            await service.revoke(
                EnumUserSocialProvider.socialGithub,
                'client-id',
                'token'
            );

            expect(doubles.authSocialGithubService.revoke).toHaveBeenCalledWith(
                'client-id',
                'token'
            );
            expect(
                doubles.authSocialGoogleService.revoke
            ).not.toHaveBeenCalled();
        });

        it('reaches the Google adapter with the client id and token', async () => {
            doubles.authSocialGoogleService.revoke.mockResolvedValue(undefined);

            await service.revoke(
                EnumUserSocialProvider.socialGoogle,
                'client-id',
                'token'
            );

            expect(doubles.authSocialGoogleService.revoke).toHaveBeenCalledWith(
                'client-id',
                'token'
            );
            expect(
                doubles.authSocialGithubService.revoke
            ).not.toHaveBeenCalled();
        });

        it.each([
            [EnumUserSocialProvider.socialGithub, 'authSocialGithubService'],
            [EnumUserSocialProvider.socialGoogle, 'authSocialGoogleService'],
        ] as const)(
            'passes an adapter rejection through for %s',
            async (provider, adapter) => {
                const failure = new Error('revoke failed');
                doubles[adapter].revoke.mockRejectedValue(failure);

                const rejection = service.revoke(
                    provider,
                    'client-id',
                    'token'
                );

                await expect(rejection).rejects.toBe(failure);
            }
        );
    });

    describe('createNonce', () => {
        const plainNonceHash =
            '76446287817df20d048286fd6b1925d284e82de8587c861216d0ca6c30475a90';
        const now = new Date('2026-01-01T00:00:00.000Z');
        const expiredAt = new Date('2026-01-01T00:05:00.000Z');
        const row: AuthSocialNonce = {
            id: '019b0000-0000-7000-8000-000000000001',
            nonceHash: plainNonceHash,
            expiredAt,
            createdAt: now,
            createdBy: null,
        };

        beforeAll(() => {
            vi.useFakeTimers();
        });

        afterAll(() => {
            vi.useRealTimers();
        });

        beforeEach(() => {
            vi.setSystemTime(now);
            vi.spyOn(service['helperStringService'], 'random').mockReturnValue(
                'plain-nonce'
            );
            doubles.authSocialNonceRepository.create.mockResolvedValue(row);
            doubles.authSocialNonceRepository.deleteExpired.mockResolvedValue(
                0
            );
        });

        it('stores the hash of the nonce it returns with the clock plus the configured lifetime', async () => {
            const result = await service.createNonce();

            expect(result).toEqual({ nonce: 'plain-nonce', expiredAt });
            expect(service['helperStringService'].random).toHaveBeenCalledWith(
                32
            );
            expect(
                doubles.authSocialNonceRepository.create
            ).toHaveBeenCalledWith(plainNonceHash, expiredAt);
        });

        it('never hands the plain nonce to the repository', async () => {
            await service.createNonce();

            expect(
                doubles.authSocialNonceRepository.create
            ).not.toHaveBeenCalledWith('plain-nonce', expect.anything());
        });

        it('deletes the rows expired before the clock', async () => {
            await service.createNonce();

            expect(
                doubles.authSocialNonceRepository.deleteExpired
            ).toHaveBeenCalledWith(now);
        });

        it('rejects when the row cannot be created', async () => {
            const failure = new Error('create failed');
            doubles.authSocialNonceRepository.create.mockRejectedValue(failure);

            await expect(service.createNonce()).rejects.toBe(failure);
        });

        it('rejects when the expired rows cannot be deleted', async () => {
            const failure = new Error('delete failed');
            doubles.authSocialNonceRepository.deleteExpired.mockRejectedValue(
                failure
            );

            await expect(service.createNonce()).rejects.toBe(failure);
        });
    });

    describe('consumeNonce', () => {
        const now = new Date('2026-01-01T00:00:00.000Z');
        const nonceInvalid = {
            module: 'auth',
            statusCode: EnumAuthStatusCodeError.socialNonceInvalid,
        };

        const plainNonceHash =
            '76446287817df20d048286fd6b1925d284e82de8587c861216d0ca6c30475a90';

        beforeAll(() => {
            vi.useFakeTimers();
        });

        afterAll(() => {
            vi.useRealTimers();
        });

        beforeEach(() => {
            vi.setSystemTime(now);
        });

        it('consumes the hash of the claim with the clock and resolves on true', async () => {
            doubles.authSocialNonceRepository.consume.mockResolvedValue(true);

            await expect(
                service.consumeNonce('plain-nonce')
            ).resolves.toBeUndefined();

            expect(
                doubles.authSocialNonceRepository.consume
            ).toHaveBeenCalledWith(plainNonceHash, now);
        });

        it('rejects with AuthSocialNonceInvalidException when no row was consumed', async () => {
            doubles.authSocialNonceRepository.consume.mockResolvedValue(false);

            await expect(
                service.consumeNonce('plain-nonce')
            ).rejects.toMatchObject(nonceInvalid);
        });

        it.each([null, ''])(
            'rejects with AuthSocialNonceInvalidException and runs no statement for %j',
            async claim => {
                await expect(service.consumeNonce(claim)).rejects.toMatchObject(
                    nonceInvalid
                );

                expect(
                    doubles.authSocialNonceRepository.consume
                ).not.toHaveBeenCalled();
            }
        );

        it('rejects when the statement fails', async () => {
            const failure = new Error('consume failed');
            doubles.authSocialNonceRepository.consume.mockRejectedValue(
                failure
            );

            await expect(service.consumeNonce('plain-nonce')).rejects.toBe(
                failure
            );
        });
    });
});
