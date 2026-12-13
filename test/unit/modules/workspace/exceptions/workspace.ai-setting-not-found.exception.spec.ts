import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumWorkspaceStatusCodeError } from '@modules/workspace/enums/workspace.status-code.enum';
import { WorkspaceAiSettingNotFoundException } from '@modules/workspace/exceptions/workspace.ai-setting-not-found.exception';

describe('WorkspaceAiSettingNotFoundException', () => {
    describe('constructor', () => {
        it('declares the workspace module contract for a missing AI setting', () => {
            const exception = new WorkspaceAiSettingNotFoundException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.aiSettingNotFound,
                statusCodeKey:
                    EnumWorkspaceStatusCodeError[
                        EnumWorkspaceStatusCodeError.aiSettingNotFound
                    ],
                httpStatus: HttpStatus.NOT_FOUND,
                messagePath: 'workspace.error.aiSettingNotFound',
            });
            expect(exception.statusCode).toBe(51627);
        });
    });
});
