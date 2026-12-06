import { StorageSignedDownloadResponseSchema } from '@common/storage/dtos/response/storage.signed-download.response.dto';
import type { IStorageSignedDownload } from '@common/storage/interfaces/storage.interface';
import type { TermPolicyAdminListRequestDto } from '@modules/term-policy/dtos/request/term-policy.admin-list.request.dto';
import { TermPolicyAdminListRequestSchema } from '@modules/term-policy/dtos/request/term-policy.admin-list.request.dto';
import { Doc } from '@common/doc/decorators/doc.decorator';
import { StorageSignedUploadResponseSchema } from '@common/storage/dtos/response/storage.signed-upload.response.dto';
import type { IStorageSignedUpload } from '@common/storage/interfaces/storage.interface';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import {
    RequestContext,
    RequestThrottleProtected,
} from '@common/request/decorators/request.decorator';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import { MessageLanguageSchema } from '@common/message/validations/message.language.validation';
import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';
import {
    Response,
    ResponsePagination,
} from '@common/response/decorators/response.decorator';
import type {
    IResponsePaginationReturn,
    IResponseReturn,
} from '@common/response/interfaces/response.interface';
import {
    ApiKeyContext,
    ApiKeyProtected,
} from '@modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessContext,
    AuthJwtAccessProtected,
} from '@modules/auth/decorators/auth.jwt.decorator';
import { PolicyProtected } from '@modules/policy/decorators/policy.decorator';
import { RoleProtected } from '@modules/role/decorators/role.decorator';
import { TermPolicyAcceptanceProtected } from '@modules/term-policy/decorators/term-policy.decorator';
import { TermPolicyContentPresignRequestSchema } from '@modules/term-policy/dtos/request/term-policy.content-presign.request.dto';
import type { TermPolicyContentPresignRequestDto } from '@modules/term-policy/dtos/request/term-policy.content-presign.request.dto';
import { TermPolicyContentRequestSchema } from '@modules/term-policy/dtos/request/term-policy.content.request.dto';
import type { TermPolicyContentRequestDto } from '@modules/term-policy/dtos/request/term-policy.content.request.dto';
import { TermPolicyCreateRequestSchema } from '@modules/term-policy/dtos/request/term-policy.create.request.dto';
import type { TermPolicyCreateRequestDto } from '@modules/term-policy/dtos/request/term-policy.create.request.dto';
import { TermPolicyResponseSchema } from '@modules/term-policy/dtos/response/term-policy.response.dto';
import { TermPolicyGetListByAdminUseCase } from '@modules/term-policy/use-cases/term-policy.get-list-by-admin.use-case';
import { TermPolicyCreateByAdminUseCase } from '@modules/term-policy/use-cases/term-policy.create-by-admin.use-case';
import { TermPolicyDeleteByAdminUseCase } from '@modules/term-policy/use-cases/term-policy.delete-by-admin.use-case';
import { TermPolicyGenerateContentPresignByAdminUseCase } from '@modules/term-policy/use-cases/term-policy.generate-content-presign-by-admin.use-case';
import { TermPolicyUpdateContentByAdminUseCase } from '@modules/term-policy/use-cases/term-policy.update-content-by-admin.use-case';
import { TermPolicyAddContentByAdminUseCase } from '@modules/term-policy/use-cases/term-policy.add-content-by-admin.use-case';
import { TermPolicyRemoveContentByAdminUseCase } from '@modules/term-policy/use-cases/term-policy.remove-content-by-admin.use-case';
import { TermPolicyGetContentByAdminUseCase } from '@modules/term-policy/use-cases/term-policy.get-content-by-admin.use-case';
import { TermPolicyPublishByAdminUseCase } from '@modules/term-policy/use-cases/term-policy.publish-by-admin.use-case';
import { TermPolicyResendEmailByAdminUseCase } from '@modules/term-policy/use-cases/term-policy.resend-email-by-admin.use-case';
import { UserProtected } from '@modules/user/decorators/user.decorator';
import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Patch,
    Post,
    Put,
    Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
    EnumPolicyAction,
    EnumPolicySubject,
    EnumRoleType,
} from '@generated/prisma-client/client';
import type { TermPolicyResponseDto } from '@modules/term-policy/dtos/response/term-policy.response.dto';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@ApiTags('modules.admin.termPolicy')
@Controller({
    version: '1',
    path: '/term-policy',
})
export class TermPolicyAdminController {
    constructor(
        private readonly termPolicyGetListByAdminUseCase: TermPolicyGetListByAdminUseCase,
        private readonly termPolicyCreateByAdminUseCase: TermPolicyCreateByAdminUseCase,
        private readonly termPolicyDeleteByAdminUseCase: TermPolicyDeleteByAdminUseCase,
        private readonly termPolicyGenerateContentPresignByAdminUseCase: TermPolicyGenerateContentPresignByAdminUseCase,
        private readonly termPolicyUpdateContentByAdminUseCase: TermPolicyUpdateContentByAdminUseCase,
        private readonly termPolicyAddContentByAdminUseCase: TermPolicyAddContentByAdminUseCase,
        private readonly termPolicyRemoveContentByAdminUseCase: TermPolicyRemoveContentByAdminUseCase,
        private readonly termPolicyGetContentByAdminUseCase: TermPolicyGetContentByAdminUseCase,
        private readonly termPolicyPublishByAdminUseCase: TermPolicyPublishByAdminUseCase,
        private readonly termPolicyResendEmailByAdminUseCase: TermPolicyResendEmailByAdminUseCase
    ) {}

