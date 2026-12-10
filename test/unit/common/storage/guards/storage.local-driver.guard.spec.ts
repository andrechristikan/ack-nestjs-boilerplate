import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { createStorageLocalDriverGuard } from '@test/unit/helpers/test.unit.storage.helper';
import { NotFoundException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumStorageDriver } from '@common/storage/enums/storage.enum';

describe('StorageLocalDriverGuard', () => {
    const configService = buildConfigService({});
    const configGet = vi.mocked(configService.get);
    const context: MockProxy<ExecutionContext> = mock<ExecutionContext>();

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

        it('throws NotFoundException when the driver is s3', async () => {
            const guard = await createStorageLocalDriverGuard(
                configService,
                EnumStorageDriver.s3
            );

            expect(() => guard.canActivate(context)).toThrow(NotFoundException);
        });
    });
});
