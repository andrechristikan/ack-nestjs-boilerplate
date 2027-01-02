import { HelloResponseSchema } from '@modules/hello/dtos/response/hello.response.dto';
import { EnumAppEnvironment } from '@app/enums/app.enum';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';

describe('HelloResponseSchema', () => {
    const payload = {
        date: {
            iso: '2022-08-10T07:22:17.231Z',
        },
        app: {
            name: 'ACK NestJs Boilerplate',
            env: EnumAppEnvironment.development,
            timezone: 'Asia/Jakarta',
        },
        message: {
            availableLanguage: Object.values(EnumMessageLanguage),
            defaultLanguage: EnumMessageLanguage.en,
        },
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = HelloResponseSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = HelloResponseSchema.parse({
            ...payload,
            extra: 'unexpected',
        });

        expect(result).toEqual(payload);
    });

    it('rejects an invalid application environment', () => {
        const result = HelloResponseSchema.safeParse({
            ...payload,
            app: { ...payload.app, env: 'invalid' },
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['app', 'env'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('rejects a missing required field', () => {
        const { date: _date, ...withoutDate } = payload;

        const result = HelloResponseSchema.safeParse(withoutDate);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['date'], code: 'invalid_type' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(HelloResponseSchema.shape.date.meta()).toEqual({
            description: 'Current application date in several representations',
            example: { iso: '2022-08-10T14:22:17.231+07:00' },
        });
        expect(HelloResponseSchema.shape.date.shape.iso.meta()).toEqual({
            description: 'Current application date as an ISO-8601 string',
            example: '2022-08-10T14:22:17.231+07:00',
        });
        expect(HelloResponseSchema.shape.app.meta()).toEqual({
            description: 'Application identity and environment',
            example: {
                name: 'ACK NestJs Boilerplate',
                env: EnumAppEnvironment.development,
                timezone: 'Asia/Jakarta',
            },
        });
        expect(HelloResponseSchema.shape.app.shape.name.meta()).toEqual({
            description: 'Application name',
            example: 'ACK NestJs Boilerplate',
        });
        expect(HelloResponseSchema.shape.app.shape.env.meta()).toEqual({
            description: 'Runtime environment of the application',
            example: EnumAppEnvironment.development,
        });
        expect(HelloResponseSchema.shape.app.shape.timezone.meta()).toEqual({
            description: 'Timezone the application clock uses',
            example: 'Asia/Jakarta',
        });
        expect(HelloResponseSchema.shape.message.meta()).toEqual({
            description: 'Message language configuration',
            example: {
                availableLanguage: Object.values(EnumMessageLanguage),
                defaultLanguage: EnumMessageLanguage.en,
            },
        });
        expect(
            HelloResponseSchema.shape.message.shape.availableLanguage.meta()
        ).toEqual({
            description: 'Languages the application can serve messages in',
            example: Object.values(EnumMessageLanguage),
        });
        expect(
            HelloResponseSchema.shape.message.shape.defaultLanguage.meta()
        ).toEqual({
            description: 'Default language for application messages',
            example: EnumMessageLanguage.en,
        });
    });
});
