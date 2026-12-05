import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { AuthService } from '@modules/auth/services/auth.service';
import { AuthSocialGithubService } from '@modules/auth/services/auth.social.github.service';
import { AuthSocialGoogleService } from '@modules/auth/services/auth.social.google.service';
import { AuthSocialService } from '@modules/auth/services/auth.social.service';
import { AuthJwtAccessTokenInvalidException } from '@modules/auth/exceptions/auth.jwt-access-token-invalid.exception';
import { AuthJwtRefreshTokenInvalidException } from '@modules/auth/exceptions/auth.jwt-refresh-token-invalid.exception';
import { AuthProviderUnavailableException } from '@modules/auth/exceptions/auth.provider-unavailable.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { EnumAppStatusCodeError } from '@app/enums/app.status-code.enum';
import type {
    IAuthJwtAccessTokenPayload,
    IAuthJwtRefreshTokenPayload,
    IAuthSocialVerified,
} from '@modules/auth/interfaces/auth.interface';
import { AuthSocialNonceInvalidException } from '@modules/auth/exceptions/auth.social-nonce-invalid.exception';
import { AuthSocialGithubInvalidException } from '@modules/auth/exceptions/auth.social-github-invalid.exception';
import { AuthSocialGoogleInvalidException } from '@modules/auth/exceptions/auth.social-google-invalid.exception';
import { EnumAuthStatusCodeError } from '@modules/auth/enums/auth.status-code.enum';
import { EnumSessionStatusCodeError } from '@modules/session/enums/session.status-code.enum';
import {
    EnumUserLoginFrom,
    EnumUserLoginWith,
} from '@generated/prisma-client/client';

