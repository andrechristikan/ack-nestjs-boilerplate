import {
    EnumFileExtension,
    EnumFileMediaType,
} from '@common/file/enums/file.enum';
import type { IFileExtensionContracts } from '@common/file/interfaces/file.interface';

/** @public */
export const FileExtensionContract: IFileExtensionContracts = {
    [EnumFileExtension.jpg]: {
        mediaType: EnumFileMediaType.imageJpeg,
        signatures: ['jpg'],
        isText: false,
    },
    [EnumFileExtension.jpeg]: {
        mediaType: EnumFileMediaType.imageJpeg,
        signatures: ['jpg'],
        isText: false,
    },
    [EnumFileExtension.png]: {
        mediaType: EnumFileMediaType.imagePng,
        signatures: ['png'],
        isText: false,
    },
    [EnumFileExtension.pdf]: {
        mediaType: EnumFileMediaType.applicationPdf,
        signatures: ['pdf'],
        isText: false,
    },
    [EnumFileExtension.mp3]: {
        mediaType: EnumFileMediaType.audioMpeg,
        signatures: ['mp3'],
        isText: false,
    },
    [EnumFileExtension.m4a]: {
        mediaType: EnumFileMediaType.audioMp4,
        signatures: ['m4a'],
        isText: false,
    },
    [EnumFileExtension.mp4]: {
        mediaType: EnumFileMediaType.videoMp4,
        signatures: ['mp4'],
        isText: false,
    },
    [EnumFileExtension.mpeg]: {
        mediaType: EnumFileMediaType.audioMpeg,
        signatures: ['mp3'],
        isText: false,
    },
    [EnumFileExtension.csv]: {
        mediaType: EnumFileMediaType.textCsv,
        signatures: [],
        isText: true,
    },
    [EnumFileExtension.hbs]: {
        mediaType: EnumFileMediaType.textHandlebars,
        signatures: [],
        isText: true,
    },
};
