import { ConfigService } from '@nestjs/config';
import { HttpClient } from '@nestjs/http-client';
import { Test } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { AuthSocialNonceRepository } from '@modules/auth/repositories/auth.social-nonce.repository';
import { AuthSocialService } from '@modules/auth/services/auth.social.service';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';

export const AuthSocialConfigDefaults: Record<
    string,
    string | number | string[] | null
> = {
    'auth.social.google.clientId': 'google-client-id',
    'auth.social.apple.clientIds': [
        'apple-client-id',
        'apple-sign-in-client-id',
    ],
    'auth.social.github.clientId': 'github-client-id',
    'auth.social.github.clientSecret': 'github-client-secret',
    'auth.social.github.tokenUrl':
        'https://github.test/login/oauth/access_token',
    'auth.social.github.apiUrl': 'https://api.github.test',
    'auth.social.github.apiVersion': '2026-03-10',
    'auth.social.nonce.length': 32,
    'auth.social.nonce.expiresInMs': 300000,
};

export interface IAuthSocialServiceDoubles {
    authSocialNonceRepository: MockProxy<AuthSocialNonceRepository>;
    httpClient: MockProxy<HttpClient>;
}

export interface IAuthSocialGithubResponseStub {
    status: number;
    headers: Headers;
    data: string;
}

export function buildAuthSocialServiceDoubles(): IAuthSocialServiceDoubles {
    return {
        authSocialNonceRepository: mock<AuthSocialNonceRepository>(),
        httpClient: mock<HttpClient>(),
    };
}

export async function createAuthSocialService(
    overrides: Record<string, string | number | string[] | null>,
    doubles: IAuthSocialServiceDoubles = buildAuthSocialServiceDoubles()
): Promise<AuthSocialService> {
    const configService = buildConfigService({
        ...TestUnitKitConfigValues,
        ...AuthSocialConfigDefaults,
        ...overrides,
    });

    const module = await Test.createTestingModule({
        providers: [
            ...TestUnitKitProviders,
            AuthSocialService,
            { provide: ConfigService, useValue: configService },
            {
                provide: AuthSocialNonceRepository,
                useValue: doubles.authSocialNonceRepository,
            },
            { provide: HttpClient, useValue: doubles.httpClient },
        ],
    }).compile();

    return module.get(AuthSocialService);
}

export function buildGithubResponse(
    body: unknown,
    status = 200,
    headers: Record<string, string> = {}
): IAuthSocialGithubResponseStub {
    return {
        status,
        headers: new Headers(headers),
        data: JSON.stringify(body),
    };
}

export function stubGithubResponses(
    httpClient: MockProxy<HttpClient>,
    token: IAuthSocialGithubResponseStub,
    user: IAuthSocialGithubResponseStub,
    emails: IAuthSocialGithubResponseStub
): void {
    const responses = new Map<string, IAuthSocialGithubResponseStub>([
        [
            String(AuthSocialConfigDefaults['auth.social.github.tokenUrl']),
            token,
        ],
        [`${AuthSocialConfigDefaults['auth.social.github.apiUrl']}/user`, user],
        [
            `${AuthSocialConfigDefaults['auth.social.github.apiUrl']}/user/emails`,
            emails,
        ],
    ]);

    httpClient.request.mockImplementation((async (url: string) =>
        responses.get(url)) as never);
}

export async function expectNoGithubSecretLeak(
    rejection: Promise<unknown>,
    secrets: string[]
): Promise<void> {
    const [outcome] = await Promise.allSettled([rejection]);
    const serialized = JSON.stringify(
        outcome?.status === 'rejected' ? outcome.reason : null
    );

    for (const secret of secrets) {
        expect(serialized).not.toContain(secret);
    }
}
