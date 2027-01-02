import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumWorkspaceStatusCodeError } from '@modules/workspace/enums/workspace.status-code.enum';
import { WorkspacePersonalForbiddenException } from '@modules/workspace/exceptions/workspace.personal-forbidden.exception';

describe('WorkspacePersonalForbiddenException', () => {
    describe('constructor', () => {
        it('declares the workspace module contract for a refused action on a personal workspace', () => {
            const exception = new WorkspacePersonalForbiddenException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.personalForbidden,
                statusCodeKey:
                    EnumWorkspaceStatusCodeError[
                        EnumWorkspaceStatusCodeError.personalForbidden
                    ],
                httpStatus: HttpStatus.FORBIDDEN,
                messagePath: 'workspace.error.personalForbidden',
            });
        });
    });
});
