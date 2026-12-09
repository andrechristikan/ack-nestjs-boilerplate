import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import { EnumActivityLogAction } from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { UserMobileNumberAlreadyVerifiedException } from '@modules/user/exceptions/user.mobile-number-already-verified.exception';
import { UserTokenInvalidException } from '@modules/user/exceptions/user.token-invalid.exception';
import { FeatureFlagService } from '@modules/feature-flag/services/feature-flag.service';
import {
    EnumFeatureFlagKey,
    EnumFeatureFlagMetadataKey,
} from '@modules/feature-flag/enums/feature-flag.enum';
import { UserMobileNumberCapReachedException } from '@modules/user/exceptions/user.mobile-number-cap-reached.exception';
import { UserMobileNumberExistException } from '@modules/user/exceptions/user.mobile-number-exist.exception';
import { UserMobileNumberInvalidException } from '@modules/user/exceptions/user.mobile-number-invalid.exception';
import { UserMobileNumberNotVerifiedException } from '@modules/user/exceptions/user.mobile-number-not-verified.exception';
import { UserMobileNumberNotFoundException } from '@modules/user/exceptions/user.mobile-number-not-found.exception';
import { UserMobileNumberVerifiedUpdateForbiddenException } from '@modules/user/exceptions/user.mobile-number-verified-update-forbidden.exception';
import type {
    IUserMobileNumber,
    IUserMobileNumberInput,
    IUserMobileNumberSummary,
} from '@modules/user/interfaces/user.interface';
import { UserMobileNumberRepository } from '@modules/user/repositories/user.mobile-number.repository';
import { UserService } from '@modules/user/services/user.service';
import { UserVerificationService } from '@modules/user/services/user.verification.service';
import { Injectable } from '@nestjs/common';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class UserMobileNumberService {
    constructor(
        private readonly userMobileNumberRepository: UserMobileNumberRepository,
        private readonly userService: UserService,
        private readonly userVerificationService: UserVerificationService,
        private readonly helperDateService: HelperDateService,
        private readonly outboxService: OutboxService,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly featureFlagService: FeatureFlagService
    ) {}

    private checkMobileNumber(
        phoneCodes: string[],
        phoneCode: string
    ): boolean {
        return phoneCodes.includes(phoneCode);
    }

    async getListByUser(userId: string): Promise<IUserMobileNumber[]> {
        return this.userMobileNumberRepository.findManyByUser(userId);
    }

    async existsMobileNumber(
        userId: string,
        input: IUserMobileNumberInput,
        excludeId: string | null
    ): Promise<boolean> {
        return this.userMobileNumberRepository.existsMobileNumber(
            userId,
            input,
            excludeId
        );
    }

    /** Reads the mobileNumberMaxPerUser metadata and the live count of the user (unverified included) together; throws UserMobileNumberCapReachedException at the cap. */
    async assertCapAvailable(userId: string): Promise<void> {
        const [maxPerUser, count] = await Promise.all([
            this.featureFlagService.getMetadataNumber(
                EnumFeatureFlagKey.mobileNumber,
                EnumFeatureFlagMetadataKey.mobileNumberMaxPerUser
            ),
            this.userMobileNumberRepository.countLiveByUser(userId),
        ]);
        if (count >= maxPerUser) {
            throw new UserMobileNumberCapReachedException();
        }
    }

    /** Throws UserMobileNumberInvalidException when the phone code is outside the country's list, then UserMobileNumberExistException when the number is a duplicate. */
    assertMobileNumberAllowed(
        countryPhoneCodes: string[],
        phoneCode: string,
        isDuplicate: boolean
    ): void {
        const checkValidMobileNumber = this.checkMobileNumber(
            countryPhoneCodes,
            phoneCode
        );
        if (!checkValidMobileNumber) {
            throw new UserMobileNumberInvalidException();
        }

        if (isDuplicate) {
            throw new UserMobileNumberExistException();
        }
    }

    /** Adds the mobile number, sends its verification code, touches the user (clearing the password attempt when its password was checked), and adds the entry on the caller's transaction. */
    async addMobileNumberInTx(
        tx: IDatabaseTransactionClient,
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        { number, countryId, phoneCode }: IUserMobileNumberInput,
        isPasswordChecked: boolean
    ): Promise<IUserMobileNumber> {
        const userId = authContext.userId;
        const mobileNumber = await this.userMobileNumberRepository.addInTx(
            tx,
            userId,
            {
                number,
                countryId,
                phoneCode,
            }
        );
        const to = this.toDialableNumber(mobileNumber);
        await Promise.all([
            this.userVerificationService.sendMobileInTx(
                tx,
                userId,
                mobileNumber.id,
                to
            ),
            this.userService.touchUpdatedByInTx(tx, userId, isPasswordChecked),
        ]);

        const entry = this.activityLogQueue.recordEffect(
            requestContext,
            apiKeyContext,
            authContext,
            null,
            {
                action: EnumActivityLogAction.userMobileNumberAdded,
            }
        );
        await this.outboxService.addInTx(tx, entry);

        return mobileNumber;
    }

    async getOneMobileNumber(
        userId: string,
        mobileNumberId: string
    ): Promise<IUserMobileNumberSummary> {
        const mobileNumber =
            await this.userMobileNumberRepository.findOneMobileNumber(
                userId,
                mobileNumberId
            );
        if (!mobileNumber) {
            throw new UserMobileNumberNotFoundException();
        }

        return mobileNumber;
    }

    /** Resolves the number of the user; throws when it is not the user's or is already verified. */
    async getOneUnverifiedMobileNumber(
        userId: string,
        mobileNumberId: string
    ): Promise<IUserMobileNumberSummary> {
        const mobileNumber = await this.getOneMobileNumber(
            userId,
            mobileNumberId
        );
        if (mobileNumber.isVerified) {
            throw new UserMobileNumberAlreadyVerifiedException();
        }

        return mobileNumber;
    }

    /** Resolves the number of the user; throws when it is not the user's or is not verified. */
    async getOneVerifiedMobileNumber(
        userId: string,
        mobileNumberId: string
    ): Promise<IUserMobileNumberSummary> {
        const mobileNumber = await this.getOneMobileNumber(
            userId,
            mobileNumberId
        );
        if (!mobileNumber.isVerified) {
            throw new UserMobileNumberNotVerifiedException();
        }

        return mobileNumber;
    }

    /** Marks the number verified now on the caller's transaction; throws when it was verified or deleted first. */
    async markVerifiedInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        mobileNumberId: string
    ): Promise<void> {
        const verifiedAt = this.helperDateService.now();
        const isMarked = await this.userMobileNumberRepository.markVerifiedInTx(
            tx,
            userId,
            mobileNumberId,
            verifiedAt
        );
        if (!isMarked) {
            throw new UserTokenInvalidException();
        }
    }

    /** Sets the number primary on the caller's transaction when the user has no primary; a guarded set that matches no row returns silently, another primary having appeared. */
    async setFirstPrimaryInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        mobileNumberId: string
    ): Promise<void> {
        const primary =
            await this.userMobileNumberRepository.findOnePrimaryInTx(
                tx,
                userId
            );
        if (primary) {
            return;
        }

        await this.userMobileNumberRepository.setPrimaryInTx(
            tx,
            userId,
            mobileNumberId
        );
    }

    /** Clears the user's primary, then sets the given number primary on the caller's transaction; a guarded set that matches no live row throws UserMobileNumberNotFoundException. */
    async updatePrimaryInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        mobileNumberId: string
    ): Promise<void> {
        await this.userMobileNumberRepository.clearPrimaryInTx(tx, userId);
        const isSet = await this.userMobileNumberRepository.setPrimaryInTx(
            tx,
            userId,
            mobileNumberId
        );
        if (!isSet) {
            throw new UserMobileNumberNotFoundException();
        }
    }

    /** Hands primary to the user's earliest verified live number other than the given one (ascending verifiedAt, id tie-break); with none left the user has no primary. */
    async moveFromInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        mobileNumberId: string
    ): Promise<void> {
        const next =
            await this.userMobileNumberRepository.findOneEarliestVerifiedExceptInTx(
                tx,
                userId,
                mobileNumberId
            );
        if (!next) {
            return;
        }

        await this.userMobileNumberRepository.setPrimaryInTx(
            tx,
            userId,
            next.id
        );
    }

    /** The `<phoneCode><number>` of the user's verified primary, null when there is none. */
    async getPrimaryDialableByUser(userId: string): Promise<string | null> {
        const primary =
            await this.userMobileNumberRepository.findOnePrimaryVerifiedByUser(
                userId
            );
        if (!primary) {
            return null;
        }

        return this.toDialableNumber(primary);
    }

    /** Joins the stored phone code, which holds its leading `+`, and the number. */
    toDialableNumber({ phoneCode, number }: IUserMobileNumberSummary): string {
        return `${phoneCode}${number}`;
    }

    /** Throws UserMobileNumberVerifiedUpdateForbiddenException when the number is verified, primary or not. */
    assertMobileNumberUpdatable({
        isVerified,
    }: IUserMobileNumberSummary): void {
        if (isVerified) {
            throw new UserMobileNumberVerifiedUpdateForbiddenException();
        }
    }

    /** True when the number or the phone code differs from the stored one. */
    isDestinationChanged(
        current: IUserMobileNumberSummary,
        { number, phoneCode }: IUserMobileNumberInput
    ): boolean {
        return current.number !== number || current.phoneCode !== phoneCode;
    }

    /** Updates the unverified mobile number, touches the user (clearing the password attempt when its password was checked), and adds the entry on the caller's transaction; a changed number or phone code sends a new code to the new destination. */
    async updateMobileNumberInTx(
        tx: IDatabaseTransactionClient,
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        current: IUserMobileNumberSummary,
        input: IUserMobileNumberInput,
        isPasswordChecked: boolean
    ): Promise<IUserMobileNumber> {
        const userId = authContext.userId;
        const { number, countryId, phoneCode } = input;
        const isChanged = this.isDestinationChanged(current, input);

        const mobileNumber = await this.userMobileNumberRepository.updateInTx(
            tx,
            userId,
            current.id,
            {
                number,
                countryId,
                phoneCode,
            }
        );
        const writes = [
            this.userService.touchUpdatedByInTx(tx, userId, isPasswordChecked),
        ];
        if (isChanged) {
            const to = this.toDialableNumber(mobileNumber);
            const send = this.userVerificationService.sendMobileInTx(
                tx,
                userId,
                mobileNumber.id,
                to
            );
            writes.push(send);
        }
        await Promise.all(writes);

        const entry = this.activityLogQueue.recordEffect(
            requestContext,
            apiKeyContext,
            authContext,
            null,
            {
                action: EnumActivityLogAction.userMobileNumberUpdated,
            }
        );
        await this.outboxService.addInTx(tx, entry);

        return mobileNumber;
    }

    /** Soft-deletes the mobile number, touches the user (clearing the password attempt when its password was checked), marks the number's unused codes used, and adds the entry on the caller's transaction; deleting the primary hands it to the verified number with the smallest verifiedAt, or leaves none; a delete that matches no live row throws AppUnknownException. */
    async deleteMobileNumberInTx(
        tx: IDatabaseTransactionClient,
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        mobileNumberId: string,
        isPasswordChecked: boolean
    ): Promise<void> {
        const userId = authContext.userId;
        const deletedAt = this.helperDateService.now();
        // Sequential by design: a statement whose failure is the answer, awaited before an unrelated write; side effects whose order is part of the contract
        await this.userService.touchUpdatedByInTx(
            tx,
            userId,
            isPasswordChecked
        );
        const primary =
            await this.userMobileNumberRepository.findOnePrimaryInTx(
                tx,
                userId
            );
        await this.userMobileNumberRepository.softDeleteInTx(
            tx,
            userId,
            mobileNumberId,
            deletedAt
        );

        if (primary?.id === mobileNumberId) {
            await this.moveFromInTx(tx, userId, mobileNumberId);
        }
        await this.userVerificationService.expireActiveByMobileNumberInTx(
            tx,
            mobileNumberId
        );

        const entry = this.activityLogQueue.recordEffect(
            requestContext,
            apiKeyContext,
            authContext,
            null,
            {
                action: EnumActivityLogAction.userMobileNumberDeleted,
            }
        );
        await this.outboxService.addInTx(tx, entry);
    }

    async softDeleteByUserInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        deletedAt: Date
    ): Promise<void> {
        await this.userMobileNumberRepository.softDeleteByUserInTx(
            tx,
            userId,
            deletedAt
        );
    }
}
