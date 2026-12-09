export interface IAwsSnsSendSms {
    phoneNumber: string;
    message: string;
}

export interface IAwsSnsSendSmsResult {
    messageId: string | null;
}
