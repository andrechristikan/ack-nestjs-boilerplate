import { UseGuards, applyDecorators } from '@nestjs/common';
import { StorageLocalDriverGuard } from '@common/storage/guards/storage.local-driver.guard';

/** @public */
export function StorageLocalDriverProtected(): ClassDecorator &
    MethodDecorator {
    return applyDecorators(UseGuards(StorageLocalDriverGuard));
}
