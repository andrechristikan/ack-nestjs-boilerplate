import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import { UserAddMobileNumberRequestSchema } from '@modules/user/dtos/request/user.add-mobile-number.request.dto';

describe('UserAddMobileNumberRequestSchema', () => {
    const payload = {
        countryId: '507f1f77bcf86cd799439012',
        number: '81234567890',
        phoneCode: '62',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = UserAddMobileNumberRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses the reauthentication fields beside the number', () => {
        const full = {
            ...payload,
            password: 'Current-pass1',
            method: EnumMfaMethod.totp,
            code: '654321',
            backupCode: 'ABCD1234EF',
            otp: '123456',
        };

        const result = UserAddMobileNumberRequestSchema.parse(full);

        expect(result).toEqual(full);
    });

    it('rejects a number shorter than 8 characters', () => {
        const result = UserAddMobileNumberRequestSchema.safeParse({
            ...payload,
            number: '123',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['number'], code: 'too_small' }),
        ]);
    });

    it('rejects a number with a non-digit character', () => {
        const result = UserAddMobileNumberRequestSchema.safeParse({
            ...payload,
            number: 'abcdefgh',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['number'],
                code: 'invalid_format',
            }),
        ]);
    });

    it('rejects a phone code with a non-digit character', () => {
        const result = UserAddMobileNumberRequestSchema.safeParse({
            ...payload,
            phoneCode: '+62',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['phoneCode'],
                code: 'invalid_format',
            }),
        ]);
    });

    it('trims the number and the phone code', () => {
        const result = UserAddMobileNumberRequestSchema.parse({
            ...payload,
            number: `  ${payload.number}  `,
            phoneCode: `  ${payload.phoneCode}  `,
        });

        expect(result).toEqual(payload);
    });

    it('rejects a blank number and a blank phone code', () => {
        const result = UserAddMobileNumberRequestSchema.safeParse({
            ...payload,
            number: ' '.repeat(8),
            phoneCode: ' ',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['number'], code: 'too_small' }),
            expect.objectContaining({
                path: ['number'],
                code: 'invalid_format',
            }),
            expect.objectContaining({ path: ['phoneCode'], code: 'too_small' }),
            expect.objectContaining({
                path: ['phoneCode'],
                code: 'invalid_format',
            }),
        ]);
    });

    it('rejects an empty password', () => {
        const result = UserAddMobileNumberRequestSchema.safeParse({
            ...payload,
            password: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['password'], code: 'too_small' }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = UserAddMobileNumberRequestSchema.safeParse({
            ...payload,
            username: 'johnSmith123',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(UserAddMobileNumberRequestSchema.shape.countryId.meta()).toEqual(
            {
                description: 'Identifier of the user country',
                example: expect.any(String),
            }
        );
        expect(
            UserAddMobileNumberRequestSchema.shape.code.unwrap().meta()
        ).toEqual({
            description:
                'digit code from authenticator app. required if method is "totp", at most 32 characters',
            example: '654321',
        });
        expect(
            UserAddMobileNumberRequestSchema.shape.backupCode.unwrap().meta()
        ).toEqual({
            description:
                'One-time backup code (will be consumed on success), at most 32 characters',
            example: 'ABCD1234EF',
        });
        expect(
            UserAddMobileNumberRequestSchema.shape.method.unwrap().meta()
        ).toEqual({
            description:
                'MFA method of the reauthentication, required while multi-factor authentication is on',
            example: 'totp',
        });
        expect(
            UserAddMobileNumberRequestSchema.shape.password.unwrap().meta()
        ).toEqual({
            description:
                'current string password, required when the account has one, at most 64 characters',
            example: 'Current-pass1',
        });
        expect(
            UserAddMobileNumberRequestSchema.shape.passkeyChallengeToken
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'challenge token of the passkey reauthentication options, sent with method passkey, at most 128 characters',
            example: 'c07c5f0d6d0c4c6db1f6a6d38f5ce8fa',
        });
        expect(
            UserAddMobileNumberRequestSchema.shape.passkeyResponse
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'assertion the browser returned for the passkey reauthentication options, sent with method passkey',
        });
        expect(
            UserAddMobileNumberRequestSchema.shape.otp.unwrap().meta()
        ).toEqual({
            description:
                'one-time code sent to the account email, required while multi-factor authentication is off, at most 32 characters',
            example: '123456',
        });
        expect(UserAddMobileNumberRequestSchema.shape.number.meta()).toEqual({
            description: 'Mobile number without the country phone code',
            example: expect.any(String),
        });
        expect(UserAddMobileNumberRequestSchema.shape.phoneCode.meta()).toEqual(
            {
                description: 'Country calling code of the mobile number',
                example: '62',
            }
        );
    });
});
