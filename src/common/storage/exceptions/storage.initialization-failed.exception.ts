import { AppUnknownException } from '@app/exceptions/app.unknown.exception';

/** @public */
export class StorageInitializationFailedException extends AppUnknownException {
    constructor(override readonly rawError: unknown) {
        super(rawError, 'Failed to initialize storage disks');
    }
}
