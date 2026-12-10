import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { HelperArrayService } from '@common/helper/services/helper.array.service';
import { EnumFileStatusCodeError } from '@common/file/enums/file.status-code.enum';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { FileService } from '@common/file/services/file.service';
import { EnumFileExtension } from '@common/file/enums/file.enum';

const RowSchema = z.strictObject({ name: z.string().min(1) });

describe('FileService', () => {
    let service: FileService;
    let helperStringService: HelperStringService;

    beforeEach(async () => {
        const module = await Test.createTestingModule({
            providers: [
                FileService,
                HelperStringService,
                HelperArrayService,
                {
                    provide: ConfigService,
                    useValue: buildConfigService({
                        'file.importValidationConcurrency': 2,
                        'file.maxDataImport': 100,
                    }),
                },
            ],
        }).compile();
        service = module.get(FileService);
        helperStringService = module.get(HelperStringService);
    });

    describe('writeCsv', () => {
        it('joins rows with a semicolon delimiter', () => {
            const result = service.writeCsv([
                { name: 'a', age: 1 },
                { name: 'b', age: 2 },
            ]);

            expect(result).toBe('name;age\r\na;1\r\nb;2');
        });

        it('prefixes a cell starting with a formula character with a quote', () => {
            const result = service.writeCsv([
                { name: '=1+1', note: '@SUM(A1)' },
                { name: '+1', note: '-2' },
            ]);

            expect(result).toBe(
                'name;note\r\n"\'=1+1";"\'@SUM(A1)"\r\n"\'+1";"\'-2"'
            );
        });
    });

    describe('readCsv', () => {
        it('parses a header row, skips empty lines and turns blank fields into null', () => {
            const result = service.readCsv('name;age\nfoo;\nbar;5\n\n');

            expect(result).toEqual([
                { name: 'foo', age: null },
                { name: 'bar', age: '5' },
            ]);
        });

        it('keeps a quoted field holding the delimiter, a newline, or a quote as one value', () => {
            const result = service.readCsv(
                'name;note\nfoo;"line one\nline two"\nbar;"a;b"\nbaz;"say ""hi"""\n'
            );

            expect(result).toEqual([
                { name: 'foo', note: 'line one\nline two' },
                { name: 'bar', note: 'a;b' },
                { name: 'baz', note: 'say "hi"' },
            ]);
        });

        it('reads back the rows writeCsv produced', () => {
            const rows = [
                { name: 'foo', note: 'line one\nline two' },
                { name: 'bar', note: 'a;b' },
            ];

            const result = service.readCsv(service.writeCsv(rows));

            expect(result).toEqual(rows);
        });
    });

    describe('validateCsvRows', () => {
        it('returns the schema output of every row in order', async () => {
            await expect(
                service.validateCsvRows(
                    [{ name: 'a' }, { name: 'b' }, { name: 'c' }],
                    RowSchema,
                    5
                )
            ).resolves.toEqual([{ name: 'a' }, { name: 'b' }, { name: 'c' }]);
        });

        it('throws the empty-file refusal when no row was read', async () => {
            await expect(
                service.validateCsvRows([], RowSchema, 5)
            ).rejects.toMatchObject({
                module: 'file',
                statusCode: EnumFileStatusCodeError.requiredExtractFirst,
            });
        });

        it('throws the row-cap refusal above the cap', async () => {
            await expect(
                service.validateCsvRows(
                    [{ name: 'a' }, { name: 'b' }],
                    RowSchema,
                    1
                )
            ).rejects.toMatchObject({
                module: 'file',
                statusCode: EnumFileStatusCodeError.exceedMaxDataImport,
            });
        });

        it('applies the file.maxDataImport default when the cap is null', async () => {
            const rows = new Array(100).fill({ name: 'a' });

            await expect(
                service.validateCsvRows(rows, RowSchema, null)
            ).resolves.toHaveLength(100);
            await expect(
                service.validateCsvRows(
                    [...rows, { name: 'a' }],
                    RowSchema,
                    null
                )
            ).rejects.toMatchObject({
                module: 'file',
                statusCode: EnumFileStatusCodeError.exceedMaxDataImport,
            });
        });

        it('collects every failing row across batches into one import exception', async () => {
            const rejection = service.validateCsvRows(
                [
                    { name: 'a' },
                    { name: '' },
                    { name: 'c' },
                    { name: 1 },
                    { extra: true },
                ],
                RowSchema,
                10
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'file',
                statusCode: EnumFileStatusCodeError.importInvalid,
                errors: [{ row: 1 }, { row: 3 }, { row: 4 }],
            });
        });
    });

    describe('createRandomFilename', () => {
        it('joins path, prefix and the random segment with the lowercased extension', () => {
            vi.spyOn(helperStringService, 'random').mockReturnValue('abcdef');

            const result = service.createRandomFilename({
                path: 'uploads',
                prefix: 'avatar',
                extension: EnumFileExtension.png,
                randomLength: 6,
            });

            expect(helperStringService.random).toHaveBeenCalledWith(6);
            expect(result).toBe('uploads/avatar-abcdef.png');
        });

        it('defaults the random length to 10 and omits path and prefix when absent', () => {
            vi.spyOn(helperStringService, 'random').mockReturnValue(
                '0123456789'
            );

            const result = service.createRandomFilename({
                extension: EnumFileExtension.csv,
            });

            expect(helperStringService.random).toHaveBeenCalledWith(10);
            expect(result).toBe('0123456789.csv');
        });

        it('strips the leading slash produced by a path that starts with one', () => {
            vi.spyOn(helperStringService, 'random').mockReturnValue('xyz');

            const result = service.createRandomFilename({
                path: '/uploads',
                extension: EnumFileExtension.pdf,
                randomLength: 3,
            });

            expect(result).toBe('uploads/xyz.pdf');
        });
    });

    describe('extractExtensionFromFilename', () => {
        it('returns the lowercased extension after the last dot', () => {
            expect(service.extractExtensionFromFilename('Archive.TAR.GZ')).toBe(
                'gz'
            );
        });

        it('returns the whole lowercased name when no dot is present', () => {
            expect(service.extractExtensionFromFilename('DOCUMENT')).toBe(
                'document'
            );
        });
    });

    describe('extractFilenameFromPath', () => {
        it('returns the last segment of a path with several segments', () => {
            expect(service.extractFilenameFromPath('a/b/c.csv')).toBe('c.csv');
        });

        it('returns the whole value when it carries no slash', () => {
            expect(service.extractFilenameFromPath('file.csv')).toBe(
                'file.csv'
            );
        });
    });

    describe('sanitizeFilename', () => {
        it('strips non-printable characters, quotes, backslashes and slashes, then trims', () => {
            const result = service.sanitizeFilename(
                '  My "File"\\Name/\u{1F600}.csv  '
            );

            expect(result).toBe('My FileName.csv');
        });
    });

    describe('sniffExtensionFromBuffer', () => {
        it('returns the sniffed extension for a recognized signature', async () => {
            const pdfBuffer = Buffer.concat([
                Buffer.from('%PDF-1.4'),
                Buffer.alloc(64),
            ]);

            const result = await service.sniffExtensionFromBuffer(pdfBuffer);

            expect(result).toBe('pdf');
        });

        it('returns null when the buffer carries no recognizable signature', async () => {
            const textBuffer = Buffer.from(
                'hello world this is plain text padding padding'
            );

            const result = await service.sniffExtensionFromBuffer(textBuffer);

            expect(result).toBeNull();
        });
    });

    describe('isContentOfExtension', () => {
        const pngBytes = Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
            'base64'
        );
        const jpgBytes = Buffer.concat([
            Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
            Buffer.from('JFIF'),
            Buffer.alloc(32),
        ]);
        const pdfBytes = Buffer.concat([
            Buffer.from('%PDF-1.4'),
            Buffer.alloc(64),
        ]);
        const mp3Bytes = Buffer.concat([
            Buffer.from([0xff, 0xfb, 0x90, 0x00]),
            Buffer.alloc(64),
        ]);
        const m4aBytes = Buffer.concat([
            Buffer.from([0x00, 0x00, 0x00, 0x18]),
            Buffer.from('ftypM4A '),
            Buffer.alloc(32),
        ]);
        const mp4Bytes = Buffer.concat([
            Buffer.from([0x00, 0x00, 0x00, 0x18]),
            Buffer.from('ftypisom'),
            Buffer.alloc(32),
        ]);
        const csvBytes = Buffer.from('name;age\nfoo é;1\nbar 日本;2\n');
        const binaryRows: [EnumFileExtension, Buffer][] = [
            [EnumFileExtension.jpg, jpgBytes],
            [EnumFileExtension.jpeg, jpgBytes],
            [EnumFileExtension.png, pngBytes],
            [EnumFileExtension.pdf, pdfBytes],
            [EnumFileExtension.mp3, mp3Bytes],
            [EnumFileExtension.mpeg, mp3Bytes],
            [EnumFileExtension.m4a, m4aBytes],
            [EnumFileExtension.mp4, mp4Bytes],
        ];
        const textExtensions = [EnumFileExtension.csv, EnumFileExtension.hbs];

        it.each(binaryRows)(
            'accepts its own signature for %s',
            async (extension, body) => {
                await expect(
                    service.isContentOfExtension(body, extension)
                ).resolves.toBe(true);
            }
        );

        it.each(binaryRows)(
            'rejects another signature for %s',
            async (extension, body) => {
                const other = body === pngBytes ? pdfBytes : pngBytes;

                await expect(
                    service.isContentOfExtension(other, extension)
                ).resolves.toBe(false);
            }
        );

        it.each(binaryRows)('rejects plain text for %s', async extension => {
            await expect(
                service.isContentOfExtension(csvBytes, extension)
            ).resolves.toBe(false);
        });

        it.each(textExtensions)(
            'accepts valid UTF-8 for %s',
            async extension => {
                await expect(
                    service.isContentOfExtension(csvBytes, extension)
                ).resolves.toBe(true);
            }
        );

        it.each([
            [EnumFileExtension.csv, 0],
            [EnumFileExtension.csv, 3000],
            [EnumFileExtension.csv, 5999],
            [EnumFileExtension.hbs, 0],
            [EnumFileExtension.hbs, 3000],
            [EnumFileExtension.hbs, 5999],
        ])(
            'rejects a NUL byte for %s at offset %i',
            async (extension, offset) => {
                const body = Buffer.alloc(6000, 'a');
                body[offset] = 0;

                await expect(
                    service.isContentOfExtension(body, extension)
                ).resolves.toBe(false);
            }
        );

        it.each(textExtensions)(
            'rejects invalid UTF-8 for %s',
            async extension => {
                const body = Buffer.from([0x61, 0xc3, 0x28, 0x62]);

                await expect(
                    service.isContentOfExtension(body, extension)
                ).resolves.toBe(false);
            }
        );

        it.each(textExtensions)(
            'rejects a multi-byte sequence cut at the end for %s',
            async extension => {
                const body = Buffer.from([0x61, 0xe2, 0x82]);

                await expect(
                    service.isContentOfExtension(body, extension)
                ).resolves.toBe(false);
            }
        );

        it.each(textExtensions)(
            'rejects a sniffed binary signature for %s',
            async extension => {
                await expect(
                    service.isContentOfExtension(pngBytes, extension)
                ).resolves.toBe(false);
            }
        );
    });
});
