import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import type {
    IMfaAttemptFailure,
    IMfaReauthenticationResult,
} from '@modules/mfa/interfaces/mfa.interface';
import type {
    IUser,
    IUserForgotPassword,
    IUserImport,
    IUserImportEncrypted,
    IUserPasswordAttemptLimit,
    IUserReauthenticationPasswordResult,
} from '@modules/user/interfaces/user.interface';
import { EnumDevicePlatform } from '@generated/prisma-client/client';
import type {
    EnumPasswordHistoryType,
    PasswordHistory,
} from '@generated/prisma-client/client';
import type { IDeviceLoginUpsert } from '@modules/device/interfaces/device.interface';
import type { AppBaseException } from '@app/exceptions/app.base.exception';
import type { UserImportService } from '@modules/user/services/user.import.service';
import type { MockProxy } from 'vitest-mock-extended';
import { HelperEncryptionService } from '@common/helper/services/helper.encryption.service';
import { EnumUserEncryptionPurpose } from '@modules/user/enums/user.enum';
import {
    TestUnitKitConfigValues,
    TestUnitKitEncryptionSecret,
} from '@test/unit/helpers/test.unit.kit.helper';

export const TestUnitUserConfigValues: Record<string, unknown> = {
    ...TestUnitKitConfigValues,
    'message.availableLanguages': ['en'],
    'frontend.baseUrl': 'https://example.com',
    'verification.reference.prefix': 'VRF',
    'verification.reference.length': 8,
    'verification.expiresInMinutes': 15,
    'verification.tokenLength': 32,
    'verification.resendInMinutes': 5,
    'verification.linkPattern': '{frontendBaseUrl}/verify-email?token={token}',
    'workspace.personalNamePattern': "{username}'s Workspace",
    'workspace.slugPrefix': 'w-',
    'workspace.slugMaxLength': 30,
    'workspace.slugMaxAttempts': 3,
    'auth.password.temporaryExpiresInMs': 3600000,
    'auth.password.periodInDays': 90,
    'auth.password.temporaryLength': 14,
    'auth.jwt.jtiLength': 16,
};

export const TestUnitReauthenticationPasswordLimit: IUserPasswordAttemptLimit =
    {
        maxAttempts: 5,
        lockedUntil: new Date('2026-03-01T00:15:00.000Z'),
    };

export const TestUnitReauthenticationPasswordPassed: IUserReauthenticationPasswordResult =
    { isPasswordChecked: true, limit: null };

export const TestUnitReauthenticationMfaOff: IMfaReauthenticationResult = {
    isEnabled: false,
    check: null,
    failure: null,
    passkeyChallengeToken: null,
};

export const TestUnitReauthenticationMfaFailure: IMfaAttemptFailure = {
    method: EnumMfaMethod.totp,
    maxAttempts: 5,
    lockedUntil: new Date('2026-03-01T00:15:00.000Z'),
};

export enum EnumTestUnitImportRefusalStep {
    confirmed = 'confirmed',
    rows = 'rows',
    emails = 'emails',
    usernames = 'usernames',
}

export function stubImportRefusal(
    userImportService: MockProxy<UserImportService>,
    step: EnumTestUnitImportRefusalStep,
    error: AppBaseException
): void {
    switch (step) {
        case EnumTestUnitImportRefusalStep.confirmed:
            userImportService.assertImportConfirmedByAdmin.mockImplementation(
                () => {
                    throw error;
                }
            );
            break;
        case EnumTestUnitImportRefusalStep.rows:
            userImportService.readImportRowsByAdmin.mockRejectedValue(error);
            break;
        case EnumTestUnitImportRefusalStep.emails:
            userImportService.assertEmailsAvailable.mockImplementation(() => {
                throw error;
            });
            break;
        case EnumTestUnitImportRefusalStep.usernames:
            userImportService.assertImportByAdminRows.mockImplementation(() => {
                throw error;
            });
            break;
    }
}

export function buildDeviceLoginUpsert(
    userId: string,
    isNewDevice: boolean,
    otherOwnershipIds: string[]
): IDeviceLoginUpsert {
    const date = new Date('2026-03-01T00:00:00.000Z');

    return {
        device: {
            id: 'device-one',
            fingerprint: 'device-bramble',
            name: null,
            platform: EnumDevicePlatform.web,
            lastActiveAt: date,
            createdAt: date,
            createdBy: userId,
            updatedAt: date,
            updatedBy: null,
        },
        deviceOwnership: {
            id: 'ownership-one',
            deviceId: 'device-one',
            userId,
            revokedAt: null,
            isRevoked: false,
            revokedById: null,
            lastActiveAt: date,
            notificationToken: null,
            notificationProvider: null,
            createdAt: date,
            createdBy: userId,
            updatedAt: date,
            updatedBy: null,
        },
        isNewDevice,
        otherOwnershipIds,
    };
}

export function buildUserForgotPassword(
    id: string,
    user: IUser
): IUserForgotPassword {
    const date = new Date('2026-01-01T00:00:00.000Z');

    return {
        id,
        userId: user.id,
        to: user.email,
        token: 'hashed-token',
        expiredAt: new Date('2099-01-01T00:00:00.000Z'),
        resetAt: null,
        isUsed: false,
        reference: 'FGT-reference',
        createdAt: date,
        createdBy: null,
        updatedAt: date,
        updatedBy: null,
        user: {
            id: user.id,
            email: user.email,
            username: user.username,
            name: user.name,
        },
    };
}

export function buildPasswordHistory(
    id: string,
    userId: string,
    type: EnumPasswordHistoryType
): PasswordHistory {
    const date = new Date('2026-01-01T00:00:00.000Z');

    return {
        id,
        userId,
        password: 'hashed-password',
        type,
        expiredAt: new Date('2026-04-01T00:00:00.000Z'),
        createdAt: date,
        createdBy: userId,
    };
}

export function buildSealedImportRows(
    rows: IUserImport[],
    actorUserId: string
): IUserImportEncrypted[] {
    const helperEncryptionService = new HelperEncryptionService();
    const sealed: IUserImportEncrypted[] = [];
    for (const { email, ...row } of rows) {
        sealed.push({
            ...row,
            encryptedEmail: helperEncryptionService.aes256Encrypt(
                email,
                TestUnitKitEncryptionSecret,
                EnumUserEncryptionPurpose.import,
                actorUserId
            ),
        });
    }

    return sealed;
}
