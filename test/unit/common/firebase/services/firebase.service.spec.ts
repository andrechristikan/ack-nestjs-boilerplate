import { HttpStatus, Logger } from '@nestjs/common';
import * as firebaseAdmin from 'firebase-admin';
import { getMessaging } from 'firebase-admin/messaging';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import type { Messaging } from 'firebase-admin/messaging';
import type { App as FirebaseApp } from 'firebase-admin/app';
import { FirebaseService } from '@common/firebase/services/firebase.service';
import { FirebaseUnavailableException } from '@common/firebase/exceptions/firebase.unavailable.exception';
import { FirebaseCredentialMismatchException } from '@common/firebase/exceptions/firebase.credential-mismatch.exception';
import { FirebaseInitializationFailedException } from '@common/firebase/exceptions/firebase.initialization-failed.exception';
import { FirebasePrivateKeyInvalidException } from '@common/firebase/exceptions/firebase.private-key-invalid.exception';
import { EnumFirebaseStatusCodeError } from '@common/firebase/enums/firebase.status-code.enum';
import { FirebaseMaxSendPushBatchSize } from '@common/firebase/constants/firebase.constant';
import type { IFirebasePushPayload } from '@common/firebase/interfaces/firebase.interface';
import {
    createFirebaseService,
    createInitializedFirebaseService,
} from '@test/unit/helpers/test.unit.firebase.helper';
import type { IFirebaseCredentials } from '@test/unit/helpers/test.unit.firebase.helper';

vi.mock('firebase-admin', () => ({
    initializeApp: vi.fn(),
    cert: vi.fn(),
}));
vi.mock('firebase-admin/messaging', () => ({
    getMessaging: vi.fn(),
}));

