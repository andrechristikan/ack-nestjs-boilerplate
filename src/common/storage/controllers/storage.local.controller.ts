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
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { RequestUploadTimeout } from '@common/request/constants/request.constant';
import { RequestTimeout } from '@common/request/decorators/request.decorator';
import { StorageLocalDriverProtected } from '@common/storage/decorators/storage.decorator';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { StorageKeyPathSchema } from '@common/storage/validations/storage.key-path.validation';
import {
    StorageCrossOriginResourcePolicy,
    StorageCrossOriginResourcePolicyHeaderName,
} from '@common/storage/constants/storage.constant';

@ApiExcludeController()
@StorageLocalDriverProtected()
@Controller({ path: 'storage', version: VERSION_NEUTRAL })
export class StorageLocalController {
    constructor(private readonly objectStorageService: ObjectStorageService) {}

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
        return this.objectStorageService.servePublic(key, req, res);
    }

    @Header(
        StorageCrossOriginResourcePolicyHeaderName,
        StorageCrossOriginResourcePolicy
    )
    @Get('private')
    async servePrivateSigned(
        @Req() req: Request,
        @Res({ passthrough: true }) res: Response
    ): Promise<StreamableFile | undefined> {
        return this.objectStorageService.serveSigned(
            EnumStorageDisk.private,
            req,
            res
        );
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
        return this.objectStorageService.serveSigned(
            EnumStorageDisk.public,
            req,
            res
        );
    }

    @RequestTimeout(RequestUploadTimeout)
    @Put('upload')
    async receivePublic(
        @Req() req: Request,
        @Res({ passthrough: true }) res: Response
    ): Promise<void> {
        await this.objectStorageService.receiveSigned(
            EnumStorageDisk.public,
            req,
            res
        );
    }

    @RequestTimeout(RequestUploadTimeout)
    @Put('private')
    async receivePrivate(
        @Req() req: Request,
        @Res({ passthrough: true }) res: Response
    ): Promise<void> {
        await this.objectStorageService.receiveSigned(
            EnumStorageDisk.private,
            req,
            res
        );
    }
}
