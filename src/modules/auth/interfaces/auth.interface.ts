import {
    EnumRoleType,
    EnumUserLoginFrom,
    EnumUserLoginWith,
    EnumUserSocialProvider,
} from '@generated/prisma-client/client';

export interface IAuthToken {
    tokenType: string;
    roleType: EnumRoleType;
    expiresInSeconds: number;
    accessToken: string;
    refreshToken: string;
}

export interface IAuthPassword {
    passwordHash: string;
    passwordExpired: Date | null;
    passwordCreated: Date;
    passwordPeriodExpired: Date;
}

export interface IAuthPasswordTemporary extends IAuthPassword {
    passwordExpired: Date;
}

export interface IAuthPasswordOptions {
    temporary: true;
}

export interface IAuthJwtAccessTokenPayload {
    loginAt: Date;
    loginFrom: EnumUserLoginFrom;
    loginWith: EnumUserLoginWith;
    username: string;
    userId: string;
    sessionId: string;
    deviceOwnershipId: string;
    roleId: string;

    jti?: string;
    iat?: number;
    nbf?: number;
    exp?: number;
    aud?: string;
    iss?: string;
    sub?: string;
}

export type IAuthJwtRefreshTokenPayload = Omit<
    IAuthJwtAccessTokenPayload,
    'type' | 'roleId' | 'username' | 'verification'
>;

export type IAuthJwtPayloadIdentified<
    T extends { sub?: string; jti?: string },
> = T & { sub: string; jti: string };

export interface IAuthJwtAccessContext {
    userId: string;
    sessionId: string;
    deviceOwnershipId: string;
    loginWith: EnumUserLoginWith;
}

export interface IAuthJwtRefreshContext extends IAuthJwtAccessContext {
    token: string;
}

export interface IAuthSocialContext {
    email: string;
    emailVerified: boolean;
    subject: string;
    token: string | null;
    tokenClientId: string;
}

export interface IAuthSocialProviderToken {
    access_token?: string;
    id_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
}

export interface IAuthSocialGithubToken {
    access_token?: string;
    error?: string;
    error_description?: string;
}

export interface IAuthSocialGithubUser {
    id?: number;
}

export interface IAuthSocialGithubEmail {
    email: string;
    primary: boolean;
    verified: boolean;
}

export interface IAuthSocialVerified {
    subject: string;
    email: string;
    emailVerified: boolean;
    token: string | null;
    tokenClientId: string;
}

export interface IAuthSocialAdapter {
    revoke(tokenClientId: string, token: string): Promise<void>;
}

export type IAuthSocialAdapters = Record<
    EnumUserSocialProvider,
    IAuthSocialAdapter
>;

export interface IAuthSocialNonce {
    nonce: string;
    expiredAt: Date;
}

export interface IAuthAccessTokenGenerate {
    tokens: IAuthToken;
    jti: string;
    sessionId: string;
}

export interface IAuthLoginIdentifiers {
    sessionId: string;
    jti: string;
}

export interface IAuthTokenSignInput extends IAuthLoginIdentifiers {
    deviceOwnershipId: string;
    loginAt: Date;
}
