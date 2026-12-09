import { Injectable } from '@nestjs/common';
import { HelperArrayService } from '@common/helper/services/helper.array.service';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { PaginationFilterValueSeparator } from '@common/pagination/constants/pagination.constant';
import {
    EnumPaginationFilterBoolean,
    EnumPaginationFilterDateBetweenType,
} from '@common/pagination/enums/pagination.enum';
import { PaginationFilterInvalidValueEnumException } from '@common/pagination/exceptions/pagination.filter-invalid-value-enum.exception';
import { PaginationFilterInvalidValueException } from '@common/pagination/exceptions/pagination.filter-invalid-value.exception';
import type {
    IPaginationDate,
    IPaginationEqual,
    IPaginationIn,
    IPaginationNin,
    IPaginationNotEqual,
    IPaginationQueryFilterDateOptions,
    IPaginationQueryFilterEqualOptions,
    IPaginationQueryFilterOptions,
    IPaginationQueryFilterResult,
} from '@common/pagination/interfaces/pagination.interface';

@Injectable()
export class PaginationFilterUtil {
    constructor(
        private readonly helperDateService: HelperDateService,
        private readonly helperArrayService: HelperArrayService
    ) {}

    private equal<TField extends string>(
        field: TField,
        value: unknown,
        options?: IPaginationQueryFilterEqualOptions
    ): IPaginationQueryFilterResult<Record<string, IPaginationEqual>> | null {
        if (typeof value !== 'string' || value.trim() === '') {
            return null;
        }

        const finalValue = this.coerceEqualValue(field, value, options);
        const customField = options?.customField ?? field;

        return {
            where: {
                [customField]: {
                    equals: finalValue,
                },
            },
            storeFilter: { [field]: finalValue },
        };
    }

    private coerceEqualValue(
        field: string,
        value: string,
        options?: IPaginationQueryFilterEqualOptions
    ): string | number | boolean {
        if (options?.isBoolean === true) {
            const booleanString = value.trim();
            if (
                booleanString !== EnumPaginationFilterBoolean.true &&
                booleanString !== EnumPaginationFilterBoolean.false
            ) {
                throw new PaginationFilterInvalidValueException(field);
            }

            return booleanString === EnumPaginationFilterBoolean.true;
        }

        if (options?.isNumber === true) {
            const parsed = Number.parseFloat(value.trim());
            if (Number.isNaN(parsed)) {
                throw new PaginationFilterInvalidValueException(field);
            }

            return parsed;
        }

        return value.trim();
    }

    private parseEnumValues<T, TField extends string>(
        field: TField,
        value: unknown,
        defaultEnum: T[]
    ): string[] | null {
        if (
            typeof value !== 'string' ||
            value.trim() === '' ||
            !defaultEnum ||
            defaultEnum.length === 0
        ) {
            return null;
        }

        const finalValue = this.helperArrayService.unique(
            value
                .split(PaginationFilterValueSeparator)
                .map(entry => entry.trim())
                .filter(entry => entry !== '')
        );

        if (finalValue.length === 0) {
            return null;
        }

        if (!finalValue.every(entry => defaultEnum.includes(entry as T))) {
            throw new PaginationFilterInvalidValueEnumException(
                field,
                defaultEnum.join(', ')
            );
        }

        return finalValue;
    }

    equalBoolean<TField extends string>(
        field: TField,
        value: unknown,
        options?: IPaginationQueryFilterOptions
    ): IPaginationQueryFilterResult<Record<string, IPaginationEqual>> | null {
        if (typeof value === 'boolean') {
            const customField = options?.customField ?? field;

            return {
                where: {
                    [customField]: {
                        equals: value,
                    },
                },
                storeFilter: { [field]: value },
            };
        }

        return this.equal(field, value, {
            ...options,
            isBoolean: true,
        });
    }

    equalString<TField extends string>(
        field: TField,
        value: unknown,
        options?: IPaginationQueryFilterOptions
    ): IPaginationQueryFilterResult<Record<string, IPaginationEqual>> | null {
        return this.equal(field, value, options);
    }

    equalNumber<TField extends string>(
        field: TField,
        value: unknown,
        options?: IPaginationQueryFilterOptions
    ): IPaginationQueryFilterResult<Record<string, IPaginationEqual>> | null {
        return this.equal(field, value, {
            ...options,
            isNumber: true,
        });
    }

    notEqual<TField extends string>(
        field: TField,
        value: unknown,
        options?: IPaginationQueryFilterEqualOptions
    ): IPaginationQueryFilterResult<
        Record<string, IPaginationNotEqual>
    > | null {
        if (typeof value !== 'string' || value.trim() === '') {
            return null;
        }

        const finalValue = this.coerceEqualValue(field, value, options);
        const customField = options?.customField ?? field;

        return {
            where: {
                [customField]: {
                    not: finalValue,
                },
            },
            storeFilter: { [field]: finalValue },
        };
    }

    inEnum<T, TField extends string>(
        field: TField,
        value: unknown,
        defaultEnum: T[],
        options?: IPaginationQueryFilterOptions
    ): IPaginationQueryFilterResult<Record<string, IPaginationIn>> | null {
        const values = this.parseEnumValues(field, value, defaultEnum);
        if (values === null) {
            return null;
        }

        const customField = options?.customField ?? field;

        return {
            where: { [customField]: { in: values } },
            storeFilter: { [field]: values },
        };
    }

    ninEnum<T, TField extends string>(
        field: TField,
        value: unknown,
        defaultEnum: T[],
        options?: IPaginationQueryFilterOptions
    ): IPaginationQueryFilterResult<Record<string, IPaginationNin>> | null {
        const values = this.parseEnumValues(field, value, defaultEnum);
        if (values === null) {
            return null;
        }

        const customField = options?.customField ?? field;

        return {
            where: { [customField]: { notIn: values } },
            storeFilter: { [field]: values },
        };
    }

    dateBetween<TField extends string>(
        field: TField,
        value: unknown,
        options?: IPaginationQueryFilterDateOptions
    ): IPaginationQueryFilterResult<Record<string, IPaginationDate>> | null {
        if (typeof value !== 'string' || value.trim() === '') {
            return null;
        }

        const isIso = this.helperDateService.checkIso(value);
        if (!isIso) {
            throw new PaginationFilterInvalidValueException(field);
        }

        const dayOf = options?.dayOf ?? null;
        const finalValue = this.helperDateService.createFromIso(value, {
            ...(dayOf !== null && { dayOf }),
        });
        const customField = options?.customField ?? field;
        const operation = options?.type
            ? options.type === EnumPaginationFilterDateBetweenType.start
                ? 'gte'
                : 'lte'
            : 'equals';

        return {
            where: {
                [customField]: {
                    [operation]: finalValue,
                },
            },
            storeFilter: { [field]: finalValue },
        };
    }
}
