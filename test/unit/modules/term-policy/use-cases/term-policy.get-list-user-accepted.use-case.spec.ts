import {
    EnumStorageDisk,
    EnumTermPolicyStatus,
    EnumTermPolicyType,
} from '@generated/prisma-client/client';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { ConfigService } from '@nestjs/config';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import {
    EnumPaginationOrderDirectionType,
    EnumPaginationType,
} from '@common/pagination/enums/pagination.enum';
import { RequestStoreService } from '@common/request/services/request.store.service';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { TermPolicyAcceptanceService } from '@modules/term-policy/services/term-policy.acceptance.service';
import { TermPolicyContentService } from '@modules/term-policy/services/term-policy.content.service';
import { TermPolicyGetListUserAcceptedUseCase } from '@modules/term-policy/use-cases/term-policy.get-list-user-accepted.use-case';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { TermPolicyAcceptedListRequestDto } from '@modules/term-policy/dtos/request/term-policy.accepted-list.request.dto';
import type {
    ITermPolicyContentView,
    ITermPolicyUserAcceptance,
} from '@modules/term-policy/interfaces/term-policy.interface';
import {
    buildUser,
    buildUserContext,
    buildAuthJwtAccessContext,
} from '@test/unit/helpers/test.unit.request.helper';

describe('TermPolicyGetListUserAcceptedUseCase', () => {
    const storageObjectService: MockProxy<StorageObjectService> =
        mock<StorageObjectService>();
    const termPolicyAcceptanceService: MockProxy<TermPolicyAcceptanceService> =
        mock<TermPolicyAcceptanceService>();
    const termPolicyContentService: MockProxy<TermPolicyContentService> =
        mock<TermPolicyContentService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();

    const cursorParams = {
        limit: 20,
        orderBy: [{ createdAt: EnumPaginationOrderDirectionType.desc }],
        fingerprint: '0f53ffce0681584b',
    };
    const storePatch = {
        perPage: 20,
        orderBy: 'latest',
        availableSearch: [],
        availableOrderBy: ['latest'],
    };
    const cursorPage: IResponsePaginationReturn<ITermPolicyUserAcceptance> = {
        type: EnumPaginationType.cursor,
        perPage: 20,
        hasNext: false,
        data: [],
    };

    const userContext = buildUserContext(
        buildUser('user-1', 'user@example.com')
    );
    const authContext = buildAuthJwtAccessContext(userContext.user.id);
    let useCase: TermPolicyGetListUserAcceptedUseCase;

    beforeEach(async () => {
        termPolicyContentService.toContentViews.mockReturnValue([]);
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                {
                    provide: StorageObjectService,
                    useValue: storageObjectService,
                },
                {
                    provide: TermPolicyContentService,
                    useValue: termPolicyContentService,
                },
                TermPolicyGetListUserAcceptedUseCase,
                {
                    provide: TermPolicyAcceptanceService,
                    useValue: termPolicyAcceptanceService,
                },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
                { provide: RequestStoreService, useValue: requestStoreService },
            ],
        }).compile();

        useCase = module.get(TermPolicyGetListUserAcceptedUseCase);
    });

    describe('execute', () => {
        it('hands the embedded policy contents to toContentViews and maps the accepted user photo', async () => {
            const timestamp = new Date('2026-01-01T00:00:00.000Z');
            const photo = {
                key: 'users/user-1/profile/photo.jpg',
                disk: EnumStorageDisk.public,
                contentType: 'image/jpeg',
                size: 10,
                etag: null,
            };
            const content = {
                key: 'term-policies/privacy/v1/en/asset.hbs',
                language: 'en',
                disk: EnumStorageDisk.public,
                contentType: 'text/x-handlebars-template',
                size: 10,
                etag: null,
            };
            const contentView: ITermPolicyContentView = {
                key: content.key,
                language: EnumMessageLanguage.en,
                contentType: content.contentType,
                size: content.size,
                url: 'https://storage.example.com/content',
            };
            const photoView = {
                key: photo.key,
                contentType: photo.contentType,
                size: photo.size,
                url: 'https://storage.example.com/content',
            };
            const row: ITermPolicyUserAcceptance = {
                id: 'acceptance-1',
                userId: 'user-1',
                termPolicyId: 'term-policy-1',
                createdAt: timestamp,
                createdBy: null,
                acceptedAt: timestamp,
                user: { ...userContext.user, photo },
                termPolicy: {
                    id: 'term-policy-1',
                    type: EnumTermPolicyType.privacy,
                    version: 1,
                    status: EnumTermPolicyStatus.published,
                    publishedAt: timestamp,
                    createdAt: timestamp,
                    createdBy: null,
                    updatedAt: timestamp,
                    updatedBy: null,
                    contents: [content],
                },
            };
            termPolicyAcceptanceService.getListUserAccepted.mockResolvedValue({
                ...cursorPage,
                data: [row],
            });
            termPolicyContentService.toContentViews.mockReturnValue([
                contentView,
            ]);
            storageObjectService.toAssetView.mockReturnValue(photoView);

            const result = await useCase.execute(authContext, { perPage: 20 });

            expect(
                termPolicyContentService.toContentViews
            ).toHaveBeenCalledWith([content]);
            expect(storageObjectService.toAssetView).toHaveBeenCalledWith(
                photo
            );
            expect(result).toEqual({
                ...cursorPage,
                data: [
                    {
                        ...row,
                        user: { ...row.user, photo: photoView },
                        termPolicy: {
                            ...row.termPolicy,
                            contents: [contentView],
                        },
                    },
                ],
            });
        });

        it('merges the pagination store patch and returns the domain page', async () => {
            const query: TermPolicyAcceptedListRequestDto = { perPage: 20 };
            termPolicyAcceptanceService.getListUserAccepted.mockResolvedValue(
                cursorPage
            );

            const result = await useCase.execute(authContext, query);

            expect(result).toEqual(cursorPage);
            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                storePatch
            );
            expect(
                termPolicyAcceptanceService.getListUserAccepted
            ).toHaveBeenCalledWith('user-1', cursorParams);
        });
    });
});
