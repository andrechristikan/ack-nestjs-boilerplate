import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type { UserAddMobileNumberRequestDto } from '@modules/user/dtos/request/user.add-mobile-number.request.dto';
import type {
    IUserMobileNumber,
    IUserMobileNumberSummary,
} from '@modules/user/interfaces/user.interface';

export interface IUserMobileNumberRepository {
    findOneMobileNumber(
        userId: string,
        mobileNumberId: string
    ): Promise<IUserMobileNumberSummary | null>;
    findManyByUser(userId: string): Promise<IUserMobileNumber[]>;
    findOnePrimaryInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<IUserMobileNumberSummary | null>;
    findOneEarliestVerifiedExceptInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        mobileNumberId: string
    ): Promise<IUserMobileNumberSummary | null>;
    findOnePrimaryVerifiedByUser(
        userId: string
    ): Promise<IUserMobileNumberSummary | null>;
    countLiveByUser(userId: string): Promise<number>;
    existsMobileNumber(
        userId: string,
        { number, countryId, phoneCode }: UserAddMobileNumberRequestDto,
        excludeId: string | null
    ): Promise<boolean>;
    addInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        { number, countryId, phoneCode }: UserAddMobileNumberRequestDto
    ): Promise<IUserMobileNumber>;
    updateInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        mobileNumberId: string,
        { number, countryId, phoneCode }: UserAddMobileNumberRequestDto
    ): Promise<IUserMobileNumber>;
    markVerifiedInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        mobileNumberId: string,
        verifiedAt: Date
    ): Promise<boolean>;
    setPrimaryInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        mobileNumberId: string
    ): Promise<boolean>;
    clearPrimaryInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<void>;
    softDeleteInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        mobileNumberId: string,
        deletedAt: Date
    ): Promise<void>;
    softDeleteByUserInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        deletedAt: Date
    ): Promise<void>;
}
