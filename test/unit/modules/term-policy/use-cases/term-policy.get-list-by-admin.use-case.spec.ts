import { EnumMessageLanguage } from '@common/message/enums/message.enum';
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
import {
    EnumTermPolicyStatus,
    EnumTermPolicyType,
} from '@generated/prisma-client/client';
import type { TermPolicy } from '@generated/prisma-client/client';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { ITermPolicyContentView } from '@modules/term-policy/interfaces/term-policy.interface';
import { TermPolicyContentService } from '@modules/term-policy/services/term-policy.content.service';
import { TermPolicyService } from '@modules/term-policy/services/term-policy.service';
import { TermPolicyGetListByAdminUseCase } from '@modules/term-policy/use-cases/term-policy.get-list-by-admin.use-case';
import type { TermPolicyAdminListRequestDto } from '@modules/term-policy/dtos/request/term-policy.admin-list.request.dto';

describe('TermPolicyGetListByAdminUseCase', () => {
    const termPolicyService: MockProxy<TermPolicyService> =
        mock<TermPolicyService>();
    const termPolicyContentService: MockProxy<TermPolicyContentService> =
        mock<TermPolicyContentService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();

    const offsetPage: IResponsePaginationReturn<TermPolicy> = {
        type: EnumPaginationType.offset,
        count: 1,
        perPage: 20,
        page: 1,
        totalPage: 1,
        hasNext: false,
        hasPrevious: false,
        data: [],
    };
    const offsetParams = {
        skip: 0,
        limit: 20,
        orderBy: [{ createdAt: EnumPaginationOrderDirectionType.desc }],
    };
    const storePatch = {
        page: 1,
        perPage: 20,
        orderBy: 'latest',
        availableSearch: [],
        availableOrderBy: ['latest', 'recentlyPublished', 'latestVersion'],
    };

    let useCase: TermPolicyGetListByAdminUseCase;

    beforeEach(async () => {
        termPolicyContentService.toContentViews.mockReturnValue([]);
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                TermPolicyGetListByAdminUseCase,
                { provide: TermPolicyService, useValue: termPolicyService },
                {
                    provide: TermPolicyContentService,
                    useValue: termPolicyContentService,
                },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
                { provide: RequestStoreService, useValue: requestStoreService },
            ],
        }).compile();

        useCase = module.get(TermPolicyGetListByAdminUseCase);
    });

    describe('execute', () => {
        const query: TermPolicyAdminListRequestDto = { page: 1, perPage: 20 };

        it('merges type and status filters into the pagination store and returns the domain page', async () => {
            termPolicyService.getListByAdmin.mockResolvedValue(offsetPage);

            const result = await useCase.execute({
                ...query,
                type: EnumTermPolicyType.privacy,
                status: EnumTermPolicyStatus.draft,
            });

            expect(result).toEqual(offsetPage);
            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                {
                    ...storePatch,
                    filters: {
                        type: [EnumTermPolicyType.privacy],
                        status: [EnumTermPolicyStatus.draft],
                    },
                }
            );
            expect(termPolicyService.getListByAdmin).toHaveBeenCalledWith(
                offsetParams,
                { type: { in: [EnumTermPolicyType.privacy] } },
                { status: { in: [EnumTermPolicyStatus.draft] } }
            );
        });

        it('hands each row contents to toContentViews and preserves pagination metadata', async () => {
            const timestamp = new Date('2026-01-01T00:00:00.000Z');
            const row: TermPolicy = {
                id: 'term-policy-1',
                type: EnumTermPolicyType.privacy,
                version: 1,
                status: EnumTermPolicyStatus.draft,
                publishedAt: null,
                createdAt: timestamp,
                createdBy: null,
                updatedAt: timestamp,
                updatedBy: null,
                contents: [
                    {
                        key: 'term-policies/privacy/1/en/asset.hbs',
                        disk: 'public',
                        contentType: 'text/plain',
                        size: 1024,
                        etag: null,
                        language: EnumMessageLanguage.en,
                    },
                ],
            };
            const contentView: ITermPolicyContentView = {
                key: 'term-policies/privacy/1/en/asset.hbs',
                contentType: 'text/plain',
                size: 1024,
                url: 'https://storage.example.com/content',
                language: EnumMessageLanguage.en,
            };
            termPolicyService.getListByAdmin.mockResolvedValue({
                ...offsetPage,
                data: [row],
            });
            termPolicyContentService.toContentViews.mockReturnValue([
                contentView,
            ]);

            const result = await useCase.execute(query);

            expect(
                termPolicyContentService.toContentViews
            ).toHaveBeenCalledWith(row.contents);
            expect(result).toEqual({
                ...offsetPage,
                data: [{ ...row, contents: [contentView] }],
            });
        });

        it('merges no extra filter when type and status resolve to undefined', async () => {
            termPolicyService.getListByAdmin.mockResolvedValue(offsetPage);

            await useCase.execute(query);

            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                { ...storePatch, filters: {} }
            );
            expect(termPolicyService.getListByAdmin).toHaveBeenCalledWith(
                offsetParams,
                undefined,
                undefined
            );
        });
    });
});
