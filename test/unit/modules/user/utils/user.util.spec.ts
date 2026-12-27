import type { MockProxy } from 'vitest-mock-extended';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import {
    EnumRoleType,
    EnumUserSignUpFrom,
    EnumUserSignUpWith,
    EnumUserStatus,
} from '@generated/prisma-client/client';
import type { User } from '@generated/prisma-client/client';
import type {
    IUser,
    IUserMobileNumber,
    IUserProfile,
} from '@modules/user/interfaces/user.interface';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { UserUtil } from '@modules/user/utils/user.util';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { TestUnitKitConfigValues } from '@test/unit/helpers/test.unit.kit.helper';

describe('UserUtil', () => {
    let configService: MockProxy<ConfigService>;

    let util: UserUtil;

    const user: User = {
        id: 'user-marigold',
        name: 'Marigold Finch',
        username: 'marigoldFinch',
        isVerified: true,
        verifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        email: 'marigold@example.com',
        roleId: 'role-marigold',
        password: 'hashed-password',
        passwordExpired: new Date('2026-06-01T00:00:00.000Z'),
        passwordCreated: new Date('2026-01-01T00:00:00.000Z'),
        passwordAttempt: 0,
        passwordLockedUntil: null,
        signUpAt: new Date('2026-01-01T00:00:00.000Z'),
        signUpFrom: EnumUserSignUpFrom.website,
        signUpWith: EnumUserSignUpWith.credential,
        status: EnumUserStatus.active,
        gender: null,
        countryId: 'country-marigold',
        lastLoginAt: null,
        lastIpAddress: null,
        lastLoginFrom: null,
        lastLoginWith: null,
        lastWorkspaceId: null,
        lastWorkspaceChangedAt: null,
        photo: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-02-01T00:00:00.000Z'),
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
    };

    const iUser: IUser = {
        ...user,
        role: {
            id: 'role-marigold',
            name: 'user',
            description: null,
            type: EnumRoleType.user,
            isImmutable: false,
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
            createdBy: null,
            updatedAt: new Date('2026-01-01T00:00:00.000Z'),
            updatedBy: null,
            policies: [],
        },
    };

    const country = {
        id: 'country-marigold',
        name: 'Marigold Coast',
        alpha2Code: 'MG',
        alpha3Code: 'MGC',
        phoneCode: ['+62'],
        continent: 'Atlantis',
        timezone: 'UTC',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
    };

    const mobileNumber: IUserMobileNumber = {
        id: 'mobile-marigold',
        userId: 'user-marigold',
        countryId: 'country-marigold',
        phoneCode: '+62',
        number: '+6281234567890',
        isVerified: true,
        verifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
        country,
    };

    beforeEach(async () => {
        configService = buildConfigService({
            ...TestUnitKitConfigValues,
            'message.availableLanguages': ['en'],
        });

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserUtil,
                { provide: ConfigService, useValue: configService },
                HelperDateService,
                HelperStringService,
            ],
        }).compile();
        util = module.get(UserUtil);
    });

    describe('toCensoredMobileNumber', () => {
        it('censors the number and keeps every other field', () => {
            expect(util.toCensoredMobileNumber(mobileNumber)).toEqual({
                ...mobileNumber,
                number: '+628********90',
            });
        });
    });

    describe('toCensoredProfile', () => {
        it('censors the email and each mobile number and keeps every other field', () => {
            const profile: IUserProfile = {
                ...iUser,
                email: 'marigold.finch@example.com',
                country,
                mobileNumbers: [mobileNumber],
            };

            expect(util.toCensoredProfile(profile)).toEqual({
                ...profile,
                email: 'mari********ch@e**********',
                mobileNumbers: [{ ...mobileNumber, number: '+628********90' }],
            });
        });
    });

    describe('isInsideResendWindow', () => {
        beforeAll(() => {
            vi.useFakeTimers();
        });

        afterAll(() => {
            vi.useRealTimers();
        });

        const lastCreatedAt = new Date('2026-03-01T00:00:00.000Z');

        it('returns true one minute after the last request with a five-minute window', () => {
            vi.setSystemTime(new Date('2026-03-01T00:01:00.000Z'));

            expect(util.isInsideResendWindow(lastCreatedAt, 5)).toBe(true);
        });

        it('returns false at the exact end of the window', () => {
            vi.setSystemTime(new Date('2026-03-01T00:05:00.000Z'));

            expect(util.isInsideResendWindow(lastCreatedAt, 5)).toBe(false);
        });

        it('returns false once the window has passed', () => {
            vi.setSystemTime(new Date('2026-03-01T00:06:00.000Z'));

            expect(util.isInsideResendWindow(lastCreatedAt, 5)).toBe(false);
        });
    });

    describe('isPasswordExpired', () => {
        beforeAll(() => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        });

        afterAll(() => {
            vi.useRealTimers();
        });

        it('returns false when no expiry is set', () => {
            expect(util.isPasswordExpired(null)).toBe(false);
        });

        it('returns true when the expiry date has passed', () => {
            expect(
                util.isPasswordExpired(new Date('2025-12-01T00:00:00.000Z'))
            ).toBe(true);
        });

        it('returns false when the expiry date has not passed', () => {
            expect(
                util.isPasswordExpired(new Date('2026-02-01T00:00:00.000Z'))
            ).toBe(false);
        });
    });

    describe('normalizeEmail', () => {
        it('trims and lowercases the email', () => {
            expect(util.normalizeEmail('  Ada@Mail.COM ')).toBe('ada@mail.com');
        });
    });

    describe('hasBadWord', () => {
        it('returns true when the text contains a bad word', () => {
            expect(util.hasBadWord('damn')).toBe(true);
        });

        it('returns false when the text contains no bad word', () => {
            expect(util.hasBadWord('innocent')).toBe(false);
        });

        it.each([
            'hassan',
            'cassandra',
            'classic_dave',
            'analyst01',
            'titan',
            'document_guy',
            'john@essex.ac.uk',
        ])('returns false for %s, a bad word glued inside a token', value => {
            expect(util.hasBadWord(value)).toBe(false);
        });

        it.each(['damn_user', 'damn-user', 'user.damn', 'user1damn2'])(
            'returns true for %s, a bad word between separators',
            value => {
                expect(util.hasBadWord(value)).toBe(true);
            }
        );
    });

    describe('isUnverified', () => {
        it('returns false for a verified user', () => {
            expect(util.isUnverified(iUser)).toBe(false);
        });

        it('returns true for an unverified user', () => {
            expect(util.isUnverified({ ...iUser, isVerified: false })).toBe(
                true
            );
        });
    });

    describe('isPasswordLocked', () => {
        beforeAll(() => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
        });

        afterAll(() => {
            vi.useRealTimers();
        });

        it('returns false when no lock is set', () => {
            expect(util.isPasswordLocked(iUser)).toBe(false);
        });

        it.each([
            ['2026-02-28T23:50:00.000Z', false],
            ['2026-03-01T00:00:00.000Z', false],
            ['2026-03-01T00:10:00.000Z', true],
        ])('returns for a lock ending at %s: %s', (lockedUntil, expected) => {
            expect(
                util.isPasswordLocked({
                    ...iUser,
                    passwordLockedUntil: new Date(lockedUntil),
                })
            ).toBe(expected);
        });
    });

    describe('mapActivityLogActorMetadata', () => {
        it('uses updatedAt as the timestamp', () => {
            expect(util.mapActivityLogActorMetadata(user)).toEqual({
                targetUserId: user.id,
                targetUsername: user.username,
                timestamp: user.updatedAt,
            });
        });
    });

    describe('mapActivityLogTargetMetadata', () => {
        it('uses updatedAt as the timestamp', () => {
            expect(
                util.mapActivityLogTargetMetadata(user, 'actor-marigold')
            ).toEqual({
                actorUserId: 'actor-marigold',
                timestamp: user.updatedAt,
            });
        });
    });

    describe('getDisplayName', () => {
        it('returns the name when it is set', () => {
            expect(
                util.getDisplayName({ name: 'Bramble', username: 'bramble' })
            ).toBe('Bramble');
        });

        it('returns the username when the name is null', () => {
            expect(
                util.getDisplayName({ name: null, username: 'bramble' })
            ).toBe('bramble');
        });
    });
});
