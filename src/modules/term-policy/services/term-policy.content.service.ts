import { TermPolicyContentType } from '@modules/term-policy/constants/term-policy.constant';
import { StorageObjectNotFoundException } from '@common/storage/exceptions/storage.object-not-found.exception';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import type {
    IStorageSignedDownload,
    IStorageSignedUpload,
    IStoredAsset,
} from '@common/storage/interfaces/storage.interface';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { FileSniffSizeInBytes } from '@common/file/constants/file.constant';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import type { IOutboxEffect } from '@common/outbox/interfaces/outbox.interface';
import { OutboxService } from '@common/outbox/services/outbox.service';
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
} from '@modules/term-policy/interfaces/term-policy.interface';
import { TermPolicyQueue } from '@modules/term-policy/queues/term-policy.queue';
import { TermPolicyRepository } from '@modules/term-policy/repositories/term-policy.repository';
import { TermPolicyUtil } from '@modules/term-policy/utils/term-policy.util';
import { Injectable } from '@nestjs/common';
import {
    EnumActivityLogAction,
    EnumTermPolicyStatus,
} from '@generated/prisma-client/client';
import type { TermPolicy } from '@generated/prisma-client/client';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class TermPolicyContentService {
    constructor(
        private readonly termPolicyRepository: TermPolicyRepository,
        private readonly objectStorageService: ObjectStorageService,
        private readonly termPolicyUtil: TermPolicyUtil,
        private readonly outboxService: OutboxService,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly termPolicyQueue: TermPolicyQueue,
        private readonly helperDateService: HelperDateService
    ) {}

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

    /** Reads the uploaded object's size and first bytes and returns the verdicts with the content carrying the size the storage provider reports; throws `TermPolicyContentKeyInvalidException` for a missing object; writes nothing. */
    async checkContent({
        language,
        key,
    }: ITermPolicyContentConfirm): Promise<ITermPolicyContentCheck> {
        try {
            const [asset, head]: [IStoredAsset, Buffer] = await Promise.all([
                this.objectStorageService.stat({
                    key,
                    disk: EnumStorageDisk.private,
                }),
                this.objectStorageService.readBytes(
                    { key, disk: EnumStorageDisk.private },
                    FileSniffSizeInBytes
                ),
            ]);
            const isSizeAllowed = this.termPolicyUtil.isContentSizeAllowed(
                asset.size
            );
            const contentType =
                this.termPolicyUtil.detectTemplateContentType(head);
            const isContentValid = contentType !== null;

            return {
                isSizeAllowed,
                isContentValid,
                content: {
                    language,
                    ...asset,
                    contentType: contentType ?? asset.contentType,
                },
            };
        } catch (err: unknown) {
            if (err instanceof StorageObjectNotFoundException) {
                throw new TermPolicyContentKeyInvalidException();
            }

            if (err instanceof AppBaseException) {
                throw err;
            }

            throw new AppUnknownException(err);
        }
    }

    assertContentSizeAllowed(checks: ITermPolicyContentCheck[]): void {
        const isOversize = checks.some(({ isSizeAllowed }) => !isSizeAllowed);
        if (isOversize) {
            throw new TermPolicyContentSizeExceededException();
        }
    }

    assertContentTypeValid(checks: ITermPolicyContentCheck[]): void {
        const isInvalid = checks.some(({ isContentValid }) => !isContentValid);
        if (isInvalid) {
            throw new TermPolicyContentTypeInvalidException();
        }
    }

    /** Adds one delete row holding the refused objects only on the caller's transaction. */
    async deleteRejectedContentInTx(
        tx: IDatabaseTransactionClient,
        checks: ITermPolicyContentCheck[]
    ): Promise<void> {
        const assets = checks
            .filter(check => this.termPolicyUtil.isContentRejected([check]))
            .map(({ content }) => content);
        const effect = this.termPolicyQueue.deleteContentEffect(assets);
        await this.outboxService.addInTx(tx, effect);
    }

    async generateContentPresignByAdmin({
        language,
        size,
        type,
        version,
    }: ITermPolicyContentPresign): Promise<IStorageSignedUpload> {
        const isSizeAllowed = this.termPolicyUtil.isContentSizeAllowed(size);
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
        return this.objectStorageService.createSignedUpload(
            { disk: EnumStorageDisk.private, scopePrefix },
            { contentType: TermPolicyContentType, size }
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
            checks: [{ content }],
        }: ITermPolicyContentUploadPrepared<ITermPolicyContent>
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
            null,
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
        {
            termPolicy,
            checks: [{ content }],
        }: ITermPolicyContentUploadPrepared<null>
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
            null,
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
            null,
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

        return this.objectStorageService.signedDownload(existContent);
    }
}
