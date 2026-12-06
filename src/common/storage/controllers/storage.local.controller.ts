import {
    Controller,
    Get,
    Header,
    Param,
    Put,
    Req,
    Res,
    StreamableFile,
    VERSION_NEUTRAL,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
    InjectDisk,
    StorageDisk,
    receiveSignedUpload,
    serveFile,
    serveSignedUrl,
} from '@nestjs/storage';
import { EnumStorageVisibility } from '@generated/prisma-client/client';
import { RequestUploadTimeout } from '@common/request/constants/request.constant';
import { RequestTimeout } from '@common/request/decorators/request.decorator';
import { StorageLocalDriverProtected } from '@common/storage/decorators/storage.decorator';
import { StorageKeyPathSchema } from '@common/storage/validations/storage.key-path.validation';
import {
    StorageCrossOriginResourcePolicy,
    StorageCrossOriginResourcePolicyHeaderName,
    StoragePublicCacheControl,
} from '@common/storage/constants/storage.constant';

@ApiExcludeController()
@StorageLocalDriverProtected()
@Controller({ path: 'storage', version: VERSION_NEUTRAL })
export class StorageLocalController {
    constructor(
        @InjectDisk(EnumStorageVisibility.public)
        private readonly publicDisk: StorageDisk,
        @InjectDisk(EnumStorageVisibility.private)
        private readonly privateDisk: StorageDisk
    ) {}

    @Header(
        StorageCrossOriginResourcePolicyHeaderName,
        StorageCrossOriginResourcePolicy
    )
    @Get('public/*key')
    async servePublic(
        @Param('key', { schema: StorageKeyPathSchema }) key: string,
        @Req() req: Request,
        @Res({ passthrough: true }) res: Response
    ): Promise<StreamableFile | undefined> {
        return serveFile(this.publicDisk, key, {
            req,
            res,
            disposition: 'inline',
            cacheControl: StoragePublicCacheControl,
        });
    }

    @Header(
        StorageCrossOriginResourcePolicyHeaderName,
        StorageCrossOriginResourcePolicy
    )
    @Get('private')
    async servePrivate(
        @Req() req: Request,
        @Res({ passthrough: true }) res: Response
    ): Promise<StreamableFile | undefined> {
        return serveSignedUrl(this.privateDisk, { req, res });
    }

    @Header(
        StorageCrossOriginResourcePolicyHeaderName,
        StorageCrossOriginResourcePolicy
    )
    @Get('upload')
    async servePublicSigned(
        @Req() req: Request,
        @Res({ passthrough: true }) res: Response
    ): Promise<StreamableFile | undefined> {
        return serveSignedUrl(this.publicDisk, { req, res });
    }

    @RequestTimeout(RequestUploadTimeout)
    @Put('upload')
    async receivePublic(
        @Req() req: Request,
        @Res({ passthrough: true }) res: Response
    ): Promise<void> {
        await receiveSignedUpload(this.publicDisk, { req, res });
    }
}
