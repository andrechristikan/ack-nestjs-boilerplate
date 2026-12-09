import { HttpStatus } from '@nestjs/common';
import type {
    IAppBaseExceptionMetadata,
    IAppBaseExceptionOptions,
} from '@app/interfaces/app.interface';
import type { IMessageProperties } from '@common/message/interfaces/message.interface';

/** @public */
export abstract class AppBaseException extends Error {
    abstract readonly module: string;
    abstract readonly statusCode: number;
    abstract readonly statusCodeKey: string;
    abstract readonly httpStatus: HttpStatus;

    readonly messageProperties: IMessageProperties | null;
    readonly metadata: IAppBaseExceptionMetadata | null;
    readonly rawError: unknown;

    constructor(
        readonly messagePath: string,
        readonly options?: IAppBaseExceptionOptions
    ) {
        super(messagePath);

        this.name = new.target.name;
        this.messageProperties = options?.messageProperties ?? null;
        this.metadata = options?.metadata ?? null;
        this.rawError = options?.rawError ?? null;

        if (this.rawError !== null) {
            this.cause = this.rawError;
        }
    }
}
