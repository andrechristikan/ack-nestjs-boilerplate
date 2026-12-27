# A reauthentication proves the password when set, the email code while MFA is off, and one MFA method while MFA is on

Every reauthenticated action follows one proof model: the password when the account holds one, plus the email code while MFA is off or one enrolled MFA method while it is on. Enrolling an MFA factor requires a password, and TOTP setup takes no reauthentication, since the pending secret turns nothing on until enable proves itself.

## Considered Options

- MFA alone when it is on: a stolen code alone would change the account.
- A rule per flow: the flows drift apart.
- The session alone for an account with no password and MFA off: a stolen or unlocked device could change the account.
- The email code alone for an account holding a password: ASVS 6.2.3 asks for the current password on a password change, and the weaker proof would stand in for a stronger one the user holds.
- The password alone while MFA is off: a stolen session plus a leaked password changes the account with no signal to the inbox.
- A passkey assertion standing for the whole proof: a session on an unlocked device holding a synced passkey would change credentials with no password.
- One code and one window for every action: a two-step flow waits, and a code for one action could serve another.
- A time-boxed reauthenticated session: it adds session state and drops the one-use code.
- Burning the email code on a wrong attempt: no other one-time code in the project burns, and the strict route throttle already bounds guessing.
- A proof on both TOTP setup and enable: two proofs for one enrollment, while the pending secret turns nothing on until enable proves itself.
- Enrolling without a password: an MFA account with no password passes reauthentication on one factor alone.
- TOTP enable skipping the MFA proof after a password check: session and password would add a factor without the enrolled ones.
- A password required for TOTP only: a passkey-only account would have no password for the reauthentication.

<!-- cspell:words ASVS -->
