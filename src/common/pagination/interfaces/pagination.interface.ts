import { EnumHelperDateDayOf } from '@common/helper/enums/helper.enum';
import {
    EnumPaginationFilterDateBetweenType,
    EnumPaginationOrderDirectionType,
    EnumPaginationType,
} from '@common/pagination/enums/pagination.enum';
import type { PaginationInvalidPageException } from '@common/pagination/exceptions/pagination.invalid-page.exception';
import type { PaginationPageCannotBeLessThanOneException } from '@common/pagination/exceptions/pagination.page-cannot-be-less-than-one.exception';
import type { PaginationPageExceedsMaximumException } from '@common/pagination/exceptions/pagination.page-exceeds-maximum.exception';
import type { Prisma } from '@generated/prisma-client/client';

export type IPaginationQueryFilter = Record<
    string,
    string | number | boolean | Array<string | number | boolean> | Date
>;

export type IPaginationOrderByValue =
    | EnumPaginationOrderDirectionType
    | {
          sort: EnumPaginationOrderDirectionType;
          nulls: Prisma.NullsOrder;
      };

export type IPaginationOrderBy = Record<string, IPaginationOrderByValue>;

export interface IPaginationQuery {
    search?: string;
    filters?: IPaginationQueryFilter;
    page: number;
    perPage: number;
    cursor?: string;
    orderBy: string;
    availableSearch: readonly string[];
    availableOrderBy: readonly string[];
}

export type IPaginationOrderByTerm<TKey extends string> = {
    [K in TKey]: Record<K, IPaginationOrderByValue>;
}[TKey];

export type IPaginationOrderByPresets<
    TField extends string = string,
    TName extends string = string,
> = Readonly<Record<TName, readonly IPaginationOrderByTerm<TField>[]>>;

export interface IPaginationQueryPresetOptions<
    T extends IPaginationOrderByPresets,
> {
    orderBy: T;
    defaultOrderBy: Extract<keyof T, string>;
}

export interface IPaginationQueryOffsetOptions<
    T extends IPaginationOrderByPresets,
> extends IPaginationQueryPresetOptions<T> {
    availableSearch?: readonly string[];
    defaultPerPage?: number;
}

export interface IPaginationQueryCursorOptions<
    T extends IPaginationOrderByPresets,
> extends IPaginationQueryPresetOptions<T> {
    scope: string;
    availableSearch?: readonly string[];
    defaultPerPage?: number;
}

export interface IPaginationSearchWhere {
    OR: Array<Record<string, Prisma.StringFilter>>;
}

export interface IPaginationQueryReturn {
    where?: IPaginationSearchWhere;
    orderBy: IPaginationOrderBy[];
    limit: number;
}

export interface IPaginationQueryOffsetParams extends IPaginationQueryReturn {
    skip: number;
}

export interface IPaginationQueryCursorParams extends IPaginationQueryReturn {
    cursor?: string;
    fingerprint: string;
}

export interface IPaginationDelegate {
    findMany(args: never): PromiseLike<object[]>;
    count(args: never): PromiseLike<number>;
}

export type IPaginationDelegateArgs<TDelegate> = Prisma.Args<
    TDelegate,
    'findMany'
>;

export type IPaginationDelegateShape<TDelegate> =
    | {
          select?: IPaginationDelegateArgs<TDelegate> extends {
              select?: infer TSelect;
          }
              ? TSelect
              : never;
          include?: never;
      }
    | {
          include?: IPaginationDelegateArgs<TDelegate> extends {
              include?: infer TInclude;
          }
              ? TInclude
              : never;
          select?: never;
      };

export type IPaginationDelegateRow<TDelegate, TShape> =
    Prisma.Result<TDelegate, TShape, 'findMany'> extends ReadonlyArray<
        infer TRow
    >
        ? TRow
        : never;

export type IPaginationOffsetArgs<TDelegate> = Omit<
    IPaginationQueryOffsetParams,
    'where'
> & {
    where?: NonNullable<IPaginationDelegateArgs<TDelegate>['where']>;
};

export type IPaginationCursorArgs<TDelegate> = Omit<
    IPaginationQueryCursorParams,
    'where'
> & {
    where?: NonNullable<IPaginationDelegateArgs<TDelegate>['where']>;
    includeCount?: boolean;
};

export type IPaginationPageException =
    | PaginationInvalidPageException
    | PaginationPageExceedsMaximumException
    | PaginationPageCannotBeLessThanOneException;

export interface IPaginationQueryFilterOptions {
    customField?: string;
}

export interface IPaginationQueryFilterEqualOptions extends IPaginationQueryFilterOptions {
    isBoolean?: boolean;
    isNumber?: boolean;
}

export interface IPaginationQueryFilterDateOptions extends IPaginationQueryFilterOptions {
    dayOf?: EnumHelperDateDayOf;
    type?: EnumPaginationFilterDateBetweenType;
}

export interface IPaginationIn {
    in: string[];
}

export interface IPaginationNin {
    notIn: string[];
}

export interface IPaginationEqual {
    equals: string | number | boolean;
}

export interface IPaginationNotEqual {
    not: string | number | boolean;
}

export interface IPaginationDate {
    gte?: Date;
    lte?: Date;
    equals?: Date;
}

export interface IPaginationOffsetReturn<T = unknown> {
    type: EnumPaginationType.offset;
    count: number;
    perPage: number;
    hasNext: boolean;
    hasPrevious: boolean;
    page: number;
    nextPage?: number;
    previousPage?: number;
    totalPage: number;
    data: T[];
}

export interface IPaginationCursorReturn<T = unknown> {
    type: EnumPaginationType.cursor;
    count?: number;
    perPage: number;
    hasNext: boolean;
    cursor?: string;
    data: T[];
}

export type IPaginationCursorScalar = string | number | boolean | Date;

export type IPaginationCursorJsonValue =
    string | number | boolean | { $date: string };

export interface IPaginationCursorKeyset {
    OR: Record<
        string,
        | IPaginationCursorScalar
        | { gt: IPaginationCursorScalar }
        | { lt: IPaginationCursorScalar }
    >[];
}

export interface IPaginationCursorToken {
    values: Record<string, IPaginationCursorJsonValue>;
    fingerprint: string;
}

export interface IPaginationQueryFilterResult<
    TWhere extends Record<string, unknown>,
> {
    where: TWhere;
    storeFilter: IPaginationQueryFilter;
}

export type IPaginationQueryPatch = Partial<IPaginationQuery>;

export type IPaginationResponseState = IPaginationQueryPatch &
    Pick<IPaginationQuery, 'orderBy' | 'availableOrderBy'>;
