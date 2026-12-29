import { AppUnknownException } from '@app/exceptions/app.unknown.exception';

/** @public */
export class AwsSesTemplateBodyRequiredException extends AppUnknownException {
    constructor() {
        super(null, 'An SES template needs an HTML or a plain-text body');
    }
}
