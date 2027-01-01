import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumWorkspaceStatusCodeError } from '@modules/workspace/enums/workspace.status-code.enum';
import { WorkspacePersonalMembersRemainException } from '@modules/workspace/exceptions/workspace.personal-members-remain.exception';

describe('WorkspacePersonalMembersRemainException', () => {
    describe('constructor', () => {
        it('declares the workspace module contract for a personal workspace with other members', () => {
            const exception = new WorkspacePersonalMembersRemainException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.personalMembersRemain,
                statusCodeKey:
                    EnumWorkspaceStatusCodeError[
                        EnumWorkspaceStatusCodeError.personalMembersRemain
                    ],
                httpStatus: HttpStatus.BAD_REQUEST,
                messagePath: 'workspace.error.personalMembersRemain',
            });
        });
    });
});
