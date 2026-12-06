import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';
import { Doc } from '@common/doc/decorators/doc.decorator';
import { EnumFileExtensionImage } from '@common/file/enums/file.enum';
import { RequestUploadTimeout } from '@common/request/constants/request.constant';
import {
    RequestContext,
    RequestThrottleProtected,
    RequestTimeout,
} from '@common/request/decorators/request.decorator';
import { EnumRequestThrottleRoute } from '@common/request/enums/request.enum';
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
    StorageUploadSingle,
    StoredUpload,
} from '@common/storage/decorators/storage.decorator';
import { StorageSignedUploadResponseSchema } from '@common/storage/dtos/response/storage.signed-upload.response.dto';
import type {
    IStorageSignedUpload,
    IStoredAsset,
} from '@common/storage/interfaces/storage.interface';
import { EnumStorageVisibility } from '@generated/prisma-client/client';
import {
    ApiKeyContext,
    ApiKeyProtected,
} from '@modules/api-key/decorators/api-key.decorator';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import {
    AuthJwtAccessContext,
    AuthJwtAccessProtected,
    AuthJwtRefreshContext,
    AuthJwtRefreshProtected,
} from '@modules/auth/decorators/auth.jwt.decorator';
import { AuthTokenResponseSchema } from '@modules/auth/dtos/response/auth.token.response.dto';
import type {
    IAuthJwtAccessContext,
    IAuthJwtRefreshContext,
    IAuthToken,
} from '@modules/auth/interfaces/auth.interface';
import { FeatureFlagProtected } from '@modules/feature-flag/decorators/feature-flag.decorator';
import { EnumFeatureFlagKey } from '@modules/feature-flag/enums/feature-flag.enum';
import { TermPolicyAcceptanceProtected } from '@modules/term-policy/decorators/term-policy.decorator';
import {
    UserContext,
    UserProtected,
} from '@modules/user/decorators/user.decorator';
import type { UserAddMobileNumberRequestDto } from '@modules/user/dtos/request/user.add-mobile-number.request.dto';
import { UserAddMobileNumberRequestSchema } from '@modules/user/dtos/request/user.add-mobile-number.request.dto';
import type { UserChangePasswordRequestDto } from '@modules/user/dtos/request/user.change-password.request.dto';
import { UserChangePasswordRequestSchema } from '@modules/user/dtos/request/user.change-password.request.dto';
import type { UserClaimUsernameRequestDto } from '@modules/user/dtos/request/user.claim-username.request.dto';
import { UserClaimUsernameRequestSchema } from '@modules/user/dtos/request/user.claim-username.request.dto';
import type { UserDeleteMobileNumberRequestDto } from '@modules/user/dtos/request/user.delete-mobile-number.request.dto';
import { UserDeleteMobileNumberRequestSchema } from '@modules/user/dtos/request/user.delete-mobile-number.request.dto';
import type { UserGeneratePhotoProfileRequestDto } from '@modules/user/dtos/request/user.generate-photo-profile.request.dto';
import { UserGeneratePhotoProfileRequestSchema } from '@modules/user/dtos/request/user.generate-photo-profile.request.dto';
import type { UserReauthenticationSendRequestDto } from '@modules/user/dtos/request/user.reauthentication-send.request.dto';
import { UserReauthenticationSendRequestSchema } from '@modules/user/dtos/request/user.reauthentication-send.request.dto';
import type { UserSocialListRequestDto } from '@modules/user/dtos/request/user.social-list.request.dto';
import { UserSocialListRequestSchema } from '@modules/user/dtos/request/user.social-list.request.dto';
import type { UserUpdateMobileNumberRequestDto } from '@modules/user/dtos/request/user.update-mobile-number.request.dto';
import { UserUpdateMobileNumberRequestSchema } from '@modules/user/dtos/request/user.update-mobile-number.request.dto';
import type { UserUpdateProfilePhotoRequestDto } from '@modules/user/dtos/request/user.update-profile-photo.request.dto';
import { UserUpdateProfilePhotoRequestSchema } from '@modules/user/dtos/request/user.update-profile-photo.request.dto';
import type { UserUpdateProfileRequestDto } from '@modules/user/dtos/request/user.update-profile.request.dto';
import { UserUpdateProfileRequestSchema } from '@modules/user/dtos/request/user.update-profile.request.dto';
import type { UserVerifyMobileNumberRequestDto } from '@modules/user/dtos/request/user.verify-mobile-number.request.dto';
import { UserVerifyMobileNumberRequestSchema } from '@modules/user/dtos/request/user.verify-mobile-number.request.dto';
import { UserMobileNumberResponseSchema } from '@modules/user/dtos/response/user.mobile-number.response.dto';
import type { UserProfileResponseDto } from '@modules/user/dtos/response/user.profile.response.dto';
import { UserProfileResponseSchema } from '@modules/user/dtos/response/user.profile.response.dto';
import { UserSocialResponseSchema } from '@modules/user/dtos/response/user.social.response.dto';
import type {
    IUserContext,
    IUserMobileNumber,
    IUserSocialList,
} from '@modules/user/interfaces/user.interface';
import { UserAddMobileNumberUseCase } from '@modules/user/use-cases/user.add-mobile-number.use-case';
import { UserChangePasswordUseCase } from '@modules/user/use-cases/user.change-password.use-case';
import { UserClaimUsernameUseCase } from '@modules/user/use-cases/user.claim-username.use-case';
import { UserDeleteMobileNumberUseCase } from '@modules/user/use-cases/user.delete-mobile-number.use-case';
import { UserDeletePhotoProfileUseCase } from '@modules/user/use-cases/user.delete-photo-profile.use-case';
import { UserGeneratePhotoProfilePresignUseCase } from '@modules/user/use-cases/user.generate-photo-profile-presign.use-case';
import { UserGetProfileUseCase } from '@modules/user/use-cases/user.get-profile.use-case';
import { UserGetSocialListCursorUseCase } from '@modules/user/use-cases/user.get-social-list-cursor.use-case';
import { UserLogoutUseCase } from '@modules/user/use-cases/user.logout.use-case';
import { UserRefreshUseCase } from '@modules/user/use-cases/user.refresh.use-case';
import { UserSendReauthenticationOtpUseCase } from '@modules/user/use-cases/user.send-reauthentication-otp.use-case';
import { UserSendVerificationMobileNumberUseCase } from '@modules/user/use-cases/user.send-verification-mobile-number.use-case';
import { UserUpdateMobileNumberUseCase } from '@modules/user/use-cases/user.update-mobile-number.use-case';
import { UserUpdatePhotoProfileUseCase } from '@modules/user/use-cases/user.update-photo-profile.use-case';
import { UserUpdateProfileUseCase } from '@modules/user/use-cases/user.update-profile.use-case';
import { UserUploadPhotoProfileUseCase } from '@modules/user/use-cases/user.upload-photo-profile.use-case';
import { UserVerifyMobileNumberUseCase } from '@modules/user/use-cases/user.verify-mobile-number.use-case';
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

