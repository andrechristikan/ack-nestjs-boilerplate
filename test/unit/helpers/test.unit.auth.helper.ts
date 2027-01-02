import { ConfigService } from '@nestjs/config';
import { HttpClient } from '@nestjs/http-client';
import type { HttpResponse } from '@nestjs/http-client';
import { Test } from '@nestjs/testing';
import type { TokenPayload } from 'google-auth-library';
import type { Mock } from 'vitest';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { HelperHashService } from '@common/helper/services/helper.hash.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { EnumAuthSocialUrl } from '@modules/auth/enums/auth.enum';
import { AuthSocialNonceRepository } from '@modules/auth/repositories/auth.social-nonce.repository';
import { AuthSocialGithubService } from '@modules/auth/services/auth.social.github.service';
import { AuthSocialGoogleService } from '@modules/auth/services/auth.social.google.service';
import { AuthSocialService } from '@modules/auth/services/auth.social.service';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';

export const AuthSocialConfigDefaults: Record<string, string | number | null> =
    {
        'auth.social.github.clientId': 'github-client-id',
        'auth.social.github.clientSecret': 'github-client-secret',
        'auth.social.google.clientId': 'google-client-id',
        'auth.social.google.clientSecret': 'google-client-secret',
        'auth.social.nonce.length': 32,
        'auth.social.nonce.expiresInMs': 300000,
        'auth.social.timeoutInMs': 10000,
    };

export interface IAuthSocialServiceDoubles {
    authSocialNonceRepository: MockProxy<AuthSocialNonceRepository>;
    authSocialGithubService: MockProxy<AuthSocialGithubService>;
    authSocialGoogleService: MockProxy<AuthSocialGoogleService>;
}

export function buildAuthSocialServiceDoubles(): IAuthSocialServiceDoubles {
    return {
        authSocialNonceRepository: mock<AuthSocialNonceRepository>(),
        authSocialGithubService: mock<AuthSocialGithubService>(),
        authSocialGoogleService: mock<AuthSocialGoogleService>(),
    };
}

export async function createAuthSocialService(
    overrides: Record<string, string | number | null>,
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
            {
                provide: AuthSocialGithubService,
                useValue: doubles.authSocialGithubService,
            },
            {
                provide: AuthSocialGoogleService,
                useValue: doubles.authSocialGoogleService,
            },
        ],
    }).compile();

    return module.get(AuthSocialService);
}

export function stubGoogleIdTokenPayload(
    verifyIdToken: Mock,
    payload: TokenPayload | undefined
): void {
    verifyIdToken.mockResolvedValue({
        getPayload: vi.fn().mockReturnValue(payload),
    });
}

export async function createAuthSocialGoogleService(
    overrides: Record<string, string | number | null>,
    httpClient: MockProxy<HttpClient>
): Promise<AuthSocialGoogleService> {
    const configService = buildConfigService({
        ...TestUnitKitConfigValues,
        ...AuthSocialConfigDefaults,
        ...overrides,
    });

    const module = await Test.createTestingModule({
        providers: [
            AuthSocialGoogleService,
            HelperHashService,
            { provide: ConfigService, useValue: configService },
            { provide: HttpClient, useValue: httpClient },
        ],
    }).compile();

    return module.get(AuthSocialGoogleService);
}

export function buildHttpClientResponse(
    status: number,
    data: unknown,
    headers: Record<string, string> = {}
): HttpResponse {
    return {
        status,
        statusText: '',
        ok: status >= 200 && status < 300,
        headers: new Headers(headers),
        data,
        url: '',
        request: {} as HttpResponse['request'],
    };
}

export function stubGithubReads(
    httpClient: MockProxy<HttpClient>,
    userResponse: HttpResponse,
    emailsResponse: HttpResponse
): void {
    httpClient.get.mockImplementation((async (url: string) =>
        url === EnumAuthSocialUrl.githubUser
            ? userResponse
            : emailsResponse) as never);
}

export function stubGithubReadRejection(
    httpClient: MockProxy<HttpClient>,
    rejectedUrl: string,
    error: Error
): void {
    httpClient.get.mockImplementation((async (url: string) => {
        if (url === rejectedUrl) {
            throw error;
        }

        return url === EnumAuthSocialUrl.githubUser
            ? buildHttpClientResponse(200, { id: 583231 })
            : buildHttpClientResponse(200, [
                  {
                      email: 'jane@example.com',
                      primary: true,
                      verified: true,
                  },
              ]);
    }) as never);
}

export async function createAuthSocialGithubService(
    overrides: Record<string, string | number | null>,
    httpClient: MockProxy<HttpClient>
): Promise<AuthSocialGithubService> {
    const configService = buildConfigService({
        ...AuthSocialConfigDefaults,
        ...overrides,
    });

    const module = await Test.createTestingModule({
        providers: [
            AuthSocialGithubService,
            HelperStringService,
            { provide: ConfigService, useValue: configService },
            { provide: HttpClient, useValue: httpClient },
        ],
    }).compile();

    return module.get(AuthSocialGithubService);
}
