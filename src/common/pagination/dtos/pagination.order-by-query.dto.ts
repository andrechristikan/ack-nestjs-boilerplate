import { z } from 'zod';

/** @public */
export const PaginationOrderByQuerySchema = z.object({
    orderBy: z.string().optional().meta({
        description: 'Sort preset name of the list',
        example: 'latest',
    }),
});

/** @public */
export type PaginationOrderByQueryDto = z.infer<
    typeof PaginationOrderByQuerySchema
>;
