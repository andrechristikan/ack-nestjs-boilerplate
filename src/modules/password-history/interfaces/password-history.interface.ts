import type { Prisma } from '@generated/prisma-client/client';
import { EnumPasswordHistoryType } from '@generated/prisma-client/client';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import type { PasswordHistoryListSelect } from '@modules/password-history/constants/password-history.constant';
import type { IUserRefView } from '@modules/user/interfaces/user.interface';

export type IPasswordHistoryList = Prisma.PasswordHistoryGetPayload<{
    select: typeof PasswordHistoryListSelect;
}>;

export interface IPasswordHistoryView extends Omit<
    IPasswordHistoryList,
    'user'
> {
    user: IUserRefView;
}

export interface IPasswordHistoryCreate {
    userId: string;
    password: string;
    type: EnumPasswordHistoryType;
    expiredAt: Date;
    createdAt: Date;
    createdBy: string;
}

export interface IPasswordHistoryPurgeExpiredQueueResponse extends IQueueResponse {
    passwordHistories: number;
}
