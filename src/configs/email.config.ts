import { registerAs } from '@nestjs/config';

export interface IConfigEmail {
    noReplyAddress: string;
    supportAddress: string;
    batchSize: number;
}

export default registerAs('email', (): IConfigEmail => {
    return {
        noReplyAddress: process.env.EMAIL_NO_REPLY_ADDRESS!,
        supportAddress: process.env.EMAIL_SUPPORT_ADDRESS!,
        batchSize: 50,
    };
});
