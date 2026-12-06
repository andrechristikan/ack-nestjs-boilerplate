import { TermPolicyContentType } from '@modules/term-policy/constants/term-policy.constant';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import type { IActivityLogMetadata } from '@modules/activity-log/interfaces/activity-log.interface';
import { TermPolicyContentInvalidException } from '@modules/term-policy/exceptions/term-policy.content-invalid.exception';
import type {
    ITermPolicyActivityLogSubject,
    ITermPolicyContent,
    ITermPolicyContentCheck,
} from '@modules/term-policy/interfaces/term-policy.interface';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnumTermPolicyType } from '@generated/prisma-client/client';
import type { TermPolicyContent } from '@generated/prisma-client/client';

@Injectable()
export class TermPolicyUtil {
    private readonly uploadContentPathPattern: string;
    private readonly maxSizeInBytes: number;

    constructor(
        private readonly configService: ConfigService,
        private readonly helperStringService: HelperStringService
    ) {
        this.uploadContentPathPattern = this.configService.get<string>(
            'termPolicy.uploadContentPathPattern'
        )!;
        this.maxSizeInBytes = this.configService.get<number>(
            'termPolicy.content.maxSizeInBytes'
        )!;
    }

    private getPath(type: EnumTermPolicyType, version: number): string {
        return this.helperStringService.fillPattern(
            this.uploadContentPathPattern,
            {
                type,
                version: version.toString(),
            }
        );
    }

    isContentSizeAllowed(size: number): boolean {
        return size > 0 && size <= this.maxSizeInBytes;
    }

    isContentRejected(checks: ITermPolicyContentCheck[]): boolean {
        return checks.some(
            ({ isSizeAllowed, isContentValid }) =>
                !isSizeAllowed || !isContentValid
        );
    }

    isContentKeyInPath(
        type: EnumTermPolicyType,
        version: number,
        language: EnumMessageLanguage,
        key: string
    ): boolean {
        const prefix = this.getContentScopePrefix(type, version, language);

        return key.startsWith(prefix) && key.length > prefix.length;
    }

    getContentScopePrefix(
        type: EnumTermPolicyType,
        version: number,
        language: EnumMessageLanguage
    ): string {
        const path = this.getPath(type, version);
        return this.helperStringService.stripLeadingSlashes(
            `${path}/${language}/`
        );
    }

    /** Recognizes UTF-8 templates without NUL bytes, allowing a sequence cut by the sample boundary. */
    detectTemplateContentType(head: Uint8Array): string | null {
        if (head.includes(0)) {
            return null;
        }
        try {
            new TextDecoder('utf-8', { fatal: true }).decode(head, {
                stream: true,
            });
        } catch {
            return null;
        }
        return TermPolicyContentType;
    }

    toContents(
        contents: TermPolicyContent[]
    ): ITermPolicyContent[] | TermPolicyContentInvalidException {
        const mapped: ITermPolicyContent[] = [];
        for (const content of contents) {
            const language =
                Object.values(EnumMessageLanguage).find(
                    value => value === content.language
                ) ?? null;
            if (language === null) {
                return new TermPolicyContentInvalidException();
            }

            mapped.push({ ...content, language });
        }

        return mapped;
    }

    mapActivityLogMetadata(
        termPolicy: ITermPolicyActivityLogSubject,
        timestamp: Date
    ): IActivityLogMetadata {
        return {
            termPolicyId: termPolicy.id,
            termPolicyType: termPolicy.type,
            termPolicyVersion: termPolicy.version,
            timestamp,
        };
    }
}
