import type {
    EnumFileExtension,
    EnumFileMediaType,
} from '@common/file/enums/file.enum';

export interface IFileRandomFilenameOptions {
    path?: string;
    prefix?: string;
    extension: EnumFileExtension;
    randomLength?: number;
}

export interface IFileExtensionContract {
    mediaType: EnumFileMediaType;
    signatures: string[];
    isText: boolean;
}

export type IFileExtensionContracts = Readonly<
    Record<EnumFileExtension, IFileExtensionContract>
>;
