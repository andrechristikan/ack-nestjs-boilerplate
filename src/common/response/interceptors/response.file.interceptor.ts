import { Injectable, StreamableFile, mixin } from '@nestjs/common';
import type {
    CallHandler,
    ExecutionContext,
    NestInterceptor,
    Type,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { FileService } from '@common/file/services/file.service';
import type {
    IResponseFileInterceptorOptions,
    IResponseFileReturn,
} from '@common/response/interfaces/response.interface';
import { EnumFileExtensionDocument } from '@common/file/enums/file.enum';
import { FileExceedMaxDataExportException } from '@common/file/exceptions/file.exceed-max-data-export.exception';
import { FileExceedMaxSizeExportException } from '@common/file/exceptions/file.exceed-max-size-export.exception';
import { ResponseFileMediaTypes } from '@common/response/constants/response.constant';
import { ResponseMetadataService } from '@common/response/services/response.metadata.service';
import { ResponseFileDataInvalidException } from '@common/response/exceptions/response.file-data-invalid.exception';
import { EnumRequestContentType } from '@common/request/enums/request.enum';

/** Takes config keys, not values: it runs at decoration time, before config resolves. */
export function ResponseFileInterceptor(
    options?: IResponseFileInterceptorOptions
): Type<NestInterceptor> {
    @Injectable()
    class MixinResponseFileInterceptor implements NestInterceptor {
        private readonly filenameExportPattern: string;
        private readonly maxSizeExportInBytes: number;
        private readonly maxDataExport: number;

        constructor(
            private readonly fileService: FileService,
            private readonly helperDateService: HelperDateService,
            private readonly helperStringService: HelperStringService,
            private readonly responseMetadataService: ResponseMetadataService,
            private readonly configService: ConfigService
        ) {
            this.filenameExportPattern = this.configService.get<string>(
                'response.filenameExportPattern'
            )!;
            this.maxSizeExportInBytes = this.configService.get<number>(
                'file.maxSizeExportInBytes'
            )!;
            this.maxDataExport = this.configService.get<number>(
                options?.maxDataExportConfigKey ?? 'file.maxDataExport'
            )!;
        }

        private handleFileResponse(responseData: IResponseFileReturn): Buffer {
            if (responseData.extension === EnumFileExtensionDocument.csv) {
                return Buffer.from(responseData.data, 'utf-8');
            } else if (
                responseData.extension === EnumFileExtensionDocument.pdf
            ) {
                return responseData.data;
            }

            return Buffer.from([]);
        }

        private validateDataResponse(
            responseData: IResponseFileReturn | null
        ): void {
            if (!responseData) {
                throw new ResponseFileDataInvalidException();
            }

            if (responseData.extension === EnumFileExtensionDocument.csv) {
                this.validateCsvResponse(responseData);
            } else if (
                responseData.extension === EnumFileExtensionDocument.pdf
            ) {
                this.validatePdfResponse(responseData);
            }
        }

        private validateCsvResponse(responseData: IResponseFileReturn): void {
            if (!responseData.data || typeof responseData.data !== 'string') {
                throw new ResponseFileDataInvalidException();
            }
        }

        private validatePdfResponse(responseData: IResponseFileReturn): void {
            if (!responseData.data || !(responseData.data instanceof Buffer)) {
                throw new ResponseFileDataInvalidException();
            }
        }

        private countDataRows(responseData: IResponseFileReturn): number {
            if (responseData.extension === EnumFileExtensionDocument.csv) {
                const rows = this.fileService.readCsv(responseData.data);

                return rows.length;
            }

            return 0;
        }

        private createTimestamp(): number {
            const today = this.helperDateService.now();
            return this.helperDateService.getTimestamp(today);
        }

        private createDefaultFilename(
            extension: EnumFileExtensionDocument
        ): string {
            const timestamp = this.createTimestamp();

            return this.helperStringService.fillPattern(
                this.filenameExportPattern,
                {
                    timestamp: String(timestamp),
                    extension,
                }
            );
        }

        private createDisposition(filename: string, fallback: string): string {
            const sanitizedFilename =
                this.fileService.sanitizeFilename(filename);
            const ascii =
                sanitizedFilename === '' ? fallback : sanitizedFilename;

            return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
        }

        intercept(
            context: ExecutionContext,
            next: CallHandler
        ): Observable<Promise<StreamableFile>> {
            if (context.getType() === 'http') {
                return next.handle().pipe(
                    map(async (res: Promise<IResponseFileReturn>) => {
                        const ctx = context.switchToHttp();
                        const response: Response = ctx.getResponse();

                        const responseData = await res;
                        this.validateDataResponse(responseData);

                        const dataRows = this.countDataRows(responseData);
                        if (dataRows > this.maxDataExport) {
                            throw new FileExceedMaxDataExportException();
                        }

                        const fileBuffer: Buffer =
                            this.handleFileResponse(responseData);

                        if (fileBuffer.length > this.maxSizeExportInBytes) {
                            throw new FileExceedMaxSizeExportException();
                        }

                        const defaultFilename = this.createDefaultFilename(
                            responseData.extension
                        );
                        const filename =
                            responseData.filename ?? defaultFilename;
                        const mimeFromFilename =
                            this.fileService.extractMimeFromFilename(filename);
                        const mime =
                            mimeFromFilename ===
                            ResponseFileMediaTypes[
                                EnumFileExtensionDocument.csv
                            ]
                                ? 'text/csv; charset=utf-8'
                                : (mimeFromFilename ??
                                  EnumRequestContentType.octetStream);

                        const metadata = this.responseMetadataService.create();
                        this.responseMetadataService.setHeaders(
                            response,
                            metadata
                        );

                        const disposition = this.createDisposition(
                            filename,
                            defaultFilename
                        );

                        return new StreamableFile(fileBuffer, {
                            type: mime,
                            disposition,
                            length: fileBuffer.length,
                        });
                    })
                );
            }

            return next.handle();
        }
    }

    return mixin(MixinResponseFileInterceptor);
}
