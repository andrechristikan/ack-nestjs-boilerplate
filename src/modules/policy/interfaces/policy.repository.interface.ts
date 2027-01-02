import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type {
    IPaginationQueryCursorParams,
    IPaginationQueryOffsetParams,
} from '@common/pagination/interfaces/pagination.interface';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { Policy } from '@generated/prisma-client/client';
import type { PolicyRequestDto } from '@modules/policy/dtos/request/policy.request.dto';
import type { PolicyUpdateRequestDto } from '@modules/policy/dtos/request/policy.update.request.dto';

export interface IPolicyRepository {
    findWithPaginationOffsetByAdmin(
        roleId: string,
        pagination: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<Policy>>;
    findWithPaginationCursorBySystem(
        roleId: string,
        pagination: IPaginationQueryCursorParams
    ): Promise<IResponsePaginationReturn<Policy>>;
    findOneByRoleIdAndId(roleId: string, id: string): Promise<Policy | null>;
    createInTx(
        tx: IDatabaseTransactionClient,
        roleId: string,
        data: PolicyRequestDto
    ): Promise<Policy>;
    updateInTx(
        tx: IDatabaseTransactionClient,
        roleId: string,
        id: string,
        data: PolicyUpdateRequestDto
    ): Promise<Policy>;
    deleteInTx(
        tx: IDatabaseTransactionClient,
        roleId: string,
        id: string
    ): Promise<Policy>;
}
