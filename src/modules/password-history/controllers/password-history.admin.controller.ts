import type { PasswordHistoryAdminListRequestDto } from '@modules/password-history/dtos/request/password-history.admin-list.request.dto';
import { PasswordHistoryAdminListRequestSchema } from '@modules/password-history/dtos/request/password-history.admin-list.request.dto';
import { Doc } from '@common/doc/decorators/doc.decorator';
import { RequestThrottleProtected } from '@common/request/decorators/request.decorator';
import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';
import { ResponsePagination } from '@common/response/decorators/response.decorator';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { ApiKeyProtected } from '@modules/api-key/decorators/api-key.decorator';
import { AuthJwtAccessProtected } from '@modules/auth/decorators/auth.jwt.decorator';
import { PasswordHistoryResponseSchema } from '@modules/password-history/dtos/response/password-history.response.dto';
import type { PasswordHistoryResponseDto } from '@modules/password-history/dtos/response/password-history.response.dto';
import { PasswordHistoryGetListOffsetByAdminUseCase } from '@modules/password-history/use-cases/password-history.get-list-offset-by-admin.use-case';
import { PolicyProtected } from '@modules/policy/decorators/policy.decorator';
import { RoleProtected } from '@modules/role/decorators/role.decorator';
import { TermPolicyAcceptanceProtected } from '@modules/term-policy/decorators/term-policy.decorator';
import { UserProtected } from '@modules/user/decorators/user.decorator';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
    EnumPolicyAction,
    EnumPolicySubject,
    EnumRoleType,
} from '@generated/prisma-client/client';

@ApiTags('modules.admin.user.passwordHistory')
@Controller({
    version: '1',
    path: '/user/:userId/password-history',
})
export class PasswordHistoryAdminController {
    constructor(
        private readonly passwordHistoryGetListOffsetByAdminUseCase: PasswordHistoryGetListOffsetByAdminUseCase
    ) {}

    @Doc({
        summary: 'get all user password histories',
        description:
            'orderBy presets: latest (createdAt descending, default), recentlyExpired (expiredAt descending).',
    })
    @ResponsePagination('passwordHistory.list', {
        schema: PasswordHistoryResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected(
        {
            subject: EnumPolicySubject.user,
            action: [EnumPolicyAction.read],
        },
        {
            subject: EnumPolicySubject.passwordHistory,
            action: [EnumPolicyAction.read],
        }
    )
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/list')
    async list(
        @Param('userId', { schema: DatabaseMongoIdSchema })
        userId: string,
        @Query({ schema: PasswordHistoryAdminListRequestSchema })
        query: PasswordHistoryAdminListRequestDto
    ): Promise<IResponsePaginationReturn<PasswordHistoryResponseDto>> {
        return this.passwordHistoryGetListOffsetByAdminUseCase.execute(
            userId,
            query
        );
    }
}
