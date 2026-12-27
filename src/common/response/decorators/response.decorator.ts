import {
    HttpStatus,
    RequestMethod,
    SetMetadata,
    UseInterceptors,
    applyDecorators,
} from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { ApiProduces, ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { DocErrors } from '@common/doc/decorators/doc.decorator';
import { FileExtensionContract } from '@common/file/contracts/file.extension.contract';
import { EnumFileExtensionDocument } from '@common/file/enums/file.enum';
import {
    ResponseDocErrors,
    ResponseFileDocErrors,
    ResponseMessagePathMetaKey,
    ResponsePaginationDocErrors,
    ResponseSchemaMetaKey,
} from '@common/response/constants/response.constant';
import { ResponseFileInterceptor } from '@common/response/interceptors/response.file.interceptor';
import { ResponseInterceptor } from '@common/response/interceptors/response.interceptor';
import { ResponsePaginationInterceptor } from '@common/response/interceptors/response.pagination.interceptor';
import { ResponsePaginationSchema } from '@common/response/dtos/response.pagination.dto';
import type {
    IResponseFileInterceptorOptions,
    IResponseOptions,
} from '@common/response/interfaces/response.interface';
import { EnumRequestContentType } from '@common/request/enums/request.enum';

/** @public */
export function Response(
    messagePath: string,
    options?: IResponseOptions
): MethodDecorator {
    return (target, propertyKey, descriptor): void => {
        const handler = descriptor.value as unknown;
        let httpStatus: HttpStatus = HttpStatus.OK;
        if (typeof handler === 'function') {
            const httpCode =
                (Reflect.getMetadata(HTTP_CODE_METADATA, handler) as
                    number | undefined) ?? null;
            if (httpCode !== null) {
                httpStatus = httpCode;
            } else {
                const method = Reflect.getMetadata(METHOD_METADATA, handler) as
                    RequestMethod | undefined;
                if (method === RequestMethod.POST) {
                    httpStatus = HttpStatus.CREATED;
                }
            }
        }

        const decorators: Array<
            ClassDecorator | MethodDecorator | PropertyDecorator
        > = [
            UseInterceptors(ResponseInterceptor),
            SetMetadata(ResponseMessagePathMetaKey, messagePath),
            ApiProduces(EnumRequestContentType.json),
            DocErrors(
                {
                    httpStatus,
                    messagePath,
                    statusCode: httpStatus,
                    ...(options?.schema
                        ? { schema: options.schema as z.ZodType }
                        : {}),
                },
                ...ResponseDocErrors
            ),
        ];

        if (options?.schema) {
            decorators.push(SetMetadata(ResponseSchemaMetaKey, options.schema));
        }

        applyDecorators(...decorators)(target, propertyKey, descriptor);
    };
}

/** @public */
export function ResponsePagination(
    messagePath: string,
    options: { schema: StandardSchemaV1 }
): MethodDecorator {
    const decorators: Array<
        ClassDecorator | MethodDecorator | PropertyDecorator
    > = [
        UseInterceptors(ResponsePaginationInterceptor),
        SetMetadata(ResponseMessagePathMetaKey, messagePath),
        SetMetadata(ResponseSchemaMetaKey, options.schema),
        ApiProduces(EnumRequestContentType.json),
        DocErrors(
            {
                httpStatus: HttpStatus.OK,
                messagePath,
                statusCode: HttpStatus.OK,
                baseSchema: ResponsePaginationSchema,
                schema: z.array(options.schema as z.ZodType).meta({
                    description: 'Page of result items',
                    example: [],
                }),
            },
            ...ResponsePaginationDocErrors
        ),
    ];

    return applyDecorators(...decorators);
}

/** @public */
export function ResponseFile(
    options?: IResponseFileInterceptorOptions & {
        extension?: EnumFileExtensionDocument;
    }
): MethodDecorator {
    return (target, propertyKey, descriptor): void => {
        const handler = descriptor.value as unknown;
        let httpStatus: HttpStatus = HttpStatus.OK;
        if (typeof handler === 'function') {
            const httpCode =
                (Reflect.getMetadata(HTTP_CODE_METADATA, handler) as
                    number | undefined) ?? null;
            if (httpCode !== null) {
                httpStatus = httpCode;
            } else {
                const method = Reflect.getMetadata(METHOD_METADATA, handler) as
                    RequestMethod | undefined;
                if (method === RequestMethod.POST) {
                    httpStatus = HttpStatus.CREATED;
                }
            }
        }

        const extension = options?.extension ?? EnumFileExtensionDocument.csv;
        const maxDataExportConfigKey = options?.maxDataExportConfigKey ?? null;
        const { mediaType } = FileExtensionContract[extension];

        applyDecorators(
            UseInterceptors(
                ResponseFileInterceptor({
                    ...(maxDataExportConfigKey !== null && {
                        maxDataExportConfigKey,
                    }),
                })
            ),
            ApiResponse({
                description: httpStatus.toString(),
                status: httpStatus,
                content: {
                    [mediaType]: {
                        schema: { type: 'string', format: 'binary' },
                    },
                },
            }),
            DocErrors(...ResponseFileDocErrors)
        )(target, propertyKey, descriptor);
    };
}
