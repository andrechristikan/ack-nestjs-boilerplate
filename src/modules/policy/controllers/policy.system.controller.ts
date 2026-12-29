import { Doc } from '@common/doc/decorators/doc.decorator';
import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';
import { ResponsePagination } from '@common/response/decorators/response.decorator';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { ApiKeySystemProtected } from '@modules/api-key/decorators/api-key.decorator';
import { PolicySchema } from '@modules/policy/dtos/policy.dto';
import type { PolicyDto } from '@modules/policy/dtos/policy.dto';
import { PolicySystemListRequestSchema } from '@modules/policy/dtos/request/policy.system-list.request.dto';
import type { PolicySystemListRequestDto } from '@modules/policy/dtos/request/policy.system-list.request.dto';
import { PolicyGetListCursorBySystemUseCase } from '@modules/policy/use-cases/policy.get-list-cursor-by-system.use-case';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('modules.system.role.policy')
@Controller({
    version: '1',
    path: '/role/:roleId/policy',
})
export class PolicySystemController {
    constructor(
        private readonly policyGetListCursorBySystemUseCase: PolicyGetListCursorBySystemUseCase
    ) {}

    @Doc({
        summary: 'get all policies granted by a role',
        description: 'orderBy presets: latest (createdAt descending, default).',
    })
    @ResponsePagination('policy.listByRole', { schema: PolicySchema })
    @ApiKeySystemProtected()
    @Get('/list')
    async listByRole(
        @Param('roleId', { schema: DatabaseMongoIdSchema })
        roleId: string,
        @Query({ schema: PolicySystemListRequestSchema })
        query: PolicySystemListRequestDto
    ): Promise<IResponsePaginationReturn<PolicyDto>> {
        return this.policyGetListCursorBySystemUseCase.execute(roleId, query);
    }
}
