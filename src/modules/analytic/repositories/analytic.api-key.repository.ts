import { DatabaseService } from '@common/database/services/database.service';
import type { IAnalyticApiKeyRepository } from '@modules/analytic/interfaces/analytic.api-key-repository.interface';
import type { IAnalyticApiKeyActiveExpired } from '@modules/analytic/interfaces/analytic.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AnalyticApiKeyRepository implements IAnalyticApiKeyRepository {
    constructor(private readonly databaseService: DatabaseService) {}

    async findActiveExpired(now: Date): Promise<IAnalyticApiKeyActiveExpired> {
        const [active, expired, inactive] = await Promise.all([
            this.databaseService.client.apiKey.count({
                where: {
                    deletedAt: null,
                    isActive: true,
                    OR: [{ endAt: null }, { endAt: { gte: now } }],
                },
            }),
            this.databaseService.client.apiKey.count({
                where: { deletedAt: null, isActive: true, endAt: { lt: now } },
            }),
            this.databaseService.client.apiKey.count({
                where: { deletedAt: null, isActive: false },
            }),
        ]);

        return { active, expired, inactive };
    }
}
