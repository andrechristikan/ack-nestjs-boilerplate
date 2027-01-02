import { EnumFileExtension } from '@common/file/enums/file.enum';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import type {
    IStorageSignedDownload,
    IStorageSignedUpload,
} from '@common/storage/interfaces/storage.interface';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { EnumStorageConfirmStatus } from '@common/storage/enums/storage.enum';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import type { IOutboxEffect } from '@common/outbox/interfaces/outbox.interface';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { TermPolicyContentEmptyException } from '@modules/term-policy/exceptions/term-policy.content-empty.exception';
import { TermPolicyContentExistException } from '@modules/term-policy/exceptions/term-policy.content-exist.exception';
import { TermPolicyContentKeyInvalidException } from '@modules/term-policy/exceptions/term-policy.content-key-invalid.exception';
import { TermPolicyContentInvalidException } from '@modules/term-policy/exceptions/term-policy.content-invalid.exception';
import { TermPolicyContentTypeInvalidException } from '@modules/term-policy/exceptions/term-policy.content-type-invalid.exception';
import { TermPolicyContentSizeExceededException } from '@modules/term-policy/exceptions/term-policy.content-size-exceeded.exception';
import { TermPolicyContentNotFoundException } from '@modules/term-policy/exceptions/term-policy.content-not-found.exception';
import { TermPolicyNotFoundException } from '@modules/term-policy/exceptions/term-policy.not-found.exception';
import { TermPolicyStatusInvalidException } from '@modules/term-policy/exceptions/term-policy.status-invalid.exception';
import type {
    ITermPolicyContent,
    ITermPolicyContentCheck,
    ITermPolicyContentConfirm,
    ITermPolicyContentPrepared,
    ITermPolicyContentPresign,
    ITermPolicyContentUploadPrepared,
    ITermPolicyContentView,
} from '@modules/term-policy/interfaces/term-policy.interface';
import { TermPolicyQueue } from '@modules/term-policy/queues/term-policy.queue';
import { TermPolicyRepository } from '@modules/term-policy/repositories/term-policy.repository';
import { TermPolicyUtil } from '@modules/term-policy/utils/term-policy.util';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    EnumActivityLogAction,
    EnumTermPolicyStatus,
} from '@generated/prisma-client/client';
import type {
    TermPolicy,
    TermPolicyContent,
} from '@generated/prisma-client/client';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class TermPolicyContentService {
    private readonly maxSizeInBytes: number;
    private readonly signedUploadExpiresInMs: number;
    private readonly signedDownloadExpiresInMs: number;

    constructor(
        private readonly termPolicyRepository: TermPolicyRepository,
        private readonly storageObjectService: StorageObjectService,
        private readonly termPolicyUtil: TermPolicyUtil,
        private readonly outboxService: OutboxService,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly termPolicyQueue: TermPolicyQueue,
        private readonly helperDateService: HelperDateService,
        private readonly configService: ConfigService
    ) {
        this.maxSizeInBytes = this.configService.get<number>(
            'termPolicy.content.maxSizeInBytes'
        )!;
        this.signedUploadExpiresInMs = this.configService.get<number>(
            'termPolicy.content.signedUploadExpiresInMs'
        )!;
        this.signedDownloadExpiresInMs = this.configService.get<number>(
            'termPolicy.content.signedDownloadExpiresInMs'
        )!;
    }

    private getContentByLanguage(
        contents: ITermPolicyContent[],
        language: EnumMessageLanguage
    ): ITermPolicyContent | null {
        return contents.find(c => c.language === language) ?? null;
    }

    private assertKeyPath(
        { type, version }: TermPolicy,
        language: EnumMessageLanguage,
        key: string
    ): void {
        const isInPath = this.termPolicyUtil.isContentKeyInPath(
            type,
            version,
            language,
            key
        );
        if (!isInPath) {
            throw new TermPolicyContentKeyInvalidException();
        }
    }

    private isContentSizeAllowed(size: number): boolean {
        return size > 0 && size <= this.maxSizeInBytes;
    }

    async getDraftById(termPolicyId: string): Promise<TermPolicy> {
        const termPolicy =
            await this.termPolicyRepository.findOneById(termPolicyId);
        if (!termPolicy) {
            throw new TermPolicyNotFoundException();
        } else if (termPolicy.status !== EnumTermPolicyStatus.draft) {
            throw new TermPolicyStatusInvalidException();
        }

        return termPolicy;
    }

    /** Confirms the uploaded object and returns its verdict; throws `TermPolicyContentKeyInvalidException` for a missing object; writes nothing. */
    async checkContent({
        language,
        key,
    }: ITermPolicyContentConfirm): Promise<ITermPolicyContentCheck> {
        const confirm = await this.storageObjectService.confirm(
            { key, disk: EnumStorageDisk.private },
            EnumFileExtension.hbs,
            this.maxSizeInBytes
        );
        if (confirm.status === EnumStorageConfirmStatus.missing) {
            throw new TermPolicyContentKeyInvalidException();
        }

        return { language, key, confirm };
    }

    /** Returns the confirmed content and throws the term-policy exception of a refusal. */
    assertContentConfirmed({
        language,
        confirm,
    }: ITermPolicyContentCheck): ITermPolicyContent {
        if (confirm.status === EnumStorageConfirmStatus.confirmed) {
            return { language, ...confirm.asset };
        }

        switch (confirm.status) {
            case EnumStorageConfirmStatus.tooLarge:
                throw new TermPolicyContentSizeExceededException();
            case EnumStorageConfirmStatus.missing:
                throw new TermPolicyContentKeyInvalidException();
            case EnumStorageConfirmStatus.empty:
                throw new TermPolicyContentEmptyException();
            case EnumStorageConfirmStatus.invalidContent:
                throw new TermPolicyContentTypeInvalidException();
        }
    }

    assertContentsConfirmed(
        checks: ITermPolicyContentCheck[]
    ): ITermPolicyContent[] {
        return checks.map(check => this.assertContentConfirmed(check));
    }

    /** Throws `TermPolicyContentInvalidException` for a content of an unknown language. */
    toContentViews(contents: TermPolicyContent[]): ITermPolicyContentView[] {
        const narrowed = this.termPolicyUtil.toContents(contents);
        if (narrowed instanceof TermPolicyContentInvalidException) {
            throw narrowed;
        }

        return narrowed.map(content => {
            const asset = this.storageObjectService.toAssetView(content);

            return { ...asset, language: content.language };
        });
    }

    /** Adds one delete row holding the refused objects only on the caller's transaction. */
    async deleteRejectedContentInTx(
        tx: IDatabaseTransactionClient,
        checks: ITermPolicyContentCheck[]
    ): Promise<void> {
        const assets = checks
            .filter(check => this.termPolicyUtil.isContentRefused(check))
            .map(({ key }) => ({ key, disk: EnumStorageDisk.private }));
        const effect = this.termPolicyQueue.deleteContentEffect(assets);
        await this.outboxService.addInTx(tx, effect);
    }

    async generateContentPresignByAdmin({
        language,
        size,
        type,
        version,
    }: ITermPolicyContentPresign): Promise<IStorageSignedUpload> {
        const isSizeAllowed = this.isContentSizeAllowed(size);
        if (!isSizeAllowed) {
            throw new TermPolicyContentSizeExceededException();
        }

        // Sequential by design: a cheap check before the expensive or external work it guards
        const status =
            await this.termPolicyRepository.findStatusByVersionAndType(
                version,
                type
            );
        if (status !== null && status !== EnumTermPolicyStatus.draft) {
            throw new TermPolicyStatusInvalidException();
        }

        const scopePrefix = this.termPolicyUtil.getContentScopePrefix(
            type,
            version,
            language
        );
        return this.storageObjectService.createSignedUpload(
            { disk: EnumStorageDisk.private, scopePrefix },
            {
                extension: EnumFileExtension.hbs,
                size,
                expiresInMs: this.signedUploadExpiresInMs,
            }
        );
    }

    /** Returns the verdicts on the uploaded object beside the content; throws no size or content refusal, the caller deletes the refused object first. */
    async prepareUpdateContentByAdmin(
        termPolicyId: string,
        { key, language }: ITermPolicyContentConfirm
    ): Promise<ITermPolicyContentUploadPrepared<ITermPolicyContent>> {
        // Sequential by design: a cheap check before the expensive or external work it guards
        const termPolicy = await this.getDraftById(termPolicyId);
        this.assertKeyPath(termPolicy, language, key);
        const contents = this.termPolicyUtil.toContents(termPolicy.contents);
        if (contents instanceof TermPolicyContentInvalidException) {
            throw contents;
        }

        const existingContent = this.getContentByLanguage(contents, language);
        if (!existingContent) {
            throw new TermPolicyContentNotFoundException();
        }

        const check = await this.checkContent({ language, key });

        return {
            termPolicy,
            contents,
            existingContent,
            checks: [check],
        };
    }

    async updateContentByAdminInTx(
        tx: IDatabaseTransactionClient,
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        {
            termPolicy,
            contents,
            existingContent,
        }: ITermPolicyContentUploadPrepared<ITermPolicyContent>,
        content: ITermPolicyContent
    ): Promise<void> {
        const updated = await this.termPolicyRepository.updateContentInTx(
            tx,
            termPolicy.id,
            contents,
            content,
            termPolicy.updatedAt
        );

        const effects: IOutboxEffect[] = [];
        if (
            existingContent.disk !== content.disk ||
            existingContent.key !== content.key
        ) {
            const deleteEffect = this.termPolicyQueue.deleteContentEffect([
                existingContent,
            ]);
            effects.push(deleteEffect);
        }

        const timestamp = this.helperDateService.now();
        const metadata = this.termPolicyUtil.mapActivityLogMetadata(
            updated,
            timestamp
        );
        const entry = this.activityLogQueue.recordEffect(
            requestContext,
            apiKeyContext,
            authContext,
            {
                action: EnumActivityLogAction.adminTermPolicyContentUpdated,
                metadata,
            }
        );
        effects.push(entry);
        await this.outboxService.addManyInTx(tx, effects);
    }

    /** Returns the verdicts on the uploaded object beside the content; throws no size or content refusal, the caller deletes the refused object first. */
    async prepareAddContentByAdmin(
        termPolicyId: string,
        { key, language }: ITermPolicyContentConfirm
    ): Promise<ITermPolicyContentUploadPrepared<null>> {
        // Sequential by design: a cheap check before the expensive or external work it guards
        const termPolicy = await this.getDraftById(termPolicyId);
        this.assertKeyPath(termPolicy, language, key);
        const contents = this.termPolicyUtil.toContents(termPolicy.contents);
        if (contents instanceof TermPolicyContentInvalidException) {
            throw contents;
        }

        const existingContent = this.getContentByLanguage(contents, language);
        if (existingContent) {
            throw new TermPolicyContentExistException();
        }

        const check = await this.checkContent({ language, key });

        return {
            termPolicy,
            contents,
            existingContent: null,
            checks: [check],
        };
    }

    async addContentByAdminInTx(
        tx: IDatabaseTransactionClient,
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        { termPolicy }: ITermPolicyContentUploadPrepared<null>,
        content: ITermPolicyContent
    ): Promise<void> {
        const added = await this.termPolicyRepository.addContentInTx(
            tx,
            termPolicy.id,
            content
        );

        const timestamp = this.helperDateService.now();
        const metadata = this.termPolicyUtil.mapActivityLogMetadata(
            added,
            timestamp
        );
        const entry = this.activityLogQueue.recordEffect(
            requestContext,
            apiKeyContext,
            authContext,
            {
                action: EnumActivityLogAction.adminTermPolicyContentAdded,
                metadata,
            }
        );
        await this.outboxService.addInTx(tx, entry);
    }

    async prepareRemoveContentByAdmin(
        termPolicyId: string,
        language: EnumMessageLanguage
    ): Promise<ITermPolicyContentPrepared<ITermPolicyContent>> {
        const termPolicy = await this.getDraftById(termPolicyId);
        const contents = this.termPolicyUtil.toContents(termPolicy.contents);
        if (contents instanceof TermPolicyContentInvalidException) {
            throw contents;
        }

        const existingContent = this.getContentByLanguage(contents, language);
        if (!existingContent) {
            throw new TermPolicyContentNotFoundException();
        }

        return { termPolicy, contents, existingContent };
    }

    async removeContentByAdminInTx(
        tx: IDatabaseTransactionClient,
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        {
            termPolicy,
            contents,
            existingContent,
        }: ITermPolicyContentPrepared<ITermPolicyContent>
    ): Promise<void> {
        const removed = await this.termPolicyRepository.removeContentInTx(
            tx,
            termPolicy.id,
            contents,
            existingContent.language,
            termPolicy.updatedAt
        );

        const deleteEffect = this.termPolicyQueue.deleteContentEffect([
            existingContent,
        ]);

        const timestamp = this.helperDateService.now();
        const metadata = this.termPolicyUtil.mapActivityLogMetadata(
            removed,
            timestamp
        );
        const entry = this.activityLogQueue.recordEffect(
            requestContext,
            apiKeyContext,
            authContext,
            {
                action: EnumActivityLogAction.adminTermPolicyContentRemoved,
                metadata,
            }
        );
        await this.outboxService.addManyInTx(tx, [deleteEffect, entry]);
    }

    async getContentByAdmin(
        termPolicyId: string,
        language: EnumMessageLanguage
    ): Promise<IStorageSignedDownload> {
        const termPolicy =
            await this.termPolicyRepository.findOneById(termPolicyId);
        if (!termPolicy) {
            throw new TermPolicyNotFoundException();
        }
        const contents = this.termPolicyUtil.toContents(termPolicy.contents);
        if (contents instanceof TermPolicyContentInvalidException) {
            throw contents;
        }

        const existContent = this.getContentByLanguage(contents, language);
        if (!existContent) {
            throw new TermPolicyContentNotFoundException();
        }

        return this.storageObjectService.signedDownload(existContent, {
            expiresInMs: this.signedDownloadExpiresInMs,
        });
    }
}
