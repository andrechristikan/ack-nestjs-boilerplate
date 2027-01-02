/** @public */
export enum EnumFileExtensionImage {
    jpg = 'jpg',
    jpeg = 'jpeg',
    png = 'png',
}

/** @public */
export enum EnumFileExtensionDocument {
    pdf = 'pdf',
    csv = 'csv',
}

/** @public */
export enum EnumFileExtensionTemplate {
    hbs = 'hbs',
}

/** @public */
export enum EnumFileExtensionAudio {
    mpeg = 'mpeg',
    m4a = 'm4a',
    mp3 = 'mp3',
}

/** @public */
export enum EnumFileExtensionVideo {
    mp4 = 'mp4',
}

/** @public */
export enum EnumFileMediaType {
    imageJpeg = 'image/jpeg',
    imagePng = 'image/png',
    applicationPdf = 'application/pdf',
    textCsv = 'text/csv',
    textHandlebars = 'text/x-handlebars-template',
    audioMpeg = 'audio/mpeg',
    audioMp4 = 'audio/mp4',
    videoMp4 = 'video/mp4',
}

/** @public */
export const EnumFileExtension = {
    ...EnumFileExtensionImage,
    ...EnumFileExtensionDocument,
    ...EnumFileExtensionAudio,
    ...EnumFileExtensionVideo,
    ...EnumFileExtensionTemplate,
};

/** @public */
export type EnumFileExtension =
    | EnumFileExtensionImage
    | EnumFileExtensionDocument
    | EnumFileExtensionAudio
    | EnumFileExtensionVideo
    | EnumFileExtensionTemplate;
