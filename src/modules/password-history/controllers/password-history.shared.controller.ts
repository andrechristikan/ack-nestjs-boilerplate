import type { PasswordHistorySharedListRequestDto } from '@modules/password-history/dtos/request/password-history.shared-list.request.dto';
import { PasswordHistorySharedListRequestSchema } from '@modules/password-history/dtos/request/password-history.shared-list.request.dto';
import { Doc } from '@common/doc/decorators/doc.decorator';
import { RequestThrottleProtected } from '@common/request/decorators/request.decorator';
import { ResponsePagination } from '@common/response/decorators/response.decorator';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { ApiKeyProtected } from '@modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessContext,
    AuthJwtAccessProtected,
} from '@modules/auth/decorators/auth.jwt.decorator';
import { PasswordHistoryResponseSchema } from '@modules/password-history/dtos/response/password-history.response.dto';
import type { PasswordHistoryResponseDto } from '@modules/password-history/dtos/response/password-history.response.dto';
import { PasswordHistoryGetListCursorUseCase } from '@modules/password-history/use-cases/password-history.get-list-cursor.use-case';
import { TermPolicyAcceptanceProtected } from '@modules/term-policy/decorators/term-policy.decorator';
import { UserProtected } from '@modules/user/decorators/user.decorator';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@ApiTags('modules.shared.user.passwordHistory')
@Controller({
    version: '1',
    path: '/user/password-history',
})
export class PasswordHistorySharedController {
    constructor(
        private readonly passwordHistoryGetListCursorUseCase: PasswordHistoryGetListCursorUseCase
    ) {}

    @Doc({
        summary: 'get all user password histories',
        description: 'orderBy presets: latest (createdAt descending, default).',
    })
    @ResponsePagination('passwordHistory.list', {
        schema: PasswordHistoryResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/list')
    async list(
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Query({ schema: PasswordHistorySharedListRequestSchema })
        query: PasswordHistorySharedListRequestDto
    ): Promise<IResponsePaginationReturn<PasswordHistoryResponseDto>> {
        return this.passwordHistoryGetListCursorUseCase.execute(
            authContext,
            query
        );
    }
}
