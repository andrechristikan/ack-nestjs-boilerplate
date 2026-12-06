import type { DatabaseIdResponseDto } from '@common/database/dtos/response/database.id.response.dto';
import { DatabaseIdResponseSchema } from '@common/database/dtos/response/database.id.response.dto';
import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';
import { Doc } from '@common/doc/decorators/doc.decorator';
import { FileImportSingle } from '@common/file/decorators/file.decorator';
import { EnumFileExtensionDocument } from '@common/file/enums/file.enum';
import { FileCsvParsePipe } from '@common/file/pipes/file.csv-parse.pipe';
import { FileCsvValidationPipe } from '@common/file/pipes/file.csv-validation.pipe';
import { FileExtensionPipe } from '@common/file/pipes/file.extension.pipe';
import { FileRequiredPipe } from '@common/file/pipes/file.required.pipe';
import { RequestUploadTimeout } from '@common/request/constants/request.constant';
import {
    RequestContext,
    RequestThrottleProtected,
    RequestTimeout,
} from '@common/request/decorators/request.decorator';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import {
    Response,
    ResponsePagination,
} from '@common/response/decorators/response.decorator';
import type {
    IResponsePaginationReturn,
    IResponseReturn,
} from '@common/response/interfaces/response.interface';
import {
    EnumPolicyAction,
    EnumPolicySubject,
    EnumRoleType,
} from '@generated/prisma-client/client';
import {
    ApiKeyContext,
    ApiKeyProtected,
} from '@modules/api-key/decorators/api-key.decorator';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import {
    AuthJwtAccessContext,
    AuthJwtAccessProtected,
} from '@modules/auth/decorators/auth.jwt.decorator';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import { PolicyProtected } from '@modules/policy/decorators/policy.decorator';
import { RoleProtected } from '@modules/role/decorators/role.decorator';
import { TermPolicyAcceptanceProtected } from '@modules/term-policy/decorators/term-policy.decorator';
import {
    UserContext,
    UserProtected,
} from '@modules/user/decorators/user.decorator';
import type { UserCreateRequestDto } from '@modules/user/dtos/request/user.create.request.dto';
import { UserCreateRequestSchema } from '@modules/user/dtos/request/user.create.request.dto';
import type { UserExportRequestDto } from '@modules/user/dtos/request/user.export.request.dto';
import { UserExportRequestSchema } from '@modules/user/dtos/request/user.export.request.dto';
import type { UserImportRequestDto } from '@modules/user/dtos/request/user.import.request.dto';
import { UserImportRequestSchema } from '@modules/user/dtos/request/user.import.request.dto';
import type { UserListRequestDto } from '@modules/user/dtos/request/user.list.request.dto';
import { UserListRequestSchema } from '@modules/user/dtos/request/user.list.request.dto';
import type { UserUpdateStatusRequestDto } from '@modules/user/dtos/request/user.update-status.request.dto';
import { UserUpdateStatusRequestSchema } from '@modules/user/dtos/request/user.update-status.request.dto';
import type { UserExportResponseDto } from '@modules/user/dtos/response/user.export.response.dto';
import { UserExportResponseSchema } from '@modules/user/dtos/response/user.export.response.dto';
import type { UserImportResponseDto } from '@modules/user/dtos/response/user.import.response.dto';
import { UserImportResponseSchema } from '@modules/user/dtos/response/user.import.response.dto';
import type { UserListResponseDto } from '@modules/user/dtos/response/user.list.response.dto';
import { UserListResponseSchema } from '@modules/user/dtos/response/user.list.response.dto';
import type { UserProfileResponseDto } from '@modules/user/dtos/response/user.profile.response.dto';
import { UserProfileResponseSchema } from '@modules/user/dtos/response/user.profile.response.dto';
import type { IUserContext } from '@modules/user/interfaces/user.interface';
import { UserCreateByAdminUseCase } from '@modules/user/use-cases/user.create-by-admin.use-case';
import { UserExportByAdminUseCase } from '@modules/user/use-cases/user.export-by-admin.use-case';
import { UserGetListOffsetByAdminUseCase } from '@modules/user/use-cases/user.get-list-offset-by-admin.use-case';
import { UserGetOneUseCase } from '@modules/user/use-cases/user.get-one.use-case';
import { UserImportByAdminUseCase } from '@modules/user/use-cases/user.import-by-admin.use-case';
import { UserUpdatePasswordByAdminUseCase } from '@modules/user/use-cases/user.update-password-by-admin.use-case';
import { UserUpdateStatusByAdminUseCase } from '@modules/user/use-cases/user.update-status-by-admin.use-case';
import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Patch,
    Post,
    Put,
    Query,
    UploadedFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('modules.admin.user')
