import { Injectable } from '@nestjs/common';
import Mime from 'mime';

@Injectable()
export class StorageContentTypeUtil {
    fromExtension(extension: string): string | null {
        return Mime.getType(extension);
    }

    fromKey(key: string): string | null {
        const filename = key.slice(key.lastIndexOf('/') + 1);
        const dot = filename.lastIndexOf('.');
        if (dot === -1 || dot === filename.length - 1) {
            return null;
        }

        return this.fromExtension(filename.slice(dot + 1));
    }

    fromExtensions(extensions: readonly string[]): string[] {
        const contentTypes = extensions
            .map(extension => this.fromExtension(extension))
            .filter(
                (contentType): contentType is string => contentType !== null
            );

        return [...new Set(contentTypes)];
    }
}
