import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@generated/prisma-client/client';
import { v7, validate } from 'uuid';
import {
    DatabaseUnavailableCodes,
    DatabaseUnavailableMessages,
    DatabaseUrlCensoredValue,
} from '@common/database/constants/database.constant';
import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { IDatabaseScalarField } from '@common/database/interfaces/database.interface';

@Injectable()
export class DatabaseUtil {
    private readonly connectTimeoutInMs: number;
    private readonly poolTimeoutInMs: number;

    constructor(private readonly configService: ConfigService) {
        this.connectTimeoutInMs = this.configService.get<number>(
            'database.connectTimeoutInMs'
        )!;
        this.poolTimeoutInMs = this.configService.get<number>(
            'database.poolTimeoutInMs'
        )!;
    }

    /** Appends the configured connect and pool timeouts, in seconds, to a connection url; the caller passes a url that carries neither `connect_timeout` nor `pool_timeout`. */
    buildClientUrl(url: string): string {
        const separator = url.includes('?') ? '&' : '?';
        const connectTimeout = Math.ceil(this.connectTimeoutInMs / 1000);
        const poolTimeout = Math.ceil(this.poolTimeoutInMs / 1000);

        return `${url}${separator}connect_timeout=${connectTimeout}&pool_timeout=${poolTimeout}`;
    }

    checkIdIsValid(id: string): boolean {
        return validate(id);
    }

    createId(): string {
        return v7();
    }

    /** Masks a connection url for a log line: the password and query are dropped, the username keeps its first letter, and a string without `scheme://` returns `DatabaseUrlCensoredValue`. */
    censorUrl(url: string): string {
        const schemeEnd = url.indexOf('://');
        if (schemeEnd === -1) {
            return DatabaseUrlCensoredValue;
        }

        const scheme = url.slice(0, schemeEnd + 3);
        const rest = url.slice(schemeEnd + 3);
        const queryStart = rest.indexOf('?');
        const withoutQuery =
            queryStart === -1 ? rest : rest.slice(0, queryStart);
        const pathStart = withoutQuery.indexOf('/');
        const authority =
            pathStart === -1 ? withoutQuery : withoutQuery.slice(0, pathStart);
        const path = pathStart === -1 ? '' : withoutQuery.slice(pathStart);
        const credentialEnd = authority.lastIndexOf('@');
        if (credentialEnd === -1) {
            return `${scheme}${authority}${path}`;
        }

        const username = authority
            .slice(0, credentialEnd)
            .split(':', 1)
            .join('');
        const hosts = authority.slice(credentialEnd + 1);
        const user =
            username === ''
                ? ''
                : `${username.slice(0, 1)}${DatabaseUrlCensoredValue}@`;

        return `${scheme}${user}${hosts}${path}`;
    }

    isUniqueCollision(error: unknown, field: IDatabaseScalarField): boolean {
        if (
            !(error instanceof Prisma.PrismaClientKnownRequestError) ||
            error.code !== EnumDatabasePrismaErrorCode.uniqueConstraint
        ) {
            return false;
        }

        const target = error.meta?.target;
        const fields = Array.isArray(target) ? target : [target];

        return fields.some(
            entry =>
                typeof entry === 'string' &&
                entry.toLowerCase().includes(field.toLowerCase())
        );
    }

    isUnavailableError(error: unknown): boolean {
        if (error instanceof Prisma.PrismaClientInitializationError) {
            return true;
        }

        if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
            return false;
        }

        return (
            DatabaseUnavailableCodes.has(error.code) ||
            (error.code === EnumDatabasePrismaErrorCode.rawQueryFailed &&
                DatabaseUnavailableMessages.some(message =>
                    error.message.includes(message)
                ))
        );
    }

    /** Deep-clones the value into a Prisma JSON input; a null value returns `Prisma.DbNull`. */
    toPlainObject<T, N = Prisma.JsonObject>(data: T): N {
        if (data === null) {
            return Prisma.DbNull as N;
        }

        return structuredClone(data as unknown) as N;
    }
}
