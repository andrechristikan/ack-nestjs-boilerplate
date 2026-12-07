import { Injectable } from '@nestjs/common';
import Mime from 'mime';

@Injectable()
export class StorageContentTypeUtil {
    fromExtension(extension: string): string | null {
        return Mime.getType(extension);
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
