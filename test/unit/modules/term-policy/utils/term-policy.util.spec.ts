import { createTermPolicyUtilModule } from '@test/unit/helpers/test.unit.term-policy.helper';
import { EnumStorageConfirmStatus } from '@common/storage/enums/storage.enum';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { EnumTermPolicyType } from '@generated/prisma-client/client';
import { TermPolicyContentInvalidException } from '@modules/term-policy/exceptions/term-policy.content-invalid.exception';
import type { ITermPolicyContentCheck } from '@modules/term-policy/interfaces/term-policy.interface';
import { TermPolicyUtil } from '@modules/term-policy/utils/term-policy.util';

describe('TermPolicyUtil', () => {
    let util: TermPolicyUtil;

    const accepted: ITermPolicyContentCheck = {
        language: EnumMessageLanguage.en,
        key: 'term-policies/privacy/1/en/asset.hbs',
        confirm: {
            status: EnumStorageConfirmStatus.confirmed,
            asset: {
                key: 'term-policies/privacy/1/en/asset.hbs',
                size: 10,
                disk: EnumStorageDisk.private,
                contentType: 'text/x-handlebars-template',
                etag: null,
            },
            body: null,
        },
    };

    beforeEach(async () => {
        const module = await createTermPolicyUtilModule(
            'term-policies/{type}/{version}'
        );

        util = module.get(TermPolicyUtil);
    });

    describe('isContentSizeAllowed', () => {
        it('returns false for an empty object', () => {
            expect(util.isContentSizeAllowed(0)).toBe(false);
        });

        it('returns true at the configured maximum', () => {
            expect(util.isContentSizeAllowed(4096)).toBe(true);
        });

        it('returns false above the configured maximum', () => {
            expect(util.isContentSizeAllowed(4097)).toBe(false);
        });
    });

    describe('isContentRefused', () => {
        it('returns false for a confirmed object', () => {
            expect(util.isContentRefused(accepted)).toBe(false);
        });

        it.each([
            EnumStorageConfirmStatus.missing,
            EnumStorageConfirmStatus.empty,
            EnumStorageConfirmStatus.tooLarge,
            EnumStorageConfirmStatus.invalidContent,
        ] as const)('returns true for a %s object', status => {
            expect(
                util.isContentRefused({ ...accepted, confirm: { status } })
            ).toBe(true);
        });
    });

    describe('hasRefusedContent', () => {
        it('returns false when every check is confirmed', () => {
            expect(util.hasRefusedContent([accepted, accepted])).toBe(false);
        });

        it('returns false for no check', () => {
            expect(util.hasRefusedContent([])).toBe(false);
        });

        it('returns true when one object is refused', () => {
            expect(
                util.hasRefusedContent([
                    accepted,
                    {
                        ...accepted,
                        confirm: { status: EnumStorageConfirmStatus.tooLarge },
                    },
                ])
            ).toBe(true);
        });
    });

    describe('isContentKeyInPath', () => {
        it('returns true when the key sits under the path of the type and version', () => {
            const result = util.isContentKeyInPath(
                EnumTermPolicyType.privacy,
                1,
                EnumMessageLanguage.en,
                'term-policies/privacy/1/en/asset.hbs'
            );

            expect(result).toBe(true);
        });

        it('returns false when the key sits under another path', () => {
            const result = util.isContentKeyInPath(
                EnumTermPolicyType.privacy,
                1,
                EnumMessageLanguage.en,
                'term-policies/privacy/2/en/asset.hbs'
            );

            expect(result).toBe(false);
        });

        it('returns false when the key only shares the path as a prefix of a segment', () => {
            const result = util.isContentKeyInPath(
                EnumTermPolicyType.privacy,
                1,
                EnumMessageLanguage.en,
                'term-policies/privacy/10/en/asset.hbs'
            );

            expect(result).toBe(false);
        });

        it("returns false for a key ending in the path's slash", () => {
            const result = util.isContentKeyInPath(
                EnumTermPolicyType.privacy,
                1,
                EnumMessageLanguage.en,
                'term-policies/privacy/1/'
            );

            expect(result).toBe(false);
        });

        it('returns false for a key from another language', () => {
            const result = util.isContentKeyInPath(
                EnumTermPolicyType.privacy,
                1,
                EnumMessageLanguage.en,
                'term-policies/privacy/1/fr/asset.hbs'
            );

            expect(result).toBe(false);
        });

        it('returns false for a key equal to its prefix', () => {
            const result = util.isContentKeyInPath(
                EnumTermPolicyType.privacy,
                1,
                EnumMessageLanguage.en,
                'term-policies/privacy/1/en/'
            );

            expect(result).toBe(false);
        });

        it('returns true for a filename under the path', () => {
            const result = util.isContentKeyInPath(
                EnumTermPolicyType.privacy,
                1,
                EnumMessageLanguage.en,
                'term-policies/privacy/1/en/a'
            );

            expect(result).toBe(true);
        });
    });

    describe('getContentScopePrefix', () => {
        it('scopes direct uploads to the type, version, and language', () => {
            expect(
                util.getContentScopePrefix(
                    EnumTermPolicyType.privacy,
                    1,
                    EnumMessageLanguage.en
                )
            ).toBe('term-policies/privacy/1/en/');
        });

        it('strips the leading slash of the path', async () => {
            const module = await createTermPolicyUtilModule(
                '/term-policies/{type}/{version}'
            );
            const slashed = module.get(TermPolicyUtil);

            expect(
                slashed.getContentScopePrefix(
                    EnumTermPolicyType.privacy,
                    1,
                    EnumMessageLanguage.en
                )
            ).toBe('term-policies/privacy/1/en/');
        });
    });

    describe('toContents', () => {
        const stored = {
            language: EnumMessageLanguage.en,
            key: 'term/en.pdf',
            size: 10,
            disk: EnumStorageDisk.public,
            contentType: 'application/pdf',
            etag: null,
        };

        it('returns the contents typed when every language is known', () => {
            const result = util.toContents([stored]);

            expect(result).toEqual([stored]);
        });

        it('returns TermPolicyContentInvalidException for an unknown language', () => {
            const result = util.toContents([{ ...stored, language: 'xx' }]);

            expect(result).toBeInstanceOf(TermPolicyContentInvalidException);
        });
    });

    describe('mapActivityLogMetadata', () => {
        it('maps the term policy identity and timestamp', () => {
            const termPolicy = {
                id: 'term-policy-1',
                type: EnumTermPolicyType.privacy,
                version: 1,
            };
            const timestamp = new Date('2026-01-01T00:00:00.000Z');

            const result = util.mapActivityLogMetadata(termPolicy, timestamp);

            expect(result).toEqual({
                termPolicyId: 'term-policy-1',
                termPolicyType: EnumTermPolicyType.privacy,
                termPolicyVersion: 1,
                timestamp,
            });
        });
    });

    describe('getPath', () => {
        it('fills the upload content path with type and version', () => {
            const result = util['getPath'](EnumTermPolicyType.privacy, 1);

            expect(result).toBe('term-policies/privacy/1');
        });
    });
});
