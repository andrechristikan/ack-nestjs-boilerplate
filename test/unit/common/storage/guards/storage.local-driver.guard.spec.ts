import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { createStorageLocalDriverGuard } from '@test/unit/helpers/test.unit.storage.helper';
import type { ExecutionContext } from '@nestjs/common';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumStorageDriver } from '@common/storage/enums/storage.enum';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageObjectNotFoundException } from '@common/storage/exceptions/storage.object-not-found.exception';

describe('StorageLocalDriverGuard', () => {
    const configService = buildConfigService({});
    const configGet = vi.mocked(configService.get);
    const context: MockProxy<ExecutionContext> = mock<ExecutionContext>();

    beforeEach(() => {
        vi.resetAllMocks();
    });

    describe('canActivate', () => {
        it('allows the request when the driver is local', async () => {
            const guard = await createStorageLocalDriverGuard(
                configService,
                EnumStorageDriver.local
            );

            const result = guard.canActivate(context);

            expect(result).toBe(true);
            expect(configGet).toHaveBeenCalledWith('storage.driver');
        });

        it('throws StorageObjectNotFoundException when the driver is s3', async () => {
            const guard = await createStorageLocalDriverGuard(
                configService,
                EnumStorageDriver.s3
            );

            try {
                guard.canActivate(context);
                throw new Error('expected throw');
            } catch (error) {
                expect(error).toBeInstanceOf(StorageObjectNotFoundException);
                expect(error).toMatchObject({
                    statusCode: EnumStorageStatusCodeError.objectNotFound,
                    messagePath: 'storage.error.objectNotFound',
                });
            }
        });
    });
});
