import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { MessageService } from '@common/message/services/message.service';
import type {
    IUserDeletePhotoPayload,
    IUserDeletePhotoQueueResponse,
} from '@modules/user/interfaces/user.interface';
import { UserProfileService } from '@modules/user/services/user.profile.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class UserProcessDeletePhotoUseCase implements IAppUseCase<
    [IUserDeletePhotoPayload],
    IUserDeletePhotoQueueResponse
> {
    constructor(
        private readonly userProfileService: UserProfileService,
        private readonly messageService: MessageService
    ) {}

    async execute(
        data: IUserDeletePhotoPayload
    ): Promise<IUserDeletePhotoQueueResponse> {
        const { disk, key } = data;

        await this.userProfileService.deletePhotoObject({ disk, key });

        const message = this.messageService.setMessage(
            'user.queue.deletePhoto'
        );

        return {
            message,
            key,
        };
    }
}
