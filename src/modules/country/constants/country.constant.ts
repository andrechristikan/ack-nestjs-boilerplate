import type { Prisma } from '@generated/prisma-client/client';

/** @public */
export const CountryPhoneCodeRegex = /^\+[1-9]\d*$/;

/** @public */
export const CountryRefSelect = {
    id: true,
} satisfies Prisma.CountrySelect;
