import { ActivityLogModule } from '@modules/activity-log/activity-log.module';
import { PolicyGetListOffsetByAdminUseCase } from '@modules/policy/use-cases/policy.get-list-offset-by-admin.use-case';
import { PolicyGetListCursorBySystemUseCase } from '@modules/policy/use-cases/policy.get-list-cursor-by-system.use-case';
import { PolicyCreateByAdminUseCase } from '@modules/policy/use-cases/policy.create-by-admin.use-case';
import { PolicyUpdateByAdminUseCase } from '@modules/policy/use-cases/policy.update-by-admin.use-case';
import { PolicyDeleteByAdminUseCase } from '@modules/policy/use-cases/policy.delete-by-admin.use-case';
import { Module } from '@nestjs/common';

@Module({
    controllers: [],
    providers: [
        PolicyGetListOffsetByAdminUseCase,
        PolicyGetListCursorBySystemUseCase,
        PolicyCreateByAdminUseCase,
        PolicyUpdateByAdminUseCase,
        PolicyDeleteByAdminUseCase,
    ],
    exports: [
        PolicyGetListOffsetByAdminUseCase,
        PolicyGetListCursorBySystemUseCase,
        PolicyCreateByAdminUseCase,
        PolicyUpdateByAdminUseCase,
        PolicyDeleteByAdminUseCase,
    ],
    imports: [ActivityLogModule],
})
export class PolicyUseCaseModule {}
