import {
    FileNonPrintableRegex,
    FileUnsafeFilenameCharRegex,
} from '@common/file/constants/file.constant';
import { Injectable } from '@nestjs/common';
import { FileExtensionContract } from '@common/file/contracts/file.extension.contract';
import type { EnumFileExtension } from '@common/file/enums/file.enum';
import type { IFileRandomFilenameOptions } from '@common/file/interfaces/file.interface';
import { FileExceedMaxDataImportException } from '@common/file/exceptions/file.exceed-max-data-import.exception';
import { FileImportException } from '@common/file/exceptions/file.import.exception';
import { FileRequiredExtractFirstException } from '@common/file/exceptions/file.required-extract-first.exception';
import { HelperArrayService } from '@common/helper/services/helper.array.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import type { IMessageValidationImportErrorParam } from '@common/message/interfaces/message.interface';
import { ConfigService } from '@nestjs/config';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { isUtf8 } from 'node:buffer';
import Papa from 'papaparse';
import { fileTypeFromBuffer } from 'file-type';

@Injectable()
export class FileService {
    private readonly importValidationConcurrency: number;
    private readonly maxDataImport: number;

    constructor(
        private readonly helperStringService: HelperStringService,
        private readonly helperArrayService: HelperArrayService,
        private readonly configService: ConfigService
    ) {
        this.importValidationConcurrency = this.configService.get<number>(
            'file.importValidationConcurrency'
        )!;
        this.maxDataImport =
            this.configService.get<number>('file.maxDataImport')!;
    }

    /** Validates every row against the schema in concurrent batches, throwing `FileRequiredExtractFirstException` for no row, `FileExceedMaxDataImportException` above `maxRows` (`file.maxDataImport` when `null`), and one `FileImportException` holding every failing row. */
    async validateCsvRows<TSchema extends StandardSchemaV1>(
        rows: unknown[],
        schema: TSchema,
        maxRows: number | null
    ): Promise<StandardSchemaV1.InferOutput<TSchema>[]> {
        if (rows.length === 0) {
            throw new FileRequiredExtractFirstException();
        } else if (rows.length > (maxRows ?? this.maxDataImport)) {
            throw new FileExceedMaxDataImportException();
        }

        const valid: StandardSchemaV1.InferOutput<TSchema>[] = [];
        const errors: IMessageValidationImportErrorParam[] = [];
        const batches = this.helperArrayService.chunk(
            rows,
            this.importValidationConcurrency
        );

        let offset = 0;
        // Sequential by design: a fan-out over an unbounded collection: bounded chunks in turn, each concurrent
        for (const batch of batches) {
            const results = await Promise.all(
                batch.map(async row => schema['~standard'].validate(row))
            );

            for (const [index, result] of results.entries()) {
                if (result.issues) {
                    errors.push({
                        row: offset + index,
                        errors: result.issues,
                    });

                    continue;
                }

                valid.push(result.value);
            }
            offset += batch.length;
        }

        if (errors.length > 0) {
            throw new FileImportException(errors);
        }

        return valid;
    }

    writeCsv<T = Record<string, string | number | Date>>(rows: T[]): string {
        return Papa.unparse(rows, {
            delimiter: ';',
            escapeFormulae: true,
        });
    }

    readCsv<T = Record<string, string | number | Date>>(file: string): T[] {
        const parsed = Papa.parse<T>(file, {
            header: true,
            skipEmptyLines: true,
            delimiter: ';',
            transform(value) {
                return value === '' ? null : value;
            },
        });

        return parsed.data;
    }

    createRandomFilename({
        prefix,
        path,
        extension,
        randomLength,
    }: IFileRandomFilenameOptions): string {
        const randomPath = this.helperStringService.random(randomLength ?? 10);

        return this.helperStringService.stripLeadingSlashes(
            `${path ? `${path}/` : ''}${prefix ? `${prefix}-` : ''}${randomPath}.${extension.toLowerCase()}`
        );
    }

    extractExtensionFromFilename(filename: string): string {
        return filename.slice(filename.lastIndexOf('.') + 1).toLowerCase();
    }

    extractFilenameFromPath(filePath: string): string {
        const parts = filePath.split('/');
        return parts[parts.length - 1]!;
    }

    sanitizeFilename(filename: string): string {
        return filename
            .replace(FileNonPrintableRegex, '')
            .replace(FileUnsafeFilenameCharRegex, '')
            .trim();
    }

    async sniffExtensionFromBuffer(buffer: Buffer): Promise<string | null> {
        const sniffed = await fileTypeFromBuffer(buffer);

        return sniffed?.ext ?? null;
    }

    /** Answers `false` when a text body is not whole valid UTF-8, holds a NUL byte, or sniffs a binary signature, and when a binary body sniffs a type its row does not list. */
    async isContentOfExtension(
        body: Buffer,
        extension: EnumFileExtension
    ): Promise<boolean> {
        const { isText, signatures } = FileExtensionContract[extension];
        const sniffed = await this.sniffExtensionFromBuffer(body);

        if (isText) {
            return sniffed === null && !body.includes(0) && isUtf8(body);
        }

        return sniffed !== null && signatures.includes(sniffed);
    }
}
