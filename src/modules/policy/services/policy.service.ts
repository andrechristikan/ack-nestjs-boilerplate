import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type {
    IPaginationQueryCursorParams,
    IPaginationQueryOffsetParams,
} from '@common/pagination/interfaces/pagination.interface';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { PolicyForbiddenException } from '@modules/policy/exceptions/policy.forbidden.exception';
import { PolicyRoleTypeInvalidException } from '@modules/policy/exceptions/policy.role-type-invalid.exception';
import { PolicyNotFoundException } from '@modules/policy/exceptions/policy.not-found.exception';
import { PolicyAbilityFactory } from '@modules/policy/factories/policy.ability.factory';
import type { PolicyRequestDto } from '@modules/policy/dtos/request/policy.request.dto';
import type { PolicyUpdateRequestDto } from '@modules/policy/dtos/request/policy.update.request.dto';
import { PolicyRepository } from '@modules/policy/repositories/policy.repository';
import { Injectable } from '@nestjs/common';
import { EnumRoleType } from '@generated/prisma-client/client';
import type { Policy } from '@generated/prisma-client/client';
import type { IUser } from '@modules/user/interfaces/user.interface';

@Injectable()
export class PolicyService {
    constructor(
        private readonly policyAbilityFactory: PolicyAbilityFactory,
        private readonly policyRepository: PolicyRepository
    ) {}

    validatePolicyGuard(
        user: IUser,
        policies: Policy[],
        requiredPolicies: PolicyRequestDto[]
    ): boolean {
        const { role } = user;

        if (role.type === EnumRoleType.superAdmin) {
            return true;
        }

        const userPolicies = this.policyAbilityFactory.createByUser(policies);
        const policyHandler = this.policyAbilityFactory.handlerPolicies(
            userPolicies,
            requiredPolicies
        );
        if (!policyHandler) {
            throw new PolicyForbiddenException();
        }

        return true;
    }

    assertRoleTypeAllowed(roleType: EnumRoleType): void {
        if (roleType === EnumRoleType.user) {
            throw new PolicyRoleTypeInvalidException();
        }
    }

    async getListOffsetByAdmin(
        roleId: string,
        pagination: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<Policy>> {
        return this.policyRepository.findWithPaginationOffsetByAdmin(
            roleId,
            pagination
        );
    }

    async getListCursorBySystem(
        roleId: string,
        pagination: IPaginationQueryCursorParams
    ): Promise<IResponsePaginationReturn<Policy>> {
        return this.policyRepository.findWithPaginationCursorBySystem(
            roleId,
            pagination
        );
    }

    async createByAdminInTx(
        tx: IDatabaseTransactionClient,
        roleId: string,
        data: PolicyRequestDto
    ): Promise<Policy> {
        return this.policyRepository.createInTx(tx, roleId, data);
    }

    async updateByAdminInTx(
        tx: IDatabaseTransactionClient,
        roleId: string,
        id: string,
        data: PolicyUpdateRequestDto
    ): Promise<Policy> {
        return this.policyRepository.updateInTx(tx, roleId, id, data);
    }

    async getOneByRoleAndId(roleId: string, id: string): Promise<Policy> {
        const policy = await this.policyRepository.findOneByRoleIdAndId(
            roleId,
            id
        );
        if (!policy) {
            throw new PolicyNotFoundException();
        }

        return policy;
    }

    async deleteByAdminInTx(
        tx: IDatabaseTransactionClient,
        roleId: string,
        id: string
    ): Promise<Policy> {
        return this.policyRepository.deleteInTx(tx, roleId, id);
    }
}
