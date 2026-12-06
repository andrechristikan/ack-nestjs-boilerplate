---
paths:
    - 'src/modules/*/services/**'
    - 'src/modules/*/use-cases/**'
    - 'test/unit/modules/*/services/**'
    - 'test/unit/modules/*/use-cases/**'
    - 'src/modules/notification/**'
---

# Producing a notification

A notification is an outbox effect (`effects.md`), its email included: a wrong SES key fails its job, never the request. Recipient, fan-out, and send: `notification.md`.

- A use case or a service adds `NotificationQueue.notifyEffect(kind, context)`, the `notify` job on the main queue, inside the transaction of the write that causes it, or in one holding the add alone when it has no write (`effects.md`, Writing). `context` is `INotificationContextMap[K]`: the subject's ids and the values the templates need, never a recipient, an address, or a token. A date in `context` is ISO; the producer never formats one for display (`code-style.md`, Dates).
- An async process tells its admin the outcome through the one `processResult` kind, its text set in `message.defaultLanguage` from `<module>.processResult.<process>.<status>.title` / `.description`.
- An invitee with no account gets `NotificationEmailQueue.notifyUnregisteredInviteEffect(email, payload)`: an effect on the email queue, skipping the main one, the address and the link encrypted against the invite reference, no `Notification` row.
- The key is a `notification.idempotencyKey.<name>Pattern` (`injectable.md`, Config) for a kind that sends once per subject: per reference, per user, per join request, per term policy. A kind that may repeat for one subject (`changePassword`, `changeMfa`, `loginLocked`, `newDeviceLogin`, `reauthenticationOtp`, and the three reset kinds: `temporaryPasswordByAdmin`, `resetPassword`, `resetMfaByAdmin`) passes `null`, and the row id is its key.
- An operator re-run (the term-policy resend) puts a fresh `DatabaseUtil.createId()` nonce in its key and in every batch key it adds.
- A producer passes `snapshot` on `temporaryPasswordByAdmin`, `resetPassword`, and `resetMfaByAdmin` only. Before it opens its transaction, so before the revoke, a use case reads the tokens of the user's devices with a live session through `DeviceService.getNotificationTokens`, a kind whose channels hold `sms` (`resetMfaByAdmin`) also the primary number (`UserMobileNumberService.getPrimaryDialableByUser`), and seals them with `NotificationUtil.sealSnapshot(user, tokens, mobileNumber)`, `mobileNumber` `null` for the other kinds: the encrypted email, tokens, and number, read back only by the job that sends. The sealed context `notifyEffect` writes carries `snapshot` and `verificationId` on every kind, `null` where the producer passed none; a sealed `snapshot` that is not `null` skips the resolve, the number included. The three kinds are `isMandatory: true`.