    @Doc({
        summary: 'retrieve list of terms and policies for admin',
        description:
            'orderBy presets: latest (createdAt descending, default), recentlyPublished (publishedAt descending), latestVersion (version descending).',
    })
    @ResponsePagination('termPolicy.list', {
        schema: TermPolicyResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.termPolicy,
        action: [EnumPolicyAction.read],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/list')
    async list(
        @Query({ schema: TermPolicyAdminListRequestSchema })
        query: TermPolicyAdminListRequestDto
    ): Promise<IResponsePaginationReturn<TermPolicyResponseDto>> {
        return this.termPolicyGetListByAdminUseCase.execute(query);
    }

    @Doc({ summary: 'create a new term or policy' })
    @Response('termPolicy.create', { schema: TermPolicyResponseSchema })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.termPolicy,
        action: [EnumPolicyAction.read, EnumPolicyAction.create],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/create')
    async create(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Body({ schema: TermPolicyCreateRequestSchema })
        body: TermPolicyCreateRequestDto
    ): Promise<IResponseReturn<TermPolicyResponseDto>> {
        return this.termPolicyCreateByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            body
        );
    }

    @Doc({ summary: 'delete a term or policy by id' })
    @Response('termPolicy.delete', {
        schema: TermPolicyResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.termPolicy,
        action: [EnumPolicyAction.read, EnumPolicyAction.delete],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Delete('/delete/:termPolicyId')
    async delete(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Param('termPolicyId', { schema: DatabaseMongoIdSchema })
        termPolicyId: string
    ): Promise<IResponseReturn<TermPolicyResponseDto>> {
        return this.termPolicyDeleteByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            termPolicyId
        );
    }

    @Doc({ summary: 'generate presign url for term or policy content upload' })
    @Response('termPolicy.generateContentPresign', {
        schema: StorageSignedUploadResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.termPolicy,
        action: [
            EnumPolicyAction.read,
            EnumPolicyAction.create,
            EnumPolicyAction.update,
        ],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/content/presign/generate')
    async generate(
        @Body({ schema: TermPolicyContentPresignRequestSchema })
        body: TermPolicyContentPresignRequestDto
    ): Promise<IResponseReturn<IStorageSignedUpload>> {
        return this.termPolicyGenerateContentPresignByAdminUseCase.execute(
            body
        );
    }

    @Doc({ summary: 'update content of a term or policy by id' })
    @Response('termPolicy.updateContent')
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.termPolicy,
        action: [EnumPolicyAction.read, EnumPolicyAction.update],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/content/:termPolicyId/update')
    async updateContent(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Param('termPolicyId', { schema: DatabaseMongoIdSchema })
        termPolicyId: string,
        @Body({ schema: TermPolicyContentRequestSchema })
        body: TermPolicyContentRequestDto
    ): Promise<IResponseReturn<void>> {
        return this.termPolicyUpdateContentByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            termPolicyId,
            body
        );
    }

    @Doc({ summary: 'add content to a term or policy by id' })
    @Response('termPolicy.addContent')
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.termPolicy,
        action: [EnumPolicyAction.read, EnumPolicyAction.update],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/content/:termPolicyId/add')
    async addContent(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Param('termPolicyId', { schema: DatabaseMongoIdSchema })
        termPolicyId: string,
        @Body({ schema: TermPolicyContentRequestSchema })
        body: TermPolicyContentRequestDto
    ): Promise<IResponseReturn<void>> {
        return this.termPolicyAddContentByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            termPolicyId,
            body
        );
    }

    @Doc({ summary: 'remove content of a term or policy by id' })
    @Response('termPolicy.removeContent')
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.termPolicy,
        action: [EnumPolicyAction.read, EnumPolicyAction.update],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Delete('/content/:termPolicyId/:language/remove')
    async removeContent(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Param('termPolicyId', { schema: DatabaseMongoIdSchema })
        termPolicyId: string,
        @Param('language', { schema: MessageLanguageSchema })
        language: EnumMessageLanguage
    ): Promise<IResponseReturn<void>> {
        return this.termPolicyRemoveContentByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            termPolicyId,
            language
        );
    }

    @Doc({ summary: 'get content of a term or policy by id and language' })
    @Response('termPolicy.getContent', {
        schema: StorageSignedDownloadResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.termPolicy,
        action: [EnumPolicyAction.read],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/content/:termPolicyId/:language/get')
    async getContent(
        @Param('termPolicyId', { schema: DatabaseMongoIdSchema })
        termPolicyId: string,
        @Param('language', { schema: MessageLanguageSchema })
        language: EnumMessageLanguage
    ): Promise<IResponseReturn<IStorageSignedDownload>> {
        return this.termPolicyGetContentByAdminUseCase.execute(
            termPolicyId,
            language
        );
    }

    @Doc({ summary: 'publish a term or policy by id' })
    @Response('termPolicy.publish')
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.termPolicy,
        action: [EnumPolicyAction.read, EnumPolicyAction.update],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/publish/:termPolicyId')
    async publish(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Param('termPolicyId', { schema: DatabaseMongoIdSchema })
        termPolicyId: string
    ): Promise<IResponseReturn<void>> {
        return this.termPolicyPublishByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            termPolicyId
        );
    }

    @Doc({ summary: 'resend the publish email of a term or policy by id' })
    @Response('termPolicy.resendEmail')
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.termPolicy,
        action: [EnumPolicyAction.read, EnumPolicyAction.update],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/resend/:termPolicyId/email')
    async resendEmail(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Param('termPolicyId', { schema: DatabaseMongoIdSchema })
        termPolicyId: string
    ): Promise<IResponseReturn<void>> {
        return this.termPolicyResendEmailByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            termPolicyId
        );
    }
}
