import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AwsSesService } from '@common/aws/services/aws.ses.service';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';

export async function createAwsSesService(
    configValues: Record<string, unknown>,
    overrides: Record<string, unknown>
): Promise<AwsSesService> {
    const configService = buildConfigService({
        ...configValues,
        ...overrides,
    });

    const module = await Test.createTestingModule({
        providers: [
            AwsSesService,
            { provide: ConfigService, useValue: configService },
        ],
    }).compile();

    return module.get(AwsSesService);
}

export async function createInitializedAwsSesService(
    configValues: Record<string, unknown>,
    overrides: Record<string, unknown>
): Promise<AwsSesService> {
    const service = await createAwsSesService(configValues, overrides);
    service.onModuleInit();

    return service;
}
