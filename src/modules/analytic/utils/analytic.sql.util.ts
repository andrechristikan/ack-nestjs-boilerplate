import { EnumPaginationOrderDirectionType } from '@common/pagination/enums/pagination.enum';
import type {
    IPaginationOrderBy,
    IPaginationOrderByValue,
    IPaginationQueryOffsetParams,
} from '@common/pagination/interfaces/pagination.interface';
import { Prisma } from '@generated/prisma-client/client';
import type {
    IAnalyticDateRange,
    IAnalyticGroupOrder,
    IAnalyticImpossibleTravelThresholds,
} from '@modules/analytic/interfaces/analytic.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AnalyticSqlUtil {
    private direction(value: IPaginationOrderByValue): string {
        if (typeof value === 'string') {
            return value.toUpperCase();
        }

        return `${value.sort} NULLS ${value.nulls}`.toUpperCase();
    }

    toDate(date: Date): Prisma.Sql {
        return Prisma.sql`(${date}::timestamptz AT TIME ZONE 'UTC')`;
    }

    /** Writes the term keys, the tiebreak, and the alias into the SQL text unbound: the caller passes constants, never a client value. */
    orderBy(
        terms: IPaginationOrderBy[],
        tiebreak: string,
        alias: string | null
    ): Prisma.Sql {
        const prefix = alias === null ? '' : `${alias}.`;
        const values = new Map<string, IPaginationOrderByValue>(
            terms.flatMap(term => Object.entries(term))
        );
        if (!values.has(tiebreak)) {
            values.set(tiebreak, EnumPaginationOrderDirectionType.asc);
        }

        const columns: string[] = [];
        for (const [field, value] of values) {
            const direction = this.direction(value);
            columns.push(`${prefix}"${field}" ${direction}`);
        }

        return Prisma.raw(columns.join(', '));
    }

    /** Reads a term on `countField` as the count and any other as the grouped column, which always ends the order. */
    groupOrder(
        terms: IPaginationOrderBy[],
        countField: string
    ): IAnalyticGroupOrder[] {
        const order = terms
            .flatMap(term => Object.entries(term))
            .map(([field, value]) => ({
                isCount: field === countField,
                direction: typeof value === 'string' ? value : value.sort,
            }));
        if (order.every(({ isCount }) => isCount)) {
            order.push({
                isCount: false,
                direction: EnumPaginationOrderDirectionType.asc,
            });
        }

        return order;
    }

    page(
        source: Prisma.Sql,
        params: IPaginationQueryOffsetParams,
        tiebreak: string
    ): Prisma.Sql {
        const orderBy = this.orderBy(params.orderBy, tiebreak, null);

        return Prisma.sql`SELECT * FROM (${source}) source ORDER BY ${orderBy} LIMIT ${params.limit} OFFSET ${params.skip}`;
    }

    impossibleTravel(
        range: IAnalyticDateRange,
        { minDistanceKm, maxDeltaInMs }: IAnalyticImpossibleTravelThresholds
    ): Prisma.Sql {
        const start = this.toDate(range.startDate);
        const end = this.toDate(range.endDate);

        return Prisma.sql`
            WITH located AS (
                SELECT
                    id,
                    "userId",
                    "createdAt",
                    ("geoLocation"->>'latitude')::float8 AS lat,
                    ("geoLocation"->>'longitude')::float8 AS lng
                FROM sessions
                WHERE "createdAt" >= ${start} AND "createdAt" < ${end} AND "geoLocation" IS NOT NULL
            ), paired AS (
                SELECT
                    *,
                    lag(id) OVER w AS "previousId",
                    lag(lat) OVER w AS "previousLat",
                    lag(lng) OVER w AS "previousLng",
                    lag("createdAt") OVER w AS "previousAt"
                FROM located
                WINDOW w AS (PARTITION BY "userId" ORDER BY "createdAt", id)
            ), measured AS (
                SELECT
                    "userId",
                    "previousId" AS "fromSessionId",
                    id AS "toSessionId",
                    "createdAt" AS "occurredAt",
                    (extract(epoch FROM "createdAt" - "previousAt") * 1000)::float8 AS "deltaMs",
                    2 * 6371 * asin(least(1, sqrt(
                        power(sin(radians(lat - "previousLat") / 2), 2)
                        + cos(radians("previousLat")) * cos(radians(lat)) * power(sin(radians(lng - "previousLng") / 2), 2)
                    ))) AS "distanceKm"
                FROM paired
                WHERE "previousId" IS NOT NULL AND num_nulls(lat, lng, "previousLat", "previousLng") = 0
            )
            SELECT * FROM measured
            WHERE "distanceKm" > ${minDistanceKm}::float8 AND "deltaMs" < ${maxDeltaInMs}::float8`;
    }
}
