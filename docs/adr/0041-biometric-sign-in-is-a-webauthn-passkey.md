# Biometric sign-in is a WebAuthn passkey through `@simplewebauthn/server`, and a passkey alone signs a user in

A biometric or security-key sign-in is a WebAuthn passkey verified through `@simplewebauthn/server`, and a passkey alone signs a user in, since every assertion requires user verification.

## Considered Options

- A hand-made device key pair on `DeviceOwnership`: a private protocol every client would implement, without WebAuthn's origin binding.
- Biometric and passkey as separate factors: Face ID, a fingerprint, and a security key reach the server as the same WebAuthn assertion.
- WebAuthn on `node:crypto`: CBOR, COSE, and attestation parsing are security code the library already tests.
- TOTP or a backup code after a passkey: every assertion requires user verification, so the passkey is two factors already.

<!-- cspell:words CBOR COSE -->
