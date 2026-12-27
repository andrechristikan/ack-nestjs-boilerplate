import { EnumRoleType } from '@generated/prisma-client/client';
import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import { UserLoginResponseSchema } from '@modules/user/dtos/response/user.login.response.dto';

describe('UserLoginResponseSchema', () => {
    const lastWorkspaceChangedAt = new Date('2026-01-01T00:00:00.000Z');

    const tokens = {
        tokenType: 'Bearer',
        roleType: EnumRoleType.user,
        expiresInSeconds: 3600,
        accessToken: 'access-token-value',
        refreshToken: 'refresh-token-value',
    };

    const mfa = {
        challengeToken: '2b5b8933f0a44a94b3e1a96f8d2e2f21',
        expiresInMs: 300000,
        methods: [EnumMfaMethod.totp],
        passkeyOptions: null,
    };

    const row = {
        isMfaRequired: false,
        lastWorkspaceId: 'workspace-1',
        lastWorkspaceChangedAt,
        tokens,
        mfa,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = UserLoginResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses a row with no tokens and no mfa', () => {
        const { tokens: _tokens, mfa: _mfa, ...rest } = row;

        const result = UserLoginResponseSchema.parse(rest);

        expect(result).toEqual(rest);
    });

    it('parses a null lastWorkspaceId and lastWorkspaceChangedAt', () => {
        const nullRow = {
            ...row,
            lastWorkspaceId: null,
            lastWorkspaceChangedAt: null,
        };

        const result = UserLoginResponseSchema.parse(nullRow);

        expect(result).toEqual(nullRow);
    });

    it('strips an undeclared key', () => {
        const result = UserLoginResponseSchema.parse({
            ...row,
            email: 'john.doe@example.com',
        });

        expect(result).toEqual(row);
    });

    it('strips the stale expiresIn key inside tokens', () => {
        const result = UserLoginResponseSchema.parse({
            ...row,
            tokens: { ...tokens, expiresIn: 3600 },
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        const { shape } = UserLoginResponseSchema;

        expect(shape.isMfaRequired.meta()).toEqual({
            description:
                'Indicates whether an additional MFA verification step is required',
            example: false,
        });
        expect(shape.lastWorkspaceId.meta()).toEqual({
            description:
                'Id of the workspace the user last switched to; null when never set',
            example: expect.any(String),
        });
        expect(shape.lastWorkspaceChangedAt.meta()).toEqual({
            description:
                'When lastWorkspaceId last changed; null when never set',
            example: expect.any(Date),
        });
        expect(shape.tokens.meta()).toEqual({
            description:
                'Provides access and refresh tokens upon successful login',
        });
        expect(shape.mfa.meta()).toEqual({
            description:
                'Provides details for completing the MFA verification step',
        });
    });
});
