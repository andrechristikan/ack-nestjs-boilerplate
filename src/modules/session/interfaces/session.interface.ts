import type { IOutboxEffect } from '@common/outbox/interfaces/outbox.interface';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import type {
    EnumQueueName,
    Prisma,
    Session,
} from '@generated/prisma-client/client';
import type { EnumSessionProcess } from '@modules/session/enums/session.enum';
import type {
    SessionListSelect,
    SessionRefSelect,
} from '@modules/session/constants/session.constant';
import type { IUserRefView } from '@modules/user/interfaces/user.interface';

export type ISessionList = Prisma.SessionGetPayload<{
    select: typeof SessionListSelect;
}>;

export interface ISessionView extends Omit<ISessionList, 'user' | 'revokedBy'> {
    user: IUserRefView;
    revokedBy: IUserRefView | null;
}

export type ISessionRef = Prisma.SessionGetPayload<{
    select: typeof SessionRefSelect;
}>;

export type ISessionLogin = Pick<Session, 'jtiDigest'>;

export interface ISessionPurgeLoginsPayload {
    userId: string;
    sessions: ISessionRef[];
}

export interface ISessionPurgeLoginsEffect extends IOutboxEffect {
    queue: typeof EnumQueueName.session;
    name: EnumSessionProcess.purgeLogins;
    data: ISessionPurgeLoginsPayload;
}

export interface ISessionPurgeExpiredQueueResponse extends IQueueResponse {
    sessions: number;
}

export interface ISessionPurgeLoginsQueueResponse extends IQueueResponse {
    countSessions: number;
}