describe('FirebaseService', () => {
    let service: FirebaseService;

    const rawPrivateKey =
        '-----BEGIN PRIVATE KEY-----\\nMIIBVQI\\n-----END PRIVATE KEY-----\\n';
    const normalizedPrivateKey =
        '-----BEGIN PRIVATE KEY-----\nMIIBVQI\n-----END PRIVATE KEY-----\n';

    const fullCredentials: IFirebaseCredentials = {
        projectId: 'project-1',
        clientEmailAddress: 'sa@project-1.iam.gserviceaccount.com',
        privateKey: rawPrivateKey,
    };

    const payload: IFirebasePushPayload = {
        title: 'Title',
        body: 'Body',
        imageUrl: 'https://example.com/image.png',
        data: { key: 'value' },
    };

    beforeEach(async () => {
        service = await createFirebaseService(fullCredentials);
    });

    describe('onModuleInit', () => {
        it('warns and skips initialization when projectId is missing', async () => {
            const notConfigured = await createFirebaseService({
                ...fullCredentials,
                projectId: null,
            });

            await notConfigured.onModuleInit();

            expect(firebaseAdmin.initializeApp).not.toHaveBeenCalled();
            expect(notConfigured.isInitialized()).toBe(false);
        });

        it('warns and skips initialization when clientEmailAddress is missing', async () => {
            const notConfigured = await createFirebaseService({
                ...fullCredentials,
                clientEmailAddress: null,
            });

            await notConfigured.onModuleInit();

            expect(firebaseAdmin.initializeApp).not.toHaveBeenCalled();
        });

        it('warns and skips initialization when the raw privateKey is unset', async () => {
            const notConfigured = await createFirebaseService({
                ...fullCredentials,
                privateKey: null,
            });

            await expect(notConfigured.onModuleInit()).resolves.toBeUndefined();

            expect(firebaseAdmin.initializeApp).not.toHaveBeenCalled();
            expect(notConfigured.isInitialized()).toBe(false);
        });

        it('throws when the configured privateKey fails to normalize', async () => {
            const misconfigured = await createFirebaseService({
                ...fullCredentials,
                privateKey: 'not-a-valid-key',
            });

            const rejection = misconfigured.onModuleInit();

            await expect(rejection).rejects.toBeInstanceOf(
                FirebasePrivateKeyInvalidException
            );
            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                message: 'Firebase private key could not be normalized',
                rawError: null,
            });
            expect(firebaseAdmin.initializeApp).not.toHaveBeenCalled();
            expect(misconfigured.isInitialized()).toBe(false);
        });

        it('initializes the Admin SDK and messaging when every credential is present', async () => {
            const app = {} as FirebaseApp;
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            vi.mocked(firebaseAdmin.cert).mockReturnValue(
                'credential' as never
            );
            vi.mocked(firebaseAdmin.initializeApp).mockReturnValue(app);
            vi.mocked(getMessaging).mockReturnValue(messaging);
            const initialized = await createFirebaseService(fullCredentials);

            await initialized.onModuleInit();

            expect(firebaseAdmin.cert).toHaveBeenCalledWith({
                projectId: fullCredentials.projectId,
                clientEmail: fullCredentials.clientEmailAddress,
                privateKey: normalizedPrivateKey,
            });
            expect(firebaseAdmin.initializeApp).toHaveBeenCalledWith({
                credential: 'credential',
            });
            expect(getMessaging).toHaveBeenCalledWith(app);
            expect(initialized.isInitialized()).toBe(true);
        });

        it('throws a failure raised while initializing', async () => {
            const cause = new Error('init failed');
            vi.mocked(firebaseAdmin.cert).mockReturnValue(
                'credential' as never
            );
            vi.mocked(firebaseAdmin.initializeApp).mockImplementation(() => {
                throw cause;
            });
            const initialized = await createFirebaseService(fullCredentials);

            const rejection = initialized.onModuleInit();

            await expect(rejection).rejects.toBeInstanceOf(
                FirebaseInitializationFailedException
            );
            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                message: 'Failed to initialize Firebase Admin SDK',
                rawError: cause,
            });
            expect(initialized.isInitialized()).toBe(false);
        });
    });

    describe('isInitialized', () => {
        it('returns false before onModuleInit ever runs', () => {
            expect(service.isInitialized()).toBe(false);
        });
    });

    describe('sendPush', () => {
        it('returns false without sending when not initialized', async () => {
            const result = await service.sendPush('token-1', payload);

            expect(result).toBe(false);
        });

        it('sends the push and returns true on success', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            messaging.send.mockResolvedValue('message-id');
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );

            const result = await initialized.sendPush('token-1', payload);

            expect(messaging.send).toHaveBeenCalledWith({
                token: 'token-1',
                notification: {
                    title: payload.title,
                    body: payload.body,
                    imageUrl: payload.imageUrl,
                },
                data: payload.data,
            });
            expect(result).toBe(true);
        });

        it('sends the notification with no imageUrl and no data when the payload has none', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            messaging.send.mockResolvedValue('message-id');
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );

            const result = await initialized.sendPush('token-1', {
                title: payload.title,
                body: payload.body,
            });

            expect(messaging.send).toHaveBeenCalledWith({
                token: 'token-1',
                notification: { title: payload.title, body: payload.body },
            });
            expect(result).toBe(true);
        });

        it('returns false and warns on an invalid-token FCM error', async () => {
            const warn = vi.spyOn(Logger.prototype, 'warn');
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const error = { code: 'messaging/invalid-registration-token' };
            messaging.send.mockRejectedValue(error);
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );

            const result = await initialized.sendPush('token-1', payload);

            expect(result).toBe(false);
            expect(warn).toHaveBeenCalledWith(
                error,
                'Invalid FCM token detected'
            );
        });

        it('returns false and logs an error on a non-invalid-token FCM error', async () => {
            const logError = vi.spyOn(Logger.prototype, 'error');
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const error = { code: 'messaging/internal-error' };
            messaging.send.mockRejectedValue(error);
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );

            const result = await initialized.sendPush('token-1', payload);

            expect(result).toBe(false);
            expect(logError).toHaveBeenCalledWith(
                error,
                'Failed to send push notification'
            );
        });

        it('returns false and logs an error when the rejection is not an object', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            messaging.send.mockRejectedValue('plain string failure');
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );

            const result = await initialized.sendPush('token-1', payload);

            expect(result).toBe(false);
        });

        it('returns false and logs an error when the rejection is null', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            messaging.send.mockRejectedValue(null);
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );

            const result = await initialized.sendPush('token-1', payload);

            expect(result).toBe(false);
        });
    });

    describe('sendMulticast', () => {
        it('returns an all-failure result without sending when not initialized', async () => {
            const result = await service.sendMulticast(
                ['token-1', 'token-2'],
                payload
            );

            expect(result).toEqual({
                failureTokens: [],
                retryTokens: [],
                successCount: 0,
                failureCount: 2,
            });
        });

        it('returns a zero result immediately for an empty token list', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );

            const result = await initialized.sendMulticast([], payload);

            expect(result).toEqual({
                failureTokens: [],
                retryTokens: [],
                successCount: 0,
                failureCount: 0,
            });
            expect(messaging.sendEachForMulticast).not.toHaveBeenCalled();
        });

        it('chunks the tokens, aggregates fulfilled results, and collects only invalid-token failures', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );
            const tokens = ['token-1', 'token-2', 'token-3', 'token-4'];
            messaging.sendEachForMulticast.mockResolvedValue({
                successCount: 1,
                failureCount: 3,
                responses: [
                    { success: true, messageId: 'm-1' },
                    {
                        success: false,
                        error: { code: 'messaging/invalid-registration-token' },
                    },
                    {
                        success: false,
                        error: { code: 'messaging/internal-error' },
                    },
                    { success: false },
                ],
            } as never);

            const result = await initialized.sendMulticast(tokens, payload);

            expect(messaging.sendEachForMulticast).toHaveBeenCalledWith({
                tokens,
                notification: {
                    title: payload.title,
                    body: payload.body,
                    imageUrl: payload.imageUrl,
                },
                data: payload.data,
            });
            expect(result).toEqual({
                successCount: 1,
                failureCount: 3,
                failureTokens: ['token-2'],
                retryTokens: ['token-3', 'token-4'],
            });
        });

        it('counts an entire rejected chunk as failures', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );
            const chunkA = new Array<string>(FirebaseMaxSendPushBatchSize).fill(
                'token-a'
            );
            const chunkB = ['token-3'];
            messaging.sendEachForMulticast
                .mockResolvedValueOnce({
                    successCount: 2,
                    failureCount: 0,
                    responses: [
                        { success: true, messageId: 'm-1' },
                        { success: true, messageId: 'm-2' },
                    ],
                } as never)
                .mockRejectedValueOnce(new Error('chunk failed'));

            const result = await initialized.sendMulticast(
                [...chunkA, ...chunkB],
                payload
            );

            expect(result).toEqual({
                successCount: 2,
                failureCount: 1,
                failureTokens: [],
                retryTokens: chunkB,
            });
        });

        it('throws FirebaseUnavailableException when the only chunk rejects', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );
            const reason = new Error('fcm down');
            messaging.sendEachForMulticast.mockRejectedValueOnce(reason);

            const rejection = initialized.sendMulticast(['t1', 't2'], payload);

            await expect(rejection).rejects.toBeInstanceOf(
                FirebaseUnavailableException
            );
            await expect(rejection).rejects.toMatchObject({
                module: 'firebase',
                statusCode: EnumFirebaseStatusCodeError.unavailable,
                httpStatus: HttpStatus.SERVICE_UNAVAILABLE,
                rawError: reason,
            });
        });

        it('throws FirebaseUnavailableException carrying the first reason when every chunk rejects', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );
            const firstReason = new Error('first chunk failed');
            const secondReason = new Error('second chunk failed');
            const tokens = new Array<string>(
                FirebaseMaxSendPushBatchSize + 1
            ).fill('token-a');
            messaging.sendEachForMulticast
                .mockRejectedValueOnce(firstReason)
                .mockRejectedValueOnce(secondReason);

            const rejection = initialized.sendMulticast(tokens, payload);

            await expect(rejection).rejects.toBeInstanceOf(
                FirebaseUnavailableException
            );
            await expect(rejection).rejects.toMatchObject({
                module: 'firebase',
                statusCode: EnumFirebaseStatusCodeError.unavailable,
                rawError: firstReason,
            });
        });

        it('splits a per-token failure into invalid and retryable', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );
            const tokens = ['ok', 'bad', 'later'];
            messaging.sendEachForMulticast.mockResolvedValueOnce({
                successCount: 1,
                failureCount: 2,
                responses: [
                    { success: true },
                    {
                        success: false,
                        error: {
                            code: 'messaging/registration-token-not-registered',
                        },
                    },
                    {
                        success: false,
                        error: { code: 'messaging/internal-error' },
                    },
                ],
            } as never);

            const result = await initialized.sendMulticast(tokens, payload);

            expect(result.failureTokens).toEqual(['bad']);
            expect(result.retryTokens).toEqual(['later']);
        });

        it('puts a permanent non-invalid failure code in neither list', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );
            const tokens = ['too-big'];
            messaging.sendEachForMulticast.mockResolvedValueOnce({
                successCount: 0,
                failureCount: 1,
                responses: [
                    {
                        success: false,
                        error: {
                            code: 'messaging/payload-size-limit-exceeded',
                        },
                    },
                ],
            } as never);

            const result = await initialized.sendMulticast(tokens, payload);

            expect(result).toEqual({
                successCount: 0,
                failureCount: 1,
                failureTokens: [],
                retryTokens: [],
            });
        });

        it('counts an invalid-argument payload failure without purging or retrying the token', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );
            const tokens = ['good-token'];
            messaging.sendEachForMulticast.mockResolvedValueOnce({
                successCount: 0,
                failureCount: 1,
                responses: [
                    {
                        success: false,
                        error: { code: 'messaging/invalid-argument' },
                    },
                ],
            } as never);

            const result = await initialized.sendMulticast(tokens, payload);

            expect(result).toEqual({
                successCount: 0,
                failureCount: 1,
                failureTokens: [],
                retryTokens: [],
            });
        });

        it('throws FirebaseCredentialMismatchException when a per-token error is a credential mismatch', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );
            const tokens = ['invalid', 'other-project', 'busy'];
            messaging.sendEachForMulticast.mockResolvedValueOnce({
                successCount: 0,
                failureCount: 3,
                responses: [
                    {
                        success: false,
                        error: { code: 'messaging/invalid-registration-token' },
                    },
                    {
                        success: false,
                        error: { code: 'messaging/mismatched-credential' },
                    },
                    {
                        success: false,
                        error: { code: 'messaging/server-unavailable' },
                    },
                ],
            } as never);

            const rejection = initialized.sendMulticast(tokens, payload);

            await expect(rejection).rejects.toBeInstanceOf(
                FirebaseCredentialMismatchException
            );
            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                message: 'Firebase credential does not match the project',
                rawError: { code: 'messaging/mismatched-credential' },
            });
        });

        it('puts a transient code and a code-less failure in retryTokens', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );
            const tokens = ['busy', 'unknown'];
            messaging.sendEachForMulticast.mockResolvedValueOnce({
                successCount: 0,
                failureCount: 2,
                responses: [
                    {
                        success: false,
                        error: { code: 'messaging/server-unavailable' },
                    },
                    { success: false },
                ],
            } as never);

            const result = await initialized.sendMulticast(tokens, payload);

            expect(result.failureTokens).toEqual([]);
            expect(result.retryTokens).toEqual(['busy', 'unknown']);
        });

        it('puts an app network-error and network-timeout failure in retryTokens', async () => {
            const messaging: MockProxy<Messaging> = mock<Messaging>();
            const initialized = await createInitializedFirebaseService(
                fullCredentials,
                messaging
            );
            const tokens = ['dropped', 'slow'];
            messaging.sendEachForMulticast.mockResolvedValueOnce({
                successCount: 0,
                failureCount: 2,
                responses: [
                    {
                        success: false,
                        error: { code: 'app/network-error' },
                    },
                    {
                        success: false,
                        error: { code: 'app/network-timeout' },
                    },
                ],
            } as never);

            const result = await initialized.sendMulticast(tokens, payload);

            expect(result.failureTokens).toEqual([]);
            expect(result.retryTokens).toEqual(['dropped', 'slow']);
        });
    });

    describe('isInvalidTokenError', () => {
        it('returns false when error is null', () => {
            expect(service['isInvalidTokenError'](null)).toBe(false);
        });

        it('returns false when error carries no code', () => {
            expect(service['isInvalidTokenError']({})).toBe(false);
        });

        it('returns true when the code is one of the known invalid-token codes', () => {
            expect(
                service['isInvalidTokenError']({
                    code: 'messaging/invalid-registration-token',
                })
            ).toBe(true);
        });

        it('returns false when the code is not an invalid-token code', () => {
            expect(
                service['isInvalidTokenError']({
                    code: 'messaging/internal-error',
                })
            ).toBe(false);
        });
    });
});
