/** @public */
export class QueueException extends Error {
    constructor(
        override readonly message: string,
        readonly isFatal: boolean = false,
        readonly rawError: unknown = null
    ) {
        super(message);

        this.name = new.target.name;
        if (rawError !== null) {
            this.cause = rawError;
        }
    }
}
