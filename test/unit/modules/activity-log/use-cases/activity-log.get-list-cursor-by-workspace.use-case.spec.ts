import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import { ConfigService } from '@nestjs/config';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { MessageService } from '@common/message/services/message.service';
import { RequestStoreService } from '@common/request/services/request.store.service';
import {
    buildUser,
    buildWorkspace,
    buildWorkspaceMember,
    buildAuthJwtAccessContext,
    buildWorkspaceContext,
} from '@test/unit/helpers/test.unit.request.helper';
import type { ActivityLogSharedListRequestDto } from '@modules/activity-log/dtos/request/activity-log.shared-list.request.dto';
import { ActivityLogUtil } from '@modules/activity-log/utils/activity-log.util';
import { buildActivityLog } from '@test/unit/helpers/test.unit.activity-log.helper';
import { ActivityLogService } from '@modules/activity-log/services/activity-log.service';
import { ActivityLogGetListCursorByWorkspaceUseCase } from '@modules/activity-log/use-cases/activity-log.get-list-cursor-by-workspace.use-case';

describe('ActivityLogGetListCursorByWorkspaceUseCase', () => {
    const activityLogService: MockProxy<ActivityLogService> =
        mock<ActivityLogService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();

    const params = {
        limit: 20,
        orderBy: [{ createdAt: 'desc' }],
        fingerprint: 'b6149919d542defa',
    };
    const cursorQuery: ActivityLogSharedListRequestDto = {};
    const cursorPage = {
        type: EnumPaginationType.cursor as const,
        perPage: 20,
        hasNext: false,
        data: [],
    };

    const user = buildUser('user-1', 'user@example.com');
    const authContext = buildAuthJwtAccessContext(user.id);
    const workspaceContext = buildWorkspaceContext(
        buildWorkspace(),
        buildWorkspaceMember(user.id)
    );
    let useCase: ActivityLogGetListCursorByWorkspaceUseCase;
    let activityLogUtil: ActivityLogUtil;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ActivityLogGetListCursorByWorkspaceUseCase,
                { provide: ActivityLogService, useValue: activityLogService },
                ActivityLogUtil,
                { provide: MessageService, useValue: mock<MessageService>() },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
                {
                    provide: RequestStoreService,
                    useValue: requestStoreService,
                },
            ],
        }).compile();

        useCase = module.get(ActivityLogGetListCursorByWorkspaceUseCase);
        activityLogUtil = module.get(ActivityLogUtil);
    });

    describe('execute', () => {
        it('hands the masked rows to toViewList and returns its views with the pagination', async () => {
            const row = buildActivityLog('log-1', 'admin-1');
            const masked = { ...row, apiKeyId: null, ipAddress: null };
            const view = {
                ...masked,
                description: 'view',
                user: { ...row.user, photo: null },
            };
            const page = { ...cursorPage, hasNext: true, data: [row] };
            activityLogService.getListCursorByWorkspace.mockResolvedValue(page);
            const toMaskedList = vi
                .spyOn(activityLogUtil, 'toMaskedList')
                .mockReturnValue([masked]);
            activityLogService.toViewList.mockReturnValue([view]);

            const result = await useCase.execute(
                authContext,
                workspaceContext,
                cursorQuery
            );

            expect(toMaskedList).toHaveBeenCalledWith(
                [row],
                authContext.userId
            );
            expect(activityLogService.toViewList).toHaveBeenCalledWith([
                masked,
            ]);
            expect(result).toEqual({ ...page, data: [view] });
        });

        it('resolves cursor pagination and returns the domain page', async () => {
            activityLogService.getListCursorByWorkspace.mockResolvedValue(
                cursorPage
            );
            activityLogService.toViewList.mockReturnValue([]);

            const result = await useCase.execute(
                authContext,
                workspaceContext,
                cursorQuery
            );

            expect(result).toEqual(cursorPage);
            expect(
                activityLogService.getListCursorByWorkspace
            ).toHaveBeenCalledWith(
                workspaceContext.workspace.id,
                authContext.userId,
                params
            );
        });
    });
});
