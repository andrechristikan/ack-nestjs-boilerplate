import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import {
    EnumActivityLogAction,
    EnumQueueName,
    EnumRoleType,
    EnumUserSignUpFrom,
    EnumUserSignUpWith,
    EnumUserStatus,
    EnumVerificationType,
} from '@generated/prisma-client/client';
import { UserDefaultStatus } from '@modules/user/constants/user.list.constant';
import { EnumFileStatusCodeError } from '@common/file/enums/file.status-code.enum';
import { FileExceedMaxDataImportException } from '@common/file/exceptions/file.exceed-max-data-import.exception';
import { DatabaseUnavailableException } from '@common/database/exceptions/database.unavailable.exception';
import { StorageUnavailableException } from '@common/storage/exceptions/storage.unavailable.exception';
import { UserImportKeyInvalidException } from '@modules/user/exceptions/user.import-key-invalid.exception';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { AuthPasswordService } from '@modules/auth/services/auth.password.service';
import { UserCreateContract } from '@modules/user/contracts/user.create.contract';
import type { IRole } from '@modules/role/interfaces/role.interface';
import { UserImportService } from '@modules/user/services/user.import.service';
import { UserCreateUtil } from '@modules/user/utils/user.create.util';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { EnumUserProcess } from '@modules/user/enums/user.enum';
import type {
    IUser,
    IUserCreateWithWorkspaceInput,
    IUserImportUsernameChecks,
} from '@modules/user/interfaces/user.interface';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { HelperHashService } from '@common/helper/services/helper.hash.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { TestUnitUserConfigValues } from '@test/unit/helpers/test.unit.user.helper';
import type { IUserCreateVerification } from '@modules/user/interfaces/user.create.interface';
import { UserRepository } from '@modules/user/repositories/user.repository';
import { UserUtil } from '@modules/user/utils/user.util';
import { UserVerificationUtil } from '@modules/user/utils/user.verification.util';
import {
    buildAuthJwtAccessContext,
    buildUser,
} from '@test/unit/helpers/test.unit.request.helper';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { EnumFileExtension } from '@common/file/enums/file.enum';
import { FileService } from '@common/file/services/file.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { EnumStorageConfirmStatus } from '@common/storage/enums/storage.enum';
import type {
    IStorageConfirmed,
    IStorageConfirmRefused,
    IStorageSignedUpload,
} from '@common/storage/interfaces/storage.interface';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { UserImportRequestSchema } from '@modules/user/dtos/request/user.import.request.dto';
import type { IUserDeleteImportEffect } from '@modules/user/interfaces/user.interface';
import { UserQueue } from '@modules/user/queues/user.queue';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';

