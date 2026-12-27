# The encryption roots have no rotation path

A sealed payload names no key, so replacing an encryption root invalidates what it sealed.

## Considered Options

- A previous-key fallback on decrypt: keeping an earlier root alive is each deployment's choice, and the boilerplate ships no mechanism for it.
