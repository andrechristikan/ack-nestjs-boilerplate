import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumWorkspaceStatusCodeError } from '@modules/workspace/enums/workspace.status-code.enum';
import { WorkspaceAiSettingIncompleteException } from '@modules/workspace/exceptions/workspace.ai-setting-incomplete.exception';

describe('WorkspaceAiSettingIncompleteException', () => {
    describe('constructor', () => {
        it('declares the workspace module contract for an incomplete AI setting', () => {
            const exception = new WorkspaceAiSettingIncompleteException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.aiSettingIncomplete,
                statusCodeKey:
                    EnumWorkspaceStatusCodeError[
                        EnumWorkspaceStatusCodeError.aiSettingIncomplete
                    ],
                httpStatus: HttpStatus.UNPROCESSABLE_ENTITY,
                messagePath: 'workspace.error.aiSettingIncomplete',
            });
            expect(exception.statusCode).toBe(51628);
        });
    });
});