@ApiTags('modules.shared.user')
@Controller({
    version: '1',
    path: '/user',
})
export class UserSharedController {
    constructor(
        private readonly userRefreshUseCase: UserRefreshUseCase,
        private readonly userGetProfileUseCase: UserGetProfileUseCase,
        private readonly userGetSocialListCursorUseCase: UserGetSocialListCursorUseCase,
        private readonly userUpdateProfileUseCase: UserUpdateProfileUseCase,
        private readonly userGeneratePhotoProfilePresignUseCase: UserGeneratePhotoProfilePresignUseCase,
        private readonly userUpdatePhotoProfileUseCase: UserUpdatePhotoProfileUseCase,
        private readonly userDeletePhotoProfileUseCase: UserDeletePhotoProfileUseCase,
        private readonly userUploadPhotoProfileUseCase: UserUploadPhotoProfileUseCase,
        private readonly userChangePasswordUseCase: UserChangePasswordUseCase,
        private readonly userAddMobileNumberUseCase: UserAddMobileNumberUseCase,
        private readonly userUpdateMobileNumberUseCase: UserUpdateMobileNumberUseCase,
        private readonly userDeleteMobileNumberUseCase: UserDeleteMobileNumberUseCase,
        private readonly userSendVerificationMobileNumberUseCase: UserSendVerificationMobileNumberUseCase,
        private readonly userVerifyMobileNumberUseCase: UserVerifyMobileNumberUseCase,
        private readonly userClaimUsernameUseCase: UserClaimUsernameUseCase,
        private readonly userLogoutUseCase: UserLogoutUseCase,
        private readonly userSendReauthenticationOtpUseCase: UserSendReauthenticationOtpUseCase
    ) {}

