import { EnumAppEnvironment } from '@app/enums/app.enum';
import { Prisma } from '@generated/prisma-client/client';
import {
    EnumFeatureFlagKey,
    EnumFeatureFlagMetadataKey,
} from '@modules/feature-flag/enums/feature-flag.enum';
import type { IMigrationEnvironmentData } from '@migration/interfaces/migration.interface';

const FeatureFlagData: Prisma.FeatureFlagCreateInput[] = [
    {
        key: EnumFeatureFlagKey.loginWithGoogle,
        description: 'Enable login with Google',
        isEnable: true,
        rolloutPercent: 100,
        metadata: {
            [EnumFeatureFlagMetadataKey.signUpAllowed]: true,
        },
    },
    {
        key: EnumFeatureFlagKey.loginWithGithub,
        description: 'Enable login with GitHub',
        isEnable: true,
        rolloutPercent: 100,
        metadata: {
            [EnumFeatureFlagMetadataKey.signUpAllowed]: true,
        },
    },
    {
        key: EnumFeatureFlagKey.loginWithCredential,
        description: 'Enable login with Credential',
        rolloutPercent: 100,
        isEnable: true,
        metadata: {
            [EnumFeatureFlagMetadataKey.passwordMaxAttempts]: 5,
            [EnumFeatureFlagMetadataKey.passwordLockDurationInMinutes]: 15,
        },
    },
    {
        key: EnumFeatureFlagKey.loginWithPasskey,
        description: 'Enable login with passkey',
        rolloutPercent: 100,
        isEnable: true,
    },
    {
        key: EnumFeatureFlagKey.mfa,
        description: 'Enable multi-factor authentication, per method',
        rolloutPercent: 100,
        isEnable: true,
        metadata: {
            [EnumFeatureFlagMetadataKey.totpAllowed]: true,
            [EnumFeatureFlagMetadataKey.passkeyAllowed]: true,
            [EnumFeatureFlagMetadataKey.passkeyMaxPerUser]: 10,
            [EnumFeatureFlagMetadataKey.mfaMaxAttempts]: 5,
            [EnumFeatureFlagMetadataKey.mfaLockDurationInMinutes]: 15,
        },
    },
    {
        key: EnumFeatureFlagKey.signUp,
        description: 'Enable user sign up',
        rolloutPercent: 100,
        isEnable: true,
    },
    {
        key: EnumFeatureFlagKey.changePassword,
        description: 'Enable change password feature',
        rolloutPercent: 100,
        isEnable: true,
        metadata: {
            [EnumFeatureFlagMetadataKey.forgotAllowed]: true,
        },
    },
    {
        key: EnumFeatureFlagKey.workspace,
        description:
            'Enable the workspace and project router surface, including invitation and join request',
        rolloutPercent: 100,
        isEnable: true,
        metadata: {
            [EnumFeatureFlagMetadataKey.invitationAllowed]: true,
            [EnumFeatureFlagMetadataKey.joinRequestAllowed]: true,
            [EnumFeatureFlagMetadataKey.maxWorkspacesPerUser]: 10,
            [EnumFeatureFlagMetadataKey.inviteExpiresInDays]: 7,
            [EnumFeatureFlagMetadataKey.joinRequestExpiresInDays]: 7,
        },
    },
    {
        key: EnumFeatureFlagKey.mobileNumber,
        description: 'Enable the user mobile number routes',
        rolloutPercent: 100,
        isEnable: true,
        metadata: {
            [EnumFeatureFlagMetadataKey.mobileNumberMaxPerUser]: 3,
        },
    },
];

export const MigrationFeatureFlagData: IMigrationEnvironmentData<
    Prisma.FeatureFlagCreateInput[]
> = {
    [EnumAppEnvironment.local]: FeatureFlagData,
    [EnumAppEnvironment.development]: FeatureFlagData,
    [EnumAppEnvironment.staging]: FeatureFlagData,
    [EnumAppEnvironment.production]: FeatureFlagData,
};
