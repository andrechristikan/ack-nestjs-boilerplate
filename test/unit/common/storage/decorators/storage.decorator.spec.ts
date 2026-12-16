import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { StorageLocalDriverProtected } from '@common/storage/decorators/storage.decorator';
import { StorageLocalDriverGuard } from '@common/storage/guards/storage.local-driver.guard';

describe('storage.decorator', () => {
    describe('StorageLocalDriverProtected', () => {
        it('applies the local-driver guard', () => {
            const handler = vi.fn();

            StorageLocalDriverProtected()({}, 'handler', { value: handler });

            expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual([
                StorageLocalDriverGuard,
            ]);
        });
    });
});
