import { EnumNotificationChannel } from '@generated/prisma-client/client';
import { AnalyticNotificationDeliveryResponseSchema } from '@modules/analytic/dtos/response/analytic.notification-delivery.response.dto';

describe('AnalyticNotificationDeliveryResponseSchema', () => {
    const row = {
        channel: EnumNotificationChannel.email,
        total: 6,
        sent: 3,
        failed: 2,
        pending: 1,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticNotificationDeliveryResponseSchema.parse({
            channels: [row],
        });

        expect(result).toEqual({ channels: [row] });
    });

    it('strips an undeclared key', () => {
        const result = AnalyticNotificationDeliveryResponseSchema.parse({
            channels: [{ ...row, notificationId: 'notification-1' }],
        });

        expect(result).toEqual({ channels: [row] });
    });

    it('rejects an unknown channel', () => {
        const result = AnalyticNotificationDeliveryResponseSchema.safeParse({
            channels: [{ ...row, channel: 'fax' }],
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['channels', 0, 'channel'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('rejects a row with a missing count', () => {
        const { pending: _pending, ...incomplete } = row;
        const result = AnalyticNotificationDeliveryResponseSchema.safeParse({
            channels: [incomplete],
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['channels', 0, 'pending'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticNotificationDeliveryResponseSchema.shape.channels.meta()
        ).toEqual({
            description: 'Delivery counts per channel, ordered by channel',
        });
        expect(
            AnalyticNotificationDeliveryResponseSchema.shape.channels.element.shape.channel.meta()
        ).toEqual({ description: 'Delivery channel', example: 'email' });
        expect(
            AnalyticNotificationDeliveryResponseSchema.shape.channels.element.shape.total.meta()
        ).toEqual({
            description:
                'Deliveries created in the range: sent plus failed plus pending',
            example: 6,
        });
        expect(
            AnalyticNotificationDeliveryResponseSchema.shape.channels.element.shape.sent.meta()
        ).toEqual({
            description: 'Deliveries with sentAt set',
            example: expect.any(Number),
        });
        expect(
            AnalyticNotificationDeliveryResponseSchema.shape.channels.element.shape.failed.meta()
        ).toEqual({
            description:
                'Deliveries processed with sentAt still null, a send in progress or retried included',
            example: expect.any(Number),
        });
        expect(
            AnalyticNotificationDeliveryResponseSchema.shape.channels.element.shape.pending.meta()
        ).toEqual({
            description: 'Deliveries neither processed nor sent',
            example: expect.any(Number),
        });
    });
});