describe('AuthService', () => {
    const authSocialService: MockProxy<AuthSocialService> =
        mock<AuthSocialService>();
    const authSocialGithubService: MockProxy<AuthSocialGithubService> =
        mock<AuthSocialGithubService>();
    const authSocialGoogleService: MockProxy<AuthSocialGoogleService> =
        mock<AuthSocialGoogleService>();
    let service: AuthService;

    const accessPayload: IAuthJwtAccessTokenPayload = {
        loginAt: new Date('2026-01-01T00:00:00.000Z'),
        loginFrom: EnumUserLoginFrom.website,
        loginWith: EnumUserLoginWith.credential,
        username: 'jane',
        userId: 'user-1',
        sessionId: 'session-1',
        deviceOwnershipId: 'device-1',
        roleId: 'role-1',
        jti: 'jti-value',
        sub: 'user-1',
    };
    const refreshPayload: IAuthJwtRefreshTokenPayload = {
        loginAt: accessPayload.loginAt,
        loginFrom: accessPayload.loginFrom,
        loginWith: accessPayload.loginWith,
        sessionId: accessPayload.sessionId,
        deviceOwnershipId: accessPayload.deviceOwnershipId,
        userId: accessPayload.userId,
        jti: 'jti-value',
        sub: accessPayload.userId,
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AuthService,
                { provide: AuthSocialService, useValue: authSocialService },
                {
                    provide: AuthSocialGithubService,
                    useValue: authSocialGithubService,
                },
                {
                    provide: AuthSocialGoogleService,
                    useValue: authSocialGoogleService,
                },
            ],
        }).compile();
        service = module.get(AuthService);
    });

    describe('validateJwtAccessStrategy', () => {
        it('throws AuthJwtAccessTokenInvalidException when the payload fails the shape check', () => {
            let thrown: unknown;
            try {
                service.validateJwtAccessStrategy({
                    ...accessPayload,
                    sub: '',
                });
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.jwtAccessTokenInvalid,
            });
        });

        it('returns the payload when the shape check passes', () => {
            const result = service.validateJwtAccessStrategy(accessPayload);

            expect(result).toBe(accessPayload);
        });
    });

    describe('validateJwtAccessSession', () => {
        const identified = {
            ...accessPayload,
            sub: 'user-1',
            jti: 'jti-value',
        };

        it('throws SessionRevokedException when the session is not active', () => {
            let thrown: unknown;
            try {
                service.validateJwtAccessSession(identified, false);
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toMatchObject({
                module: 'session',
                statusCode: EnumSessionStatusCodeError.revoked,
            });
        });

        it('returns the payload when the session is active', () => {
            const result = service.validateJwtAccessSession(identified, true);

            expect(result).toBe(identified);
        });
    });

    describe('validateJwtAccessGuard', () => {
        it('rethrows a typed strategy exception as is', () => {
            const err = new AuthProviderUnavailableException(new Error('down'));
            const info = new Error('info');

            let thrown: unknown;
            try {
                service.validateJwtAccessGuard(err, accessPayload, info);
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBe(err);
        });

        it('wraps any other strategy error in AppUnknownException carrying the raw error', () => {
            const err = new Error('Connection is closed.');

            let thrown: unknown;
            try {
                service.validateJwtAccessGuard(
                    err,
                    accessPayload,
                    new Error('info')
                );
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBeInstanceOf(AppUnknownException);
            expect(thrown).toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                rawError: err,
                message: 'Validating the JWT session failed',
            });
        });

        it('throws the provider outage found in the passport info', () => {
            const info = Object.assign(new Error('jwks endpoint down'), {
                isEndpointUnavailable: true,
            });

            let thrown: unknown;
            try {
                service.validateJwtAccessGuard(null, null, info);
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBeInstanceOf(AuthProviderUnavailableException);
            expect(thrown).toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.providerUnavailable,
                rawError: info,
            });
        });

        it('throws the AuthJwtAccessTokenInvalidException fallback carrying the passport info when no user and no outage', () => {
            const info = new Error('no auth header');

            let thrown: unknown;
            try {
                service.validateJwtAccessGuard(null, null, info);
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBeInstanceOf(AuthJwtAccessTokenInvalidException);
            expect(thrown).toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.jwtAccessTokenInvalid,
                rawError: info,
            });
        });

        it('returns the user when there is no error', () => {
            const result = service.validateJwtAccessGuard(
                null,
                accessPayload,
                new Error('info')
            );

            expect(result).toBe(accessPayload);
        });
    });

    describe('validateJwtRefreshStrategy', () => {
        it('throws AuthJwtRefreshTokenInvalidException when the payload fails the shape check', async () => {
            await expect(
                service.validateJwtRefreshStrategy({
                    ...refreshPayload,
                    sub: '',
                })
            ).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.jwtRefreshTokenInvalid,
            });
        });

        it('returns the payload when the shape check passes', async () => {
            const result =
                await service.validateJwtRefreshStrategy(refreshPayload);

            expect(result).toBe(refreshPayload);
        });
    });

    describe('validateJwtRefreshGuard', () => {
        it('rethrows a typed strategy exception as is', () => {
            const err = new AuthProviderUnavailableException(new Error('down'));
            const info = new Error('info');

            let thrown: unknown;
            try {
                service.validateJwtRefreshGuard(err, refreshPayload, info);
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBe(err);
        });

        it('wraps any other strategy error in AppUnknownException carrying the raw error', () => {
            const err = new Error('Connection is closed.');

            let thrown: unknown;
            try {
                service.validateJwtRefreshGuard(
                    err,
                    refreshPayload,
                    new Error('info')
                );
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBeInstanceOf(AppUnknownException);
            expect(thrown).toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                rawError: err,
                message: 'Validating the JWT session failed',
            });
        });

        it('throws the provider outage found in the passport info', () => {
            const info = Object.assign(new Error('jwks endpoint down'), {
                isEndpointUnavailable: true,
            });

            let thrown: unknown;
            try {
                service.validateJwtRefreshGuard(null, null, info);
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBeInstanceOf(AuthProviderUnavailableException);
            expect(thrown).toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.providerUnavailable,
                rawError: info,
            });
        });

        it('throws the AuthJwtRefreshTokenInvalidException fallback carrying the passport info when no user and no outage', () => {
            const info = new Error('no auth header');

            let thrown: unknown;
            try {
                service.validateJwtRefreshGuard(null, null, info);
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBeInstanceOf(AuthJwtRefreshTokenInvalidException);
            expect(thrown).toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.jwtRefreshTokenInvalid,
                rawError: info,
            });
        });

        it('returns the user when there is no error', () => {
            const result = service.validateJwtRefreshGuard(
                null,
                refreshPayload,
                new Error('info')
            );

            expect(result).toBe(refreshPayload);
        });
    });

    describe('validateOauthGoogle', () => {
        const verified: IAuthSocialVerified = {
            subject: 'subject-jane',
            email: 'jane@example.com',
            emailVerified: true,
            token: '1//refresh',
            tokenClientId: 'google-client-id',
        };
        const dto = {
            code: 'code-jane',
            redirectUri: 'https://app.example.com/callback',
            codeVerifier: 'a'.repeat(43),
            nonce: 'plain-nonce',
        };

        it('returns the mapped social context and spends the body nonce after verify resolved', async () => {
            authSocialGoogleService.verify.mockResolvedValue(verified);

            const result = await service.validateOauthGoogle(dto);

            expect(result).toEqual({
                email: 'jane@example.com',
                emailVerified: true,
                subject: 'subject-jane',
                token: '1//refresh',
                tokenClientId: 'google-client-id',
            });
            expect(authSocialGoogleService.verify).toHaveBeenCalledWith(dto);
            expect(authSocialService.consumeNonce).toHaveBeenCalledWith(
                'plain-nonce'
            );
        });

        it('rethrows a verify rejection unwrapped and spends no nonce', async () => {
            const invalid = new AuthSocialGoogleInvalidException('bad code');
            authSocialGoogleService.verify.mockRejectedValue(invalid);

            const rejection = service.validateOauthGoogle(dto);

            await expect(rejection).rejects.toBe(invalid);
            expect(authSocialService.consumeNonce).not.toHaveBeenCalled();
        });

        it('rethrows AuthSocialNonceInvalidException unwrapped', async () => {
            const invalid = new AuthSocialNonceInvalidException();
            authSocialGoogleService.verify.mockResolvedValue(verified);
            authSocialService.consumeNonce.mockRejectedValue(invalid);

            const rejection = service.validateOauthGoogle(dto);

            await expect(rejection).rejects.toBe(invalid);
        });

        it('rethrows an unknown consumeNonce error unwrapped', async () => {
            const failure = new Error('database down');
            authSocialGoogleService.verify.mockResolvedValue(verified);
            authSocialService.consumeNonce.mockRejectedValue(failure);

            const rejection = service.validateOauthGoogle(dto);

            await expect(rejection).rejects.toBe(failure);
        });
    });

    describe('validateOauthGithub', () => {
        const verified: IAuthSocialVerified = {
            subject: '583231',
            email: 'jane@example.com',
            emailVerified: true,
            token: 'gho_token',
            tokenClientId: 'github-client-id',
        };
        const dto = {
            code: 'code-jane',
            redirectUri: 'https://app.example.com/callback',
            codeVerifier: 'a'.repeat(43),
            nonce: 'plain-nonce',
        };

        it('returns the mapped social context and spends the body nonce after verify resolved', async () => {
            authSocialGithubService.verify.mockResolvedValue(verified);

            const result = await service.validateOauthGithub(dto);

            expect(result).toEqual({
                email: 'jane@example.com',
                emailVerified: true,
                subject: '583231',
                token: 'gho_token',
                tokenClientId: 'github-client-id',
            });
            expect(authSocialGithubService.verify).toHaveBeenCalledWith(dto);
            expect(authSocialService.consumeNonce).toHaveBeenCalledWith(
                'plain-nonce'
            );
        });

        it('rethrows a verify rejection unwrapped and spends no nonce', async () => {
            const invalid = new AuthSocialGithubInvalidException('bad code');
            authSocialGithubService.verify.mockRejectedValue(invalid);

            const rejection = service.validateOauthGithub(dto);

            await expect(rejection).rejects.toBe(invalid);
            expect(authSocialService.consumeNonce).not.toHaveBeenCalled();
        });

        it('rethrows AuthSocialNonceInvalidException unwrapped', async () => {
            const invalid = new AuthSocialNonceInvalidException();
            authSocialGithubService.verify.mockResolvedValue(verified);
            authSocialService.consumeNonce.mockRejectedValue(invalid);

            const rejection = service.validateOauthGithub(dto);

            await expect(rejection).rejects.toBe(invalid);
        });
    });

    describe('assertJwtGuardError', () => {
        it('rethrows a typed exception as is', () => {
            const err = new AuthJwtAccessTokenInvalidException();

            expect(() =>
                service['assertJwtGuardError'](err, new Error('info'))
            ).toThrow(err);
        });

        it('wraps another error in AppUnknownException', () => {
            const err = new Error('boom');

            let thrown: unknown;
            try {
                service['assertJwtGuardError'](err, new Error('info'));
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBeInstanceOf(AppUnknownException);
            expect(thrown).toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                rawError: err,
                message: 'Validating the JWT session failed',
            });
        });

        it('throws the provider-unavailable exception built from info', () => {
            const info = Object.assign(new Error('redis down'), {
                code: 'ECONNREFUSED',
            });

            let thrown: unknown;
            try {
                service['assertJwtGuardError'](null, info);
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBeInstanceOf(AuthProviderUnavailableException);
            expect(thrown).toMatchObject({ rawError: info });
        });

        it('returns when err is null and info maps to no exception', () => {
            expect(() =>
                service['assertJwtGuardError'](null, new Error('info'))
            ).not.toThrow();
        });
    });

    describe('isTokenPayloadValid', () => {
        it('accepts a payload carrying sub, sessionId and jti strings', () => {
            expect(service['isTokenPayloadValid'](accessPayload)).toBe(true);
        });

        it('rejects a payload without sub', () => {
            expect(
                service['isTokenPayloadValid']({ ...accessPayload, sub: '' })
            ).toBe(false);
        });

        it('rejects a payload whose sub is not a string', () => {
            expect(
                service['isTokenPayloadValid']({
                    ...accessPayload,
                    sub: 42 as unknown as string,
                })
            ).toBe(false);
        });

        it('rejects a payload without sessionId', () => {
            expect(
                service['isTokenPayloadValid']({
                    ...accessPayload,
                    sessionId: '',
                })
            ).toBe(false);
        });

        it('rejects a payload without jti', () => {
            const { jti: _jti, ...withoutJti } = accessPayload;

            expect(service['isTokenPayloadValid'](withoutJti)).toBe(false);
        });

        it('rejects a payload whose jti is not a string', () => {
            expect(
                service['isTokenPayloadValid']({
                    ...accessPayload,
                    jti: 1 as unknown as string,
                })
            ).toBe(false);
        });
    });

    describe('toProviderUnavailableException', () => {
        it('maps a jwks-rsa fetch failure flagged isEndpointUnavailable', () => {
            const error = Object.assign(new Error('getaddrinfo ENOTFOUND'), {
                isEndpointUnavailable: true,
            });

            const result = service['toProviderUnavailableException'](error);

            expect(result).toBeInstanceOf(AuthProviderUnavailableException);
            expect(result?.rawError).toBe(error);
        });

        it('maps a JwksError raised by an endpoint that answers no usable key', () => {
            const error = Object.assign(new Error('Not Found'), {
                name: 'JwksError',
            });

            const result = service['toProviderUnavailableException'](error);

            expect(result).toBeInstanceOf(AuthProviderUnavailableException);
            expect(result?.rawError).toBe(error);
        });

        it('maps a Google certificate retrieval failure', () => {
            const error = new Error(
                'Failed to retrieve verification certificates: request to https://www.googleapis.com/oauth2/v1/certs failed'
            );

            const result = service['toProviderUnavailableException'](error);

            expect(result).toBeInstanceOf(AuthProviderUnavailableException);
            expect(result?.rawError).toBe(error);
        });

        it.each([
            'ECONNREFUSED',
            'ECONNRESET',
            'ENOTFOUND',
            'ETIMEDOUT',
            'EAI_AGAIN',
            'EHOSTUNREACH',
            'ENETUNREACH',
        ])('maps a network error with code %s', code => {
            const error = Object.assign(new Error('network'), { code });

            const result = service['toProviderUnavailableException'](error);

            expect(result).toBeInstanceOf(AuthProviderUnavailableException);
            expect(result?.rawError).toBe(error);
        });

        it('returns null for SigningKeyNotFoundError', () => {
            const error = Object.assign(new Error('no matching kid'), {
                name: 'SigningKeyNotFoundError',
            });

            const result = service['toProviderUnavailableException'](error);

            expect(result).toBeNull();
        });

        it('returns null for JwksRateLimitError', () => {
            const error = Object.assign(new Error('Too many requests'), {
                name: 'JwksRateLimitError',
            });

            const result = service['toProviderUnavailableException'](error);

            expect(result).toBeNull();
        });

        it('returns null for a token verification error', () => {
            const error = Object.assign(new Error('invalid signature'), {
                name: 'JsonWebTokenError',
            });

            const result = service['toProviderUnavailableException'](error);

            expect(result).toBeNull();
        });

        it('returns null for an error whose code is not a network code', () => {
            const error = Object.assign(new Error('bad'), {
                code: 'ERR_UNKNOWN_CODE',
            });

            const result = service['toProviderUnavailableException'](error);

            expect(result).toBeNull();
        });

        it('returns null for a value that is not an Error', () => {
            const result = service['toProviderUnavailableException']('boom');

            expect(result).toBeNull();
        });

        it('returns null when passport hands no info', () => {
            const result = service['toProviderUnavailableException'](null);

            expect(result).toBeNull();
        });
    });
});
