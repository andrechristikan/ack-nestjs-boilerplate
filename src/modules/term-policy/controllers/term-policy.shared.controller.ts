import type { TermPolicyAcceptedListRequestDto } from '@modules/term-policy/dtos/request/term-policy.accepted-list.request.dto';
import { TermPolicyAcceptedListRequestSchema } from '@modules/term-policy/dtos/request/term-policy.accepted-list.request.dto';
import { Doc } from '@common/doc/decorators/doc.decorator';
import { ApiTags } from '@nestjs/swagger';
import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Post,
    Query,
} from '@nestjs/common';
import { UserProtected } from '@modules/user/decorators/user.decorator';
import {
    AuthJwtAccessContext,
    AuthJwtAccessProtected,
} from '@modules/auth/decorators/auth.jwt.decorator';
import {
    Response,
    ResponsePagination,
} from '@common/response/decorators/response.decorator';
import { TermPolicyGetListUserAcceptedUseCase } from '@modules/term-policy/use-cases/term-policy.get-list-user-accepted.use-case';
import { TermPolicyGetListUserPendingUseCase } from '@modules/term-policy/use-cases/term-policy.get-list-user-pending.use-case';
import { TermPolicyUserAcceptUseCase } from '@modules/term-policy/use-cases/term-policy.user-accept.use-case';
import {
    ApiKeyContext,
    ApiKeyProtected,
} from '@modules/api-key/decorators/api-key.decorator';
import {
    RequestContext,
    RequestThrottleProtected,
} from '@common/request/decorators/request.decorator';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import type {
    IResponsePaginationReturn,
    IResponseReturn,
} from '@common/response/interfaces/response.interface';
import { TermPolicyUserAcceptanceResponseSchema } from '@modules/term-policy/dtos/response/term-policy.user-acceptance.response.dto';
import { TermPolicyAcceptRequestSchema } from '@modules/term-policy/dtos/request/term-policy.accept.request.dto';
import type { TermPolicyAcceptRequestDto } from '@modules/term-policy/dtos/request/term-policy.accept.request.dto';
import { TermPolicyAcceptanceProtected } from '@modules/term-policy/decorators/term-policy.decorator';
import { TermPolicyPendingResponseSchema } from '@modules/term-policy/dtos/response/term-policy.pending.response.dto';
import { TermPolicyPendingListRequestSchema } from '@modules/term-policy/dtos/request/term-policy.pending-list.request.dto';
import type { TermPolicyPendingListRequestDto } from '@modules/term-policy/dtos/request/term-policy.pending-list.request.dto';
import type {
    ITermPolicyRef,
    ITermPolicyUserAcceptanceView,
} from '@modules/term-policy/interfaces/term-policy.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';

@ApiTags('modules.shared.user.termPolicy')
@Controller({
    version: '1',
    path: '/user/term-policy',
})
export class TermPolicySharedController {
    constructor(
        private readonly termPolicyGetListUserAcceptedUseCase: TermPolicyGetListUserAcceptedUseCase,
        private readonly termPolicyGetListUserPendingUseCase: TermPolicyGetListUserPendingUseCase,
        private readonly termPolicyUserAcceptUseCase: TermPolicyUserAcceptUseCase
    ) {}

    @Doc({
        summary: 'list of terms or policies accepted by the user',
        description: 'orderBy presets: latest (createdAt descending, default).',
    })
    @ResponsePagination('termPolicy.listAccepted', {
        schema: TermPolicyUserAcceptanceResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/acceptance/list')
    async listAccepted(
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Query({ schema: TermPolicyAcceptedListRequestSchema })
        query: TermPolicyAcceptedListRequestDto
    ): Promise<IResponsePaginationReturn<ITermPolicyUserAcceptanceView>> {
        return this.termPolicyGetListUserAcceptedUseCase.execute(
            authContext,
            query
        );
    }

    @Doc({
        summary:
            'list of required terms or policies the user has not accepted yet',
        description:
            'orderBy presets: latest (createdAt descending, default), recentlyPublished (publishedAt descending), latestVersion (version descending). A page can hold fewer rows than perPage, or none, while hasNext is true: keep sending nextCursor until hasNext is false.',
    })
    @ResponsePagination('termPolicy.listPending', {
        schema: TermPolicyPendingResponseSchema,
    })
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/pending/list')
    async listPending(
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Query({ schema: TermPolicyPendingListRequestSchema })
        query: TermPolicyPendingListRequestDto
    ): Promise<IResponsePaginationReturn<ITermPolicyRef>> {
        return this.termPolicyGetListUserPendingUseCase.execute(
            authContext,
            query
        );
    }

    @Doc({ summary: 'user accepts term or policy' })
    @Response('termPolicy.accept')
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/accept')
    async accept(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Body({ schema: TermPolicyAcceptRequestSchema })
        body: TermPolicyAcceptRequestDto
    ): Promise<IResponseReturn<void>> {
        return this.termPolicyUserAcceptUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            body
        );
    }
}
