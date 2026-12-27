import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { MessageService } from '@common/message/services/message.service';
import type {
    IUserDeleteImportPayload,
    IUserDeleteImportQueueResponse,
} from '@modules/user/interfaces/user.interface';
import { UserImportService } from '@modules/user/services/user.import.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class UserProcessDeleteImportUseCase implements IAppUseCase<
    [IUserDeleteImportPayload],
    IUserDeleteImportQueueResponse
> {
    constructor(
        private readonly userImportService: UserImportService,
        private readonly messageService: MessageService
    ) {}

    async execute(
        data: IUserDeleteImportPayload
    ): Promise<IUserDeleteImportQueueResponse> {
        const { disk, key } = data;

        await this.userImportService.deleteImportObject({ disk, key });

        const message = this.messageService.setMessage(
            'user.queue.deleteImport'
        );

        return {
            message,
            key,
        };
    }
}