@Controller({
    version: '1',
    path: '/user',
})
export class UserAdminController {
    constructor(
        private readonly userGetListOffsetByAdminUseCase: UserGetListOffsetByAdminUseCase,
        private readonly userGetOneUseCase: UserGetOneUseCase,
        private readonly userCreateByAdminUseCase: UserCreateByAdminUseCase,
        private readonly userUpdateStatusByAdminUseCase: UserUpdateStatusByAdminUseCase,
        private readonly userUpdatePasswordByAdminUseCase: UserUpdatePasswordByAdminUseCase,
        private readonly userImportByAdminUseCase: UserImportByAdminUseCase,
        private readonly userExportByAdminUseCase: UserExportByAdminUseCase
    ) {}

    @Doc({
        summary: 'get all users',
        description:
            'orderBy presets: latest (createdAt descending, default), name (name ascending).',
    })
    @ResponsePagination('user.list', { schema: UserListResponseSchema })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.user,
        action: [EnumPolicyAction.read],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/list')
    async list(
        @Query({ schema: UserListRequestSchema }) query: UserListRequestDto
    ): Promise<IResponsePaginationReturn<UserListResponseDto>> {
        return this.userGetListOffsetByAdminUseCase.execute(query);
    }

    @Doc({ summary: 'get detail an user' })
    @Response('user.get', { schema: UserProfileResponseSchema })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.user,
        action: [EnumPolicyAction.read],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/get/:userId')
    async get(
        @Param('userId', { schema: DatabaseMongoIdSchema })
        userId: string
    ): Promise<IResponseReturn<UserProfileResponseDto>> {
        return this.userGetOneUseCase.execute(userId);
    }

    @Doc({ summary: 'create a user' })
    @Response('user.create', { schema: DatabaseIdResponseSchema })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.user,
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
        @UserContext() userContext: IUserContext,
        @Body({ schema: UserCreateRequestSchema })
        body: UserCreateRequestDto
    ): Promise<IResponseReturn<DatabaseIdResponseDto>> {
        return this.userCreateByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            body
        );
    }

    @Doc({ summary: 'update status of user' })
    @Response('user.updateStatus')
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.user,
        action: [EnumPolicyAction.read, EnumPolicyAction.update],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/update/:userId/status')
    async updateStatus(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Param('userId', { schema: DatabaseMongoIdSchema })
        userId: string,
        @Body({ schema: UserUpdateStatusRequestSchema })
        body: UserUpdateStatusRequestDto
    ): Promise<IResponseReturn<void>> {
        return this.userUpdateStatusByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            userId,
            body
        );
    }

    @Doc({ summary: 'update password of user' })
    @Response('user.updatePassword')
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.user,
        action: [EnumPolicyAction.read, EnumPolicyAction.update],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/update/:userId/password')
    async updatePassword(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Param('userId', { schema: DatabaseMongoIdSchema })
        userId: string
    ): Promise<IResponseReturn<void>> {
        return this.userUpdatePasswordByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            userId
        );
    }

    @Doc({ summary: 'import users via csv file' })
    @Response('user.import', { schema: UserImportResponseSchema })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.user,
        action: [EnumPolicyAction.read, EnumPolicyAction.create],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @FileImportSingle()
    @RequestTimeout(RequestUploadTimeout)
    @HttpCode(HttpStatus.OK)
    @Post('/import')
    async import(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UploadedFile(
            FileRequiredPipe(),
            FileExtensionPipe([EnumFileExtensionDocument.csv]),
            FileCsvParsePipe,
            FileCsvValidationPipe(UserImportRequestSchema, {
                maxDataImportConfigKey: 'user.maxDataImport',
            })
        )
        data: UserImportRequestDto[]
    ): Promise<IResponseReturn<UserImportResponseDto>> {
        return this.userImportByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            data
        );
    }

    @Doc({ summary: 'export users via csv file' })
    @Response('user.export', { schema: UserExportResponseSchema })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.user,
        action: [EnumPolicyAction.read],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/export')
    async export(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Query({ schema: UserExportRequestSchema })
        query: UserExportRequestDto
    ): Promise<IResponseReturn<UserExportResponseDto>> {
        return this.userExportByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            query
        );
    }
}