    @Doc({ summary: 'refresh token' })
    @Response('user.refresh', { schema: AuthTokenResponseSchema })
    @UserProtected()
    @RequestThrottleProtected({
        user: true,
        route: EnumRequestThrottleRoute.relaxed,
    })
    @AuthJwtRefreshProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/refresh')
    async refresh(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtRefreshContext() authContext: IAuthJwtRefreshContext,
        @UserContext() userContext: IUserContext
    ): Promise<IResponseReturn<IAuthToken>> {
        return this.userRefreshUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext
        );
    }

    @Doc({ summary: 'get profile' })
    @Response('user.profile', { schema: UserProfileResponseSchema })
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/profile/get')
    async profile(
        @UserContext() userContext: IUserContext
    ): Promise<IResponseReturn<UserProfileResponseDto>> {
        return this.userGetProfileUseCase.execute(userContext);
    }

    @Doc({
        summary: 'get linked social providers',
        description: 'orderBy presets: latest (createdAt descending, default).',
    })
    @ResponsePagination('user.socialList', {
        schema: UserSocialResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/social/list')
    async getSocialList(
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Query({ schema: UserSocialListRequestSchema })
        query: UserSocialListRequestDto
    ): Promise<IResponsePaginationReturn<IUserSocialList>> {
        return this.userGetSocialListCursorUseCase.execute(authContext, query);
    }

    @Doc({ summary: 'update profile' })
    @Response('user.updateProfile')
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/profile/update')
    async updateProfile(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Body({ schema: UserUpdateProfileRequestSchema })
        body: UserUpdateProfileRequestDto
    ): Promise<IResponseReturn<void>> {
        return this.userUpdateProfileUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            body
        );
    }

    @Doc({ summary: 'generate upload photo profile presign' })
    @Response('user.generatePhotoProfilePresign', {
        schema: StorageSignedUploadResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({
        user: true,
        route: EnumRequestThrottleRoute.moderate,
    })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/profile/photo/presign/generate')
    async generatePhotoProfilePresign(
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Body({ schema: UserGeneratePhotoProfileRequestSchema })
        body: UserGeneratePhotoProfileRequestDto
    ): Promise<IResponseReturn<IStorageSignedUpload>> {
        return this.userGeneratePhotoProfilePresignUseCase.execute(
            authContext,
            body
        );
    }

    @Doc({ summary: 'update photo profile' })
    @Response('user.updatePhotoProfile')
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/profile/photo/update')
    async updatePhotoProfile(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Body({ schema: UserUpdateProfilePhotoRequestSchema })
        body: UserUpdateProfilePhotoRequestDto
    ): Promise<IResponseReturn<void>> {
        return this.userUpdatePhotoProfileUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            body
        );
    }

    @Doc({ summary: 'delete profile photo' })
    @Response('user.deletePhotoProfile')
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Delete('/profile/photo/delete')
    async deletePhotoProfile(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext
    ): Promise<IResponseReturn<void>> {
        return this.userDeletePhotoProfileUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext
        );
    }

    @Doc({ summary: 'upload photo profile' })
    @Response('user.uploadPhotoProfile')
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({
        user: true,
        route: EnumRequestThrottleRoute.moderate,
    })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @StorageUploadSingle({
        fieldName: 'file',
        visibility: EnumStorageVisibility.public,
        scopePrefixPatternConfigKey: 'user.photo.scopePrefixPattern',
        maxSizeInBytesConfigKey: 'user.photo.maxSizeInBytes',
        extensions: Object.values(EnumFileExtensionImage),
    })
    @RequestTimeout(RequestUploadTimeout)
    @HttpCode(HttpStatus.OK)
    @Post('/profile/photo/upload')
    async uploadPhotoProfile(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @StoredUpload() file: IStoredAsset
    ): Promise<IResponseReturn<void>> {
        return this.userUploadPhotoProfileUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            file
        );
    }

    @Doc({ summary: 'change password' })
    @Response('user.changePassword')
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @FeatureFlagProtected(EnumFeatureFlagKey.changePassword)
    @RequestThrottleProtected({
        user: true,
        route: EnumRequestThrottleRoute.strict,
    })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/password/change')
    async changePassword(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Body({ schema: UserChangePasswordRequestSchema })
        body: UserChangePasswordRequestDto
    ): Promise<IResponseReturn<void>> {
        return this.userChangePasswordUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            body
        );
    }

    @Doc({ summary: 'user add mobile number' })
    @Response('user.addMobileNumber', {
        schema: UserMobileNumberResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({
        user: true,
        route: EnumRequestThrottleRoute.strict,
    })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/mobile-number/add')
    async addMobileNumber(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Body({ schema: UserAddMobileNumberRequestSchema })
        body: UserAddMobileNumberRequestDto
    ): Promise<IResponseReturn<IUserMobileNumber>> {
        return this.userAddMobileNumberUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            body
        );
    }

    @Doc({ summary: 'user update mobile number' })
    @Response('user.updateMobileNumber', {
        schema: UserMobileNumberResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({
        user: true,
        route: EnumRequestThrottleRoute.strict,
    })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/mobile-number/:mobileNumberId/update')
    async updateMobileNumber(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Param('mobileNumberId', { schema: DatabaseMongoIdSchema })
        mobileNumberId: string,
        @Body({ schema: UserUpdateMobileNumberRequestSchema })
        body: UserUpdateMobileNumberRequestDto
    ): Promise<IResponseReturn<IUserMobileNumber>> {
        return this.userUpdateMobileNumberUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            mobileNumberId,
            body
        );
    }

    @Doc({ summary: 'user delete mobile number' })
    @Response('user.deleteMobileNumber')
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({
        user: true,
        route: EnumRequestThrottleRoute.strict,
    })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/mobile-number/:mobileNumberId/delete')
    async deleteMobileNumber(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Param('mobileNumberId', { schema: DatabaseMongoIdSchema })
        mobileNumberId: string,
        @Body({ schema: UserDeleteMobileNumberRequestSchema })
        body: UserDeleteMobileNumberRequestDto
    ): Promise<IResponseReturn<void>> {
        return this.userDeleteMobileNumberUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            mobileNumberId,
            body
        );
    }

    @Doc({ summary: 'send a verification code to a user mobile number' })
    @Response('user.sendVerificationMobileNumber')
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({
        user: true,
        route: EnumRequestThrottleRoute.strict,
    })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/mobile-number/:mobileNumberId/verification/send')
    async sendVerificationMobileNumber(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Param('mobileNumberId', { schema: DatabaseMongoIdSchema })
        mobileNumberId: string
    ): Promise<IResponseReturn<void>> {
        return this.userSendVerificationMobileNumberUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            mobileNumberId
        );
    }

    @Doc({ summary: 'verify a user mobile number with its code' })
    @Response('user.verifyMobileNumber')
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({
        user: true,
        route: EnumRequestThrottleRoute.strict,
    })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/mobile-number/:mobileNumberId/verify')
    async verifyMobileNumber(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Param('mobileNumberId', { schema: DatabaseMongoIdSchema })
        mobileNumberId: string,
        @Body({ schema: UserVerifyMobileNumberRequestSchema })
        body: UserVerifyMobileNumberRequestDto
    ): Promise<IResponseReturn<void>> {
        return this.userVerifyMobileNumberUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            mobileNumberId,
            body
        );
    }

    @Doc({
        summary:
            'send a one-time code by email for one sensitive action; for an account with no password and no mfa',
    })
    @Response('user.sendReauthenticationOtp')
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({
        user: true,
        route: EnumRequestThrottleRoute.strict,
    })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/reauthentication/send')
    async sendReauthenticationOtp(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Body({ schema: UserReauthenticationSendRequestSchema })
        body: UserReauthenticationSendRequestDto
    ): Promise<IResponseReturn<void>> {
        return this.userSendReauthenticationOtpUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            body
        );
    }

    @Doc({ summary: 'user claim username' })
    @Response('user.claimUsername')
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({
        user: true,
        route: EnumRequestThrottleRoute.moderate,
    })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/username/claim')
    async claimUsername(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Body({ schema: UserClaimUsernameRequestSchema })
        body: UserClaimUsernameRequestDto
    ): Promise<IResponseReturn<void>> {
        return this.userClaimUsernameUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            body
        );
    }

    @Doc({
        summary:
            'logout from current session, invalidating the access token and deleting the session.',
    })
    @Response('user.logout')
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/logout')
    async logout(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext
    ): Promise<IResponseReturn<void>> {
        return this.userLogoutUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext
        );
    }
}