describe('UserImportService', () => {
    const userRepository: MockProxy<UserRepository> = mock<UserRepository>();
    const authPasswordService: MockProxy<AuthPasswordService> =
        mock<AuthPasswordService>();
    const storageObjectService: MockProxy<StorageObjectService> =
        mock<StorageObjectService>();
    const fileService: MockProxy<FileService> = mock<FileService>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const userQueue: MockProxy<UserQueue> = mock<UserQueue>();

    const now = new Date('2026-03-01T00:00:00.000Z');
    const password = {
        passwordHash: 'hashed',
        passwordExpired: new Date('2026-03-01T01:00:00.000Z'),
        passwordCreated: now,
        passwordPeriodExpired: new Date('2026-05-30T00:00:00.000Z'),
    };
    let service: UserImportService;
    let databaseUtil: DatabaseUtil;
    let helperStringService: HelperStringService;

    const configValues: Record<string, unknown> = {
        ...TestUnitUserConfigValues,
        'user.default.role': 'user',
        'user.default.country': 'US',
        'user.maxDataExport': 2,
        'user.maxDataImport': 50,
        'user.importScopePrefixPattern':
            '{temporaryPath}/imports/users/{userId}/',
        'user.importMaxSizeInBytes': 2048,
        'user.importSignedUploadExpiresInMs': 120_000,
        'storage.temporaryPath': 'temporary',
    };
    const adminId = 'admin-thistle';
    const scopePrefix = `temporary/imports/users/${adminId}/`;
    const authContext = buildAuthJwtAccessContext(adminId);
    const tx: MockProxy<IDatabaseTransactionClient> =
        mock<IDatabaseTransactionClient>();

    const role: IRole = {
        id: 'role-thistle',
        type: EnumRoleType.user,
        isImmutable: false,
        name: 'user',
    };

    const baseUser: IUser = buildUser('user-thistle', 'thistle@example.com');

    beforeAll(() => {
        vi.useFakeTimers();
    });

    afterAll(() => {
        vi.useRealTimers();
    });

    beforeEach(async () => {
        vi.setSystemTime(now);

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserImportService,
                { provide: UserRepository, useValue: userRepository },
                UserUtil,
                UserCreateUtil,
                UserVerificationUtil,
                { provide: AuthPasswordService, useValue: authPasswordService },
                {
                    provide: StorageObjectService,
                    useValue: storageObjectService,
                },
                { provide: FileService, useValue: fileService },
                { provide: OutboxService, useValue: outboxService },
                { provide: UserQueue, useValue: userQueue },
                DatabaseUtil,
                HelperDateService,
                HelperStringService,
                HelperHashService,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(configValues),
                },
            ],
        }).compile();
        service = module.get(UserImportService);
        databaseUtil = module.get(DatabaseUtil);
        helperStringService = module.get(HelperStringService);
    });

    describe('generateImportPresignByAdmin', () => {
        const signed: IStorageSignedUpload = {
            key: `${scopePrefix}upload.csv`,
            url: 'https://storage.example.com/upload',
            method: 'PUT',
            headers: { 'content-type': 'text/csv' },
            expiresInMs: 120_000,
        };

        it('signs a csv on the private disk under the admin import scope', async () => {
            storageObjectService.createSignedUpload.mockResolvedValue(signed);

            await expect(
                service.generateImportPresignByAdmin(authContext, {
                    size: 1024,
                })
            ).resolves.toBe(signed);
            expect(
                storageObjectService.createSignedUpload
            ).toHaveBeenCalledWith(
                { disk: EnumStorageDisk.private, scopePrefix },
                {
                    extension: EnumFileExtension.csv,
                    size: 1024,
                    expiresInMs: 120_000,
                }
            );
        });

        it('throws the size refusal and signs nothing above the import cap', async () => {
            await expect(
                service.generateImportPresignByAdmin(authContext, {
                    size: 2049,
                })
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.importSizeExceeded,
            });
            expect(
                storageObjectService.createSignedUpload
            ).not.toHaveBeenCalled();
        });
    });

    describe('checkImportByAdmin', () => {
        const confirmed: IStorageConfirmed = {
            status: EnumStorageConfirmStatus.confirmed,
            asset: {
                disk: EnumStorageDisk.private,
                key: `${scopePrefix}upload.csv`,
                contentType: 'text/csv',
                size: 64,
                etag: null,
            },
            body: Buffer.from('email;username'),
        };

        it.each([
            ['another admin scope', 'temporary/imports/users/other/upload.csv'],
            ['the bare scope', scopePrefix],
            ['a sibling prefix', `temporary/imports/users/${adminId}x/a.csv`],
        ])(
            'throws the key refusal and confirms nothing for %s',
            async (_label, key) => {
                await expect(
                    service.checkImportByAdmin(authContext, { key })
                ).rejects.toMatchObject({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.importKeyInvalid,
                });
                expect(storageObjectService.confirm).not.toHaveBeenCalled();
            }
        );

        it('confirms the key as csv on the private disk under the import cap and returns the verdict', async () => {
            storageObjectService.confirm.mockResolvedValue(confirmed);

            await expect(
                service.checkImportByAdmin(authContext, {
                    key: confirmed.asset.key,
                })
            ).resolves.toBe(confirmed);
            expect(storageObjectService.confirm).toHaveBeenCalledWith(
                { disk: EnumStorageDisk.private, key: confirmed.asset.key },
                EnumFileExtension.csv,
                2048
            );
        });

        it('throws the key refusal for a missing file', async () => {
            storageObjectService.confirm.mockResolvedValue({
                status: EnumStorageConfirmStatus.missing,
            });

            await expect(
                service.checkImportByAdmin(authContext, {
                    key: confirmed.asset.key,
                })
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.importKeyInvalid,
            });
        });

        it.each<IStorageConfirmRefused['status']>([
            EnumStorageConfirmStatus.tooLarge,
            EnumStorageConfirmStatus.empty,
            EnumStorageConfirmStatus.invalidContent,
        ])('returns the %s verdict without throwing', async status => {
            storageObjectService.confirm.mockResolvedValue({ status });

            await expect(
                service.checkImportByAdmin(authContext, {
                    key: confirmed.asset.key,
                })
            ).resolves.toEqual({ status });
        });
    });

    describe('assertImportConfirmedByAdmin', () => {
        it('returns the confirmed verdict', () => {
            const confirmed: IStorageConfirmed = {
                status: EnumStorageConfirmStatus.confirmed,
                asset: {
                    disk: EnumStorageDisk.private,
                    key: `${scopePrefix}upload.csv`,
                    contentType: 'text/csv',
                    size: 64,
                    etag: null,
                },
                body: Buffer.from('email;username'),
            };

            expect(service.assertImportConfirmedByAdmin(confirmed)).toBe(
                confirmed
            );
        });

        it.each<[IStorageConfirmRefused['status'], EnumUserStatusCodeError]>([
            [
                EnumStorageConfirmStatus.missing,
                EnumUserStatusCodeError.importKeyInvalid,
            ],
            [
                EnumStorageConfirmStatus.empty,
                EnumUserStatusCodeError.importContentInvalid,
            ],
            [
                EnumStorageConfirmStatus.invalidContent,
                EnumUserStatusCodeError.importContentInvalid,
            ],
            [
                EnumStorageConfirmStatus.tooLarge,
                EnumUserStatusCodeError.importSizeExceeded,
            ],
        ])(
            'throws the import exception of the %s refusal',
            (status, statusCode) => {
                expect(() =>
                    service.assertImportConfirmedByAdmin({ status })
                ).toThrow(
                    expect.objectContaining({ module: 'user', statusCode })
                );
            }
        );
    });

    describe('isImportRefusal', () => {
        it.each([
            ['a user refusal', new UserImportKeyInvalidException(), true],
            ['a file refusal', new FileExceedMaxDataImportException(), true],
            ['a database outage', new DatabaseUnavailableException(), false],
            ['a storage outage', new StorageUnavailableException(), false],
            ['a foreign error', new Error('parser crashed'), false],
        ])('answers for %s', (_label, error, expected) => {
            expect(service.isImportRefusal(error)).toBe(expected);
        });
    });

    describe('readImportRowsByAdmin', () => {
        it('parses the body once and validates its rows against the import schema and the row cap', async () => {
            const parsed = [{ email: 'a@example.com', username: 'aaa' }];
            const validated = [
                {
                    email: 'a@example.com' as Lowercase<string>,
                    username: 'aaa',
                },
            ];
            fileService.readCsv.mockReturnValue(parsed);
            fileService.validateCsvRows.mockResolvedValue(validated);

            await expect(
                service.readImportRowsByAdmin(Buffer.from('email;username'))
            ).resolves.toBe(validated);
            expect(fileService.readCsv).toHaveBeenCalledWith('email;username');
            expect(fileService.validateCsvRows).toHaveBeenCalledWith(
                parsed,
                UserImportRequestSchema,
                50
            );
        });

        it('reads an absent body as an empty file', async () => {
            fileService.readCsv.mockReturnValue([]);
            fileService.validateCsvRows.mockResolvedValue([]);

            await service.readImportRowsByAdmin(null);

            expect(fileService.readCsv).toHaveBeenCalledWith('');
        });
    });

    describe('deleteRejectedImportInTx', () => {
        it('adds the delete effect of the refused csv on the given tx', async () => {
            const asset = {
                disk: EnumStorageDisk.private,
                key: `${scopePrefix}upload.csv`,
            };
            const effect: IUserDeleteImportEffect = {
                queue: EnumQueueName.user,
                name: EnumUserProcess.deleteImport,
                data: { userId: adminId, ...asset },
                priority: EnumQueuePriority.low,
                idempotencyKey: null,
            };
            userQueue.deleteImportEffect.mockReturnValue(effect);

            await service.deleteRejectedImportInTx(tx, authContext, asset);

            expect(userQueue.deleteImportEffect).toHaveBeenCalledWith(
                adminId,
                asset
            );
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, effect);
        });
    });

    describe('deleteImportObject', () => {
        it('deletes the object from storage', async () => {
            const asset = {
                disk: EnumStorageDisk.private,
                key: `${scopePrefix}upload.csv`,
            };

            await service.deleteImportObject(asset);

            expect(storageObjectService.delete).toHaveBeenCalledWith(asset);
        });
    });

    describe('prepareImportByAdmin', () => {
        const rows = [
            {
                username: 'thistleRowe',
                email: 'thistle@example.com',
                name: null,
            },
            {
                username: 'marigoldFinch',
                email: 'marigold@example.com',
                name: null,
            },
        ];

        const verifiedOne: IUserCreateVerification = {
            reference: 'VRF-ref-one',
            token: '75c5c10f256c75b650c6ffc2e83c6588af02766efd2de28f4de34547006e8d1a',
            type: EnumVerificationType.email,
            action: null,
            mobileNumberId: null,
            to: 'thistle@example.com',
            expiredAt: new Date('2026-03-01T00:15:00.000Z'),
            verifiedAt: now,
            isUsed: true,
        };
        const verifiedTwo: IUserCreateVerification = {
            ...verifiedOne,
            reference: 'VRF-ref-two',
            token: 'adb97ffd599d30b788077856502e55d9ef5543386cd60a5106e034ebbc3acb0c',
            to: 'marigold@example.com',
        };

        beforeEach(() => {
            vi.spyOn(databaseUtil, 'createId')
                .mockReturnValueOnce('user-id-one')
                .mockReturnValueOnce('user-id-two')
                .mockReturnValueOnce('workspace-one')
                .mockReturnValueOnce('workspace-two');
            authPasswordService.createRandom
                .mockReturnValueOnce('password-one')
                .mockReturnValueOnce('password-two');
            vi.spyOn(helperStringService, 'random')
                .mockReturnValueOnce('one-a')
                .mockReturnValueOnce('one-b')
                .mockReturnValueOnce('one-c')
                .mockReturnValueOnce('two-a')
                .mockReturnValueOnce('two-b')
                .mockReturnValueOnce('two-c')
                .mockReturnValueOnce('token-one')
                .mockReturnValueOnce('ref-one')
                .mockReturnValueOnce('token-two')
                .mockReturnValueOnce('ref-two');
            authPasswordService.create.mockResolvedValue(password);
        });

        it('builds the import inputs for every row', async () => {
            const result = await service.prepareImportByAdmin(
                rows,
                'admin-thistle',
                role,
                'country-thistle'
            );

            expect(result.inputs).toHaveLength(2);
            expect(result.inputs[0]).toMatchObject({
                userId: 'user-id-one',
                email: 'thistle@example.com',
                username: 'thistleRowe',
                countryId: 'country-thistle',
                roleId: role.id,
                signUpFrom: EnumUserSignUpFrom.admin,
                signUpWith: EnumUserSignUpWith.credential,
                password,
                createdBy: 'admin-thistle',
                workspace: {
                    workspaceId: 'workspace-one',
                    slugCandidates: ['w-one-a', 'w-one-b', 'w-one-c'],
                },
                invite: null,
            });
            expect(result.inputs[1]!.workspace.workspaceId).toBe(
                'workspace-two'
            );
            expect(result.passwordHasheds).toEqual([password, password]);
            expect(result.passwordStrings).toEqual([
                'password-one',
                'password-two',
            ]);
        });

        it('stamps every input with one creation time and records no term policy acceptance', async () => {
            const result = await service.prepareImportByAdmin(
                rows,
                'admin-thistle',
                role,
                'country-thistle'
            );

            expect(result.inputs[0]).toMatchObject({
                createdAt: now,
                acceptedTermPolicyTypes: [],
            });
            expect(result.inputs[1]).toMatchObject({
                createdAt: now,
                acceptedTermPolicyTypes: [],
            });
        });

        it('creates every imported user verified at the verification time with a used verification row', async () => {
            const result = await service.prepareImportByAdmin(
                rows,
                'admin-thistle',
                role,
                'country-thistle'
            );

            expect(result.inputs[0]).toMatchObject({
                isVerified: true,
                verifiedAt: verifiedOne.verifiedAt,
                verification: verifiedOne,
            });
            expect(result.inputs[1]).toMatchObject({
                isVerified: true,
                verifiedAt: verifiedTwo.verifiedAt,
                verification: verifiedTwo,
            });
        });

        it('hashes every generated password as a temporary one', async () => {
            await service.prepareImportByAdmin(
                rows,
                'admin-thistle',
                role,
                'country-thistle'
            );

            expect(authPasswordService.create).toHaveBeenCalledTimes(2);
            expect(authPasswordService.create).toHaveBeenNthCalledWith(
                1,
                'password-one',
                { temporary: true }
            );
            expect(authPasswordService.create).toHaveBeenNthCalledWith(
                2,
                'password-two',
                { temporary: true }
            );
        });

        it('starts every hash before the first resolves and keeps row order', async () => {
            const first = Promise.withResolvers<typeof password>();
            authPasswordService.create
                .mockReturnValueOnce(first.promise)
                .mockResolvedValueOnce({
                    ...password,
                    passwordHash: 'hash-second',
                });

            const pending = service.prepareImportByAdmin(
                rows,
                'admin-thistle',
                role,
                'country-thistle'
            );
            await Promise.resolve();

            expect(authPasswordService.create).toHaveBeenCalledTimes(2);
            expect(authPasswordService.create).toHaveBeenNthCalledWith(
                2,
                'password-two',
                { temporary: true }
            );

            first.resolve({ ...password, passwordHash: 'hash-first' });
            const result = await pending;

            expect(result.passwordHasheds[0]?.passwordHash).toBe('hash-first');
            expect(result.passwordHasheds[1]?.passwordHash).toBe('hash-second');
        });
    });

    describe('assertImportByAdminRows', () => {
        const rows = [
            {
                username: 'thistleRowe',
                email: 'thistle@example.com',
                name: null,
            },
            {
                username: 'marigoldFinch',
                email: 'marigold@example.com',
                name: null,
            },
        ];
        const clearChecks: IUserImportUsernameChecks = {
            existing: [],
            badWords: [false, false],
        };

        it('passes when no row repeats, no username exists, and no username is profane', () => {
            expect(() =>
                service.assertImportByAdminRows(rows, clearChecks)
            ).not.toThrow();
        });

        it('throws UserImportEmailExistException when two rows repeat the same email', () => {
            const duplicateRows = [
                rows[0]!,
                { ...rows[1]!, email: 'thistle@example.com' },
            ];

            expect(() =>
                service.assertImportByAdminRows(duplicateRows, clearChecks)
            ).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.importEmailExist,
                    messageProperties: { emails: 'thistle@example.com' },
                })
            );
        });

        it('throws UserImportUsernameExistException when a username already exists', () => {
            expect(() =>
                service.assertImportByAdminRows(rows, {
                    ...clearChecks,
                    existing: ['thistleRowe'],
                })
            ).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.importUsernameExist,
                    messageProperties: { usernames: 'thistleRowe' },
                })
            );
        });

        it('throws UserImportUsernameExistException when two rows repeat the same username', () => {
            const duplicateRows = [
                rows[0]!,
                { ...rows[1]!, username: 'thistleRowe' },
            ];

            expect(() =>
                service.assertImportByAdminRows(duplicateRows, clearChecks)
            ).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.importUsernameExist,
                    messageProperties: { usernames: 'thistleRowe' },
                })
            );
        });

        it('throws UserUsernameContainBadWordException when a username is profane', () => {
            expect(() =>
                service.assertImportByAdminRows(rows, {
                    ...clearChecks,
                    badWords: [true, false],
                })
            ).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.usernameContainBadWord,
                })
            );
        });

        it('throws the duplicate email error before the existing username error', () => {
            const duplicateRows = [
                rows[0]!,
                { ...rows[1]!, email: 'thistle@example.com' },
            ];

            expect(() =>
                service.assertImportByAdminRows(duplicateRows, {
                    ...clearChecks,
                    existing: ['thistleRowe'],
                })
            ).toThrow(
                expect.objectContaining({
                    statusCode: EnumUserStatusCodeError.importEmailExist,
                })
            );
        });

        it('throws the existing username error before the duplicate username and bad-word errors', () => {
            const duplicateRows = [
                rows[0]!,
                { ...rows[1]!, username: 'thistleRowe' },
            ];

            expect(() =>
                service.assertImportByAdminRows(duplicateRows, {
                    existing: ['marigoldFinch'],
                    badWords: [true, true],
                })
            ).toThrow(
                expect.objectContaining({
                    statusCode: EnumUserStatusCodeError.importUsernameExist,
                    messageProperties: { usernames: 'marigoldFinch' },
                })
            );
        });
    });

    describe('getImportByAdminChecks', () => {
        it('reads once and splits the rows into the existing emails and the username checks', async () => {
            userRepository.findByEmailsOrUsernames.mockResolvedValue([
                {
                    id: 'user-thistle',
                    email: 'thistle@example.com',
                    username: 'sageFinch',
                    name: null,
                },
                {
                    id: 'user-marigold',
                    email: 'other@example.com',
                    username: 'thistleRowe',
                    name: null,
                },
            ]);

            const result = await service.getImportByAdminChecks(
                ['thistle@example.com', 'marigold@example.com'],
                ['thistleRowe', 'damn']
            );

            expect(
                userRepository.findByEmailsOrUsernames
            ).toHaveBeenCalledTimes(1);
            expect(userRepository.findByEmailsOrUsernames).toHaveBeenCalledWith(
                ['thistle@example.com', 'marigold@example.com'],
                ['thistleRowe', 'damn']
            );
            expect(result).toEqual({
                existingEmails: ['thistle@example.com'],
                usernameChecks: {
                    existing: ['thistleRowe'],
                    badWords: [false, true],
                },
            });
        });
    });

    describe('assertEmailsAvailable', () => {
        it('passes when no listed email exists', () => {
            expect(() => service.assertEmailsAvailable([])).not.toThrow();
        });

        it('throws UserImportEmailExistException naming every existing email', () => {
            expect(() =>
                service.assertEmailsAvailable([
                    'thistle@example.com',
                    'marigold@example.com',
                ])
            ).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.importEmailExist,
                    messageProperties: {
                        emails: 'thistle@example.com, marigold@example.com',
                    },
                })
            );
        });
    });

    describe('exportByAdmin', () => {
        it('reads the users with take equal to the max data export and returns them', async () => {
            const users = [{ ...baseUser, id: 'user-export-one' }];
            userRepository.findExport.mockResolvedValue(users);

            const result = await service.exportByAdmin(
                [EnumUserStatus.active],
                'role-thistle',
                'country-thistle'
            );

            expect(result).toBe(users);
            expect(userRepository.findExport).toHaveBeenCalledWith(
                [EnumUserStatus.active],
                'role-thistle',
                'country-thistle',
                2
            );
        });

        it('throws nothing when the read returns as many rows as the max data export', async () => {
            const users = [
                { ...baseUser, id: 'user-export-one' },
                { ...baseUser, id: 'user-export-two' },
            ];
            userRepository.findExport.mockResolvedValue(users);

            await expect(
                service.exportByAdmin(UserDefaultStatus, null, null)
            ).resolves.toBe(users);
        });
    });

    describe('assertExportByAdminWithinCap', () => {
        it('throws FileExceedMaxDataExportException when the count is above the max data export', async () => {
            userRepository.countExport.mockResolvedValue(3);

            await expect(
                service.assertExportByAdminWithinCap(
                    UserDefaultStatus,
                    null,
                    null
                )
            ).rejects.toMatchObject({
                module: 'file',
                statusCode: EnumFileStatusCodeError.exceedMaxDataExport,
            });
        });

        it('passes when the count equals the max data export', async () => {
            userRepository.countExport.mockResolvedValue(2);

            await expect(
                service.assertExportByAdminWithinCap(
                    [EnumUserStatus.active],
                    'role-thistle',
                    'country-thistle'
                )
            ).resolves.toBeUndefined();
            expect(userRepository.countExport).toHaveBeenCalledWith(
                [EnumUserStatus.active],
                'role-thistle',
                'country-thistle'
            );
        });
    });

    describe('resolveExportByAdminStatus', () => {
        it('returns every default status when no status filter is given', () => {
            expect(service.resolveExportByAdminStatus(null)).toEqual(
                UserDefaultStatus
            );
        });

        it('returns only the selected statuses, in default order', () => {
            const result = service.resolveExportByAdminStatus({
                status: {
                    in: [EnumUserStatus.inactive, EnumUserStatus.active],
                },
            });

            expect(result).toEqual([
                EnumUserStatus.active,
                EnumUserStatus.inactive,
            ]);
        });
    });

    describe('buildImportByAdminStages', () => {
        it('leads with the adminUserImported row carrying the user count, then every input rows', () => {
            const input: IUserCreateWithWorkspaceInput = {
                userId: baseUser.id,
                email: baseUser.email,
                name: baseUser.name,
                username: baseUser.username,
                countryId: baseUser.countryId,
                roleId: role.id,
                signUpFrom: EnumUserSignUpFrom.admin,
                signUpWith: EnumUserSignUpWith.credential,
                isVerified: true,
                verifiedAt: new Date('2026-01-01T00:00:00.000Z'),
                acceptedTermPolicyTypes: [],
                password,
                passwordHistoryType: null,
                verification: null,
                login: null,
                workspace: {
                    workspaceId: 'workspace-thistle',
                    slugCandidates: ['w-thistle'],
                    name: "thistleRowe's Workspace",
                },
                invite: null,
                createdAt: now,
                createdBy: 'admin-thistle',
            };
            const secondInput: IUserCreateWithWorkspaceInput = {
                ...input,
                userId: 'user-second',
            };
            const result = service.buildImportByAdminStages([
                input,
                secondInput,
            ]);

            expect(result).toEqual([
                {
                    action: EnumActivityLogAction.adminUserImported,
                    metadata: { userCount: 2 },
                },
                {
                    action: UserCreateContract.admin.createdAction,
                    userId: baseUser.id,
                    createdBy: 'admin-thistle',
                    metadata: {
                        actorUserId: 'admin-thistle',
                        timestamp: now,
                    },
                },
                {
                    action: EnumActivityLogAction.workspaceCreatedByAdmin,
                    userId: baseUser.id,
                    createdBy: 'admin-thistle',
                    workspaceId: 'workspace-thistle',
                    metadata: { actorUserId: 'admin-thistle' },
                },
                {
                    action: UserCreateContract.admin.createdAction,
                    userId: 'user-second',
                    createdBy: 'admin-thistle',
                    metadata: {
                        actorUserId: 'admin-thistle',
                        timestamp: now,
                    },
                },
                {
                    action: EnumActivityLogAction.workspaceCreatedByAdmin,
                    userId: 'user-second',
                    createdBy: 'admin-thistle',
                    workspaceId: 'workspace-thistle',
                    metadata: { actorUserId: 'admin-thistle' },
                },
            ]);
        });
    });
});
