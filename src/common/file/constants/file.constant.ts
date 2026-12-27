import bytes from 'bytes';

/** @public */
export const FileSizeInBytes: number = bytes('10mb') ?? 0;

/** @public */
export const FileSniffSizeInBytes: number = 4100;

/** @public */
export const FileNonPrintableRegex = /[^ -~]/g;

/** @public */
export const FileUnsafeFilenameCharRegex = /["\\/]/g;
