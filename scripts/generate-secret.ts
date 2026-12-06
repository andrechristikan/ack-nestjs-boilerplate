import crypto from 'node:crypto';
import fs from 'fs';
import path from 'path';

const EncryptionSecretLengthInBytes = 48;
const StorageSigningKeyLengthInBytes = 32;
const MongoKeyfileLengthInBytes = 756;

const Usage = `
Usage: node scripts/generate-secret.ts <all|jwt|encryption|storage|mongo> [--direct-insert]

Commands:
  all           Run jwt, encryption, storage, then mongo, with the same --direct-insert choice for each.
  jwt           Generate the JWT keys (ES256 for access tokens, ES512 for refresh tokens) and JWKS:
                1. Save the key pairs to ./keys as PEM files (always)
                2. Create separate access/refresh JWKS files in ./keys (always)
                3. Update .env with the keys and KIDs (only with --direct-insert)
                Never touches ./keys/encryption-secret.env or the encryption variables.
  encryption    Generate APP_ENCRYPTION_SECRET and MFA_TOTP_ENCRYPTION_SECRET
                (48 random bytes each, base64url):
                1. Write both to ./keys/encryption-secret.env (always)
                2. Update .env with both secrets (only with --direct-insert)
                Never touches the JWT key files, the JWKS files or the JWT variables.
  storage       Generate STORAGE_LOCAL_SIGNING_KEYS in ./keys/storage-secret.env;
                --direct-insert also writes it into .env.
  mongo         Generate the MongoDB replica-set keyfile (756 random bytes, base64):
                1. Write it to ./keys/mongo-keyfile, mode 0400 (always); an existing file is replaced
                2. --direct-insert does nothing: the keyfile never goes into .env
                Mounted by docker-compose.yml and ci/docker-compose.yml at /etc/mongo/keyfile.

  Key material and secret values are never printed; only file paths and KIDs are shown.

Options:
  --direct-insert   [OPTIONAL] Upsert the command's variables into .env
                    (created from .env.example when absent).
                    By default, .env is NOT updated.
                    Every run with this flag rotates what the command generates.

Examples:
  pnpm generate:secret
  pnpm generate:secret --direct-insert
  pnpm generate:secret:jwt
  pnpm generate:secret:jwt --direct-insert
  pnpm generate:secret:encryption
  pnpm generate:secret:encryption --direct-insert
  pnpm generate:secret:mongo
  node scripts/generate-secret.ts all --direct-insert
  node scripts/generate-secret.ts jwt --direct-insert
  node scripts/generate-secret.ts encryption --direct-insert
  node scripts/generate-secret.ts mongo
`;

class SecretGenerator {
    private readonly keyDir: string;
    private readonly accessJwksOutputPath: string;
    private readonly refreshJwksOutputPath: string;
    private readonly accessTokenPrivateKeyPath: string;
    private readonly accessTokenPublicKeyPath: string;
    private readonly refreshTokenPrivateKeyPath: string;
    private readonly refreshTokenPublicKeyPath: string;
    private readonly encryptionSecretPath: string;
    private readonly storageSecretPath: string;
    private readonly mongoKeyfilePath: string;

    constructor(keyDir: string) {
        this.keyDir = keyDir;
        this.accessTokenPrivateKeyPath = path.join(
            this.keyDir,
            'access-token.pem'
        );
        this.accessTokenPublicKeyPath = path.join(
            this.keyDir,
            'access-token.pub'
        );
        this.refreshTokenPrivateKeyPath = path.join(
            this.keyDir,
            'refresh-token.pem'
        );
        this.refreshTokenPublicKeyPath = path.join(
            this.keyDir,
            'refresh-token.pub'
        );
        this.accessJwksOutputPath = path.join(this.keyDir, 'access-jwks.json');
        this.refreshJwksOutputPath = path.join(
            this.keyDir,
            'refresh-jwks.json'
        );
        this.encryptionSecretPath = path.join(
            this.keyDir,
            'encryption-secret.env'
        );
        this.storageSecretPath = path.join(this.keyDir, 'storage-secret.env');
        this.mongoKeyfilePath = path.join(this.keyDir, 'mongo-keyfile');
    }

    ensureDir(dir: string): void {
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    }

    pemToBase64(pem: string): string {
        return pem
            .replace(/-----BEGIN PRIVATE KEY-----/g, '')
            .replace(/-----END PRIVATE KEY-----/g, '')
            .replace(/\s/g, '');
    }

    /**
     * Generates an EC key pair (PEM/SPKI + PKCS8) for the given curve
     * (`prime256v1` for ES256, `secp521r1` for ES512), writes both files, and
     * locks the private key to owner read/write only.
     */
    generateKeyPair(
        namedCurve: 'prime256v1' | 'secp521r1',
        privateKeyPath: string,
        publicKeyPath: string
    ): { privateKey: string; publicKey: string } {
        const keyPair = crypto.generateKeyPairSync('ec', {
            namedCurve,
            publicKeyEncoding: {
                type: 'spki',
                format: 'pem',
            },
            privateKeyEncoding: {
                type: 'pkcs8',
                format: 'pem',
            },
        });

        fs.writeFileSync(privateKeyPath, keyPair.privateKey);
        fs.writeFileSync(publicKeyPath, keyPair.publicKey);

        try {
            fs.chmodSync(privateKeyPath, 0o600);
        } catch {
            console.warn(`Could not set permissions for ${privateKeyPath}`);
        }

        return {
            privateKey: keyPair.privateKey,
            publicKey: keyPair.publicKey,
        };
    }

    extractECParamsFromString(publicKeyString: string): {
        x: string;
        y: string;
        crv: string;
    } {
        try {
            const publicKey = crypto.createPublicKey({
                key: publicKeyString,
                format: 'pem',
            });

            const keyDetails = publicKey.export({ format: 'jwk' });

            return {
                x: keyDetails.x!,
                y: keyDetails.y!,
                crv: keyDetails.crv!,
            };
        } catch (error) {
            console.error(
                `Error extracting EC parameters from public key: ${error instanceof Error ? error.message : String(error)}`
            );
            throw error;
        }
    }

    createJwk(
        params: {
            x: string;
            y: string;
            crv: string;
        },
        kid: string,
        alg: 'ES256' | 'ES512'
    ): {
        kty: string;
        crv: string;
        x: string;
        y: string;
        use: string;
        alg: string;
        kid: string;
    } {
        return {
            kty: 'EC',
            crv: params.crv,
            x: params.x,
            y: params.y,
            use: 'sig',
            alg: alg,
            kid,
        };
    }

    /**
     * Writes one JWKS file per token type so access and refresh keys stay
     * isolated, returning the random key identifiers assigned to each.
     */
    createSeparateJwksFromStrings(
        accessPublicKey: string,
        refreshPublicKey: string
    ): { accessKid: string; refreshKid: string } {
        const accessParams = this.extractECParamsFromString(accessPublicKey);
        const refreshParams = this.extractECParamsFromString(refreshPublicKey);

        const accessKid = crypto.randomBytes(16).toString('hex');
        const refreshKid = crypto.randomBytes(16).toString('hex');

        const accessJwk = this.createJwk(accessParams, accessKid, 'ES256');
        const refreshJwk = this.createJwk(refreshParams, refreshKid, 'ES512');

        const accessJwks = {
            keys: [accessJwk],
        };

        const refreshJwks = {
            keys: [refreshJwk],
        };

        const outputDir = path.dirname(this.accessJwksOutputPath);
        this.ensureDir(outputDir);

        fs.writeFileSync(
            this.accessJwksOutputPath,
            JSON.stringify(accessJwks, null, 2)
        );
        fs.writeFileSync(
            this.refreshJwksOutputPath,
            JSON.stringify(refreshJwks, null, 2)
        );

        console.log(`✅ Access JWKS created at ${this.accessJwksOutputPath}`);
        console.log(`✅ Refresh JWKS created at ${this.refreshJwksOutputPath}`);

        return { accessKid, refreshKid };
    }

    generateEncryptionSecret(): string {
        return crypto
            .randomBytes(EncryptionSecretLengthInBytes)
            .toString('base64url');
    }

    /**
     * Writes both encryption root secrets as `KEY=value` lines into the keys
     * directory and locks the file to owner read/write only. The values are
     * never printed.
     */
    writeEncryptionSecrets(secrets: {
        appEncryptionSecret: string;
        mfaTotpEncryptionSecret: string;
    }): void {
        fs.writeFileSync(
            this.encryptionSecretPath,
            [
                `APP_ENCRYPTION_SECRET=${secrets.appEncryptionSecret}`,
                `MFA_TOTP_ENCRYPTION_SECRET=${secrets.mfaTotpEncryptionSecret}`,
                '',
            ].join('\n'),
            { mode: 0o600 }
        );

        try {
            fs.chmodSync(this.encryptionSecretPath, 0o600);
        } catch {
            console.warn(
                `Could not set permissions for ${this.encryptionSecretPath}`
            );
        }
    }

    /**
     * Generates both JWT key pairs and their JWKS files, prints the output
     * paths, and when `updateEnv` is true upserts only the JWT keys and KIDs
     * into `.env` (`--direct-insert`).
     */
    generateJwtKeys(updateEnv: boolean): void {
        try {
            this.ensureDir(this.keyDir);

            console.log('Generating Access Token ES256 keys...');
            const accessKeys = this.generateKeyPair(
                'prime256v1',
                this.accessTokenPrivateKeyPath,
                this.accessTokenPublicKeyPath
            );

            console.log('Generating Refresh Token ES512 keys...');
            const refreshKeys = this.generateKeyPair(
                'secp521r1',
                this.refreshTokenPrivateKeyPath,
                this.refreshTokenPublicKeyPath
            );

            console.log('Generating separate JWKS files...');
            const { accessKid, refreshKid } =
                this.createSeparateJwksFromStrings(
                    accessKeys.publicKey,
                    refreshKeys.publicKey
                );

            if (updateEnv) {
                this.upsertEnv([
                    { key: 'AUTH_JWT_ACCESS_TOKEN_KID', value: accessKid },
                    { key: 'AUTH_JWT_REFRESH_TOKEN_KID', value: refreshKid },
                    {
                        key: 'AUTH_JWT_ACCESS_TOKEN_PRIVATE_KEY',
                        value: this.pemToBase64(accessKeys.privateKey),
                    },
                    {
                        key: 'AUTH_JWT_REFRESH_TOKEN_PRIVATE_KEY',
                        value: this.pemToBase64(refreshKeys.privateKey),
                    },
                ]);
            }

            console.log('✅ JWT keys and JWKS generated successfully!');
            console.log('🔑 Algorithm Configuration:');
            console.log('   • Access Token:  ES256 (ECDSA with P-256 curve)');
            console.log('   • Refresh Token: ES512 (ECDSA with P-521 curve)');
            console.log('');
            console.log(
                '📁 Files written (open these — key material is NOT printed, for security):'
            );
            console.log(
                `   • Access private:  ${this.accessTokenPrivateKeyPath}`
            );
            console.log(
                `   • Access public:   ${this.accessTokenPublicKeyPath}`
            );
            console.log(
                `   • Refresh private: ${this.refreshTokenPrivateKeyPath}`
            );
            console.log(
                `   • Refresh public:  ${this.refreshTokenPublicKeyPath}`
            );
            console.log(
                `   • Access JWKS:     ${this.accessJwksOutputPath} (kid: ${accessKid})`
            );
            console.log(
                `   • Refresh JWKS:    ${this.refreshJwksOutputPath} (kid: ${refreshKid})`
            );
            console.log('');
            if (updateEnv) {
                console.log(
                    '✅ .env updated with JWT keys and KIDs (--direct-insert). Ready for application use.'
                );
                console.warn(
                    '⚠️  --direct-insert rotated the JWT keys: issued tokens stop verifying.'
                );
            } else {
                console.log(
                    '⏭️  .env not updated (default). Run with --direct-insert to write the JWT keys and KIDs into .env automatically.'
                );
            }
        } catch (err) {
            console.error(
                `Failed to generate JWT keys: ${err instanceof Error ? err.message : String(err)}`
            );
            process.exit(1);
        }
    }

    /**
     * Generates both encryption root secrets into the secrets file, prints its
     * path, and when `updateEnv` is true upserts only those two variables into
     * `.env` (`--direct-insert`).
     */
    generateEncryptionSecrets(updateEnv: boolean): void {
        try {
            this.ensureDir(this.keyDir);

            console.log('Generating encryption secrets...');
            const secrets = {
                appEncryptionSecret: this.generateEncryptionSecret(),
                mfaTotpEncryptionSecret: this.generateEncryptionSecret(),
            };
            this.writeEncryptionSecrets(secrets);

            if (updateEnv) {
                this.upsertEnv([
                    {
                        key: 'APP_ENCRYPTION_SECRET',
                        value: secrets.appEncryptionSecret,
                    },
                    {
                        key: 'MFA_TOTP_ENCRYPTION_SECRET',
                        value: secrets.mfaTotpEncryptionSecret,
                    },
                ]);
            }

            console.log('✅ Encryption secrets generated successfully!');
            console.log('');
            console.log(
                '📁 File written (open it — secret values are NOT printed, for security):'
            );
            console.log(
                `   • Encryption secrets: ${this.encryptionSecretPath} (APP_ENCRYPTION_SECRET, MFA_TOTP_ENCRYPTION_SECRET)`
            );
            console.log('');
            if (updateEnv) {
                console.log(
                    '✅ .env updated with both encryption secrets (--direct-insert). Ready for application use.'
                );
                console.warn(
                    '⚠️  --direct-insert rotated both encryption secrets: existing ciphertext can no longer be decrypted.'
                );
            } else {
                console.log(
                    `⏭️  .env not updated (default). Copy the two lines from ${this.encryptionSecretPath} into .env, or run with --direct-insert to write them into .env automatically.`
                );
            }
        } catch (err) {
            console.error(
                `Failed to generate encryption secrets: ${err instanceof Error ? err.message : String(err)}`
            );
            process.exit(1);
        }
    }

    /**
     * Generates the MongoDB replica-set keyfile into the keys directory: 756
     * random bytes as base64, mode 0400 as `mongod` requires. An existing
     * keyfile is read-only, so it is removed first. The content is never
     * printed.
     */
    generateMongoKeyfile(): void {
        try {
            this.ensureDir(this.keyDir);

            console.log('Generating MongoDB keyfile...');
            fs.rmSync(this.mongoKeyfilePath, { force: true });
            fs.writeFileSync(
                this.mongoKeyfilePath,
                crypto
                    .randomBytes(MongoKeyfileLengthInBytes)
                    .toString('base64'),
                { mode: 0o400 }
            );

            try {
                fs.chmodSync(this.mongoKeyfilePath, 0o400);
            } catch {
                console.warn(
                    `Could not set permissions for ${this.mongoKeyfilePath}`
                );
            }

            console.log('✅ MongoDB keyfile generated successfully!');
            console.log('');
            console.log(
                '📁 File written (key material is NOT printed, for security):'
            );
            console.log(`   • Mongo keyfile: ${this.mongoKeyfilePath}`);
            console.log('');
            console.log(
                '⏭️  .env not updated: the keyfile is mounted by docker compose, not read from .env.'
            );
        } catch (err) {
            console.error(
                `Failed to generate MongoDB keyfile: ${err instanceof Error ? err.message : String(err)}`
            );
            process.exit(1);
        }
    }

    /**
     * Generates the local storage signing key into its secrets file, prints the
     * path, and when `updateEnv` is true upserts `STORAGE_LOCAL_SIGNING_KEYS`
     * into `.env` (`--direct-insert`). The value is never printed.
     */
    generateStorageSigningKey(updateEnv: boolean): void {
        try {
            this.ensureDir(this.keyDir);

            console.log('Generating storage signing key...');
            const signingKey = crypto
                .randomBytes(StorageSigningKeyLengthInBytes)
                .toString('base64url');

            fs.writeFileSync(
                this.storageSecretPath,
                [`STORAGE_LOCAL_SIGNING_KEYS=${signingKey}`, ''].join('\n'),
                { mode: 0o600 }
            );

            try {
                fs.chmodSync(this.storageSecretPath, 0o600);
            } catch {
                console.warn(
                    `Could not set permissions for ${this.storageSecretPath}`
                );
            }

            if (updateEnv) {
                this.upsertEnv([
                    { key: 'STORAGE_LOCAL_SIGNING_KEYS', value: signingKey },
                ]);
            }

            console.log('✅ Storage signing key generated successfully!');
            console.log('');
            console.log(
                '📁 File written (open it — the key is NOT printed, for security):'
            );
            console.log(
                `   • Storage signing key: ${this.storageSecretPath} (STORAGE_LOCAL_SIGNING_KEYS)`
            );
            console.log('');
            if (updateEnv) {
                console.log(
                    '✅ .env updated with the storage signing key (--direct-insert). Ready for application use.'
                );
                console.warn(
                    '⚠️  --direct-insert replaced the signing key list: signed local URLs already issued stop verifying.'
                );
            } else {
                console.log(
                    `⏭️  .env not updated (default). Copy the line from ${this.storageSecretPath} into .env, or run with --direct-insert to write it into .env automatically.`
                );
            }
        } catch (err) {
            console.error(
                `Failed to generate the storage signing key: ${err instanceof Error ? err.message : String(err)}`
            );
            process.exit(1);
        }
    }

    /**
     * Upserts the given variables into `.env`, creating it from `.env.example`
     * when absent with every `<placeholder>` value written empty, and keeps it at mode 600: it holds the private keys and
     * encryption roots, so only its owner reads it. Variables not named are left as they are.
     */
    upsertEnv(updates: { key: string; value: string }[]): void {
        const envPath = path.join(process.cwd(), '.env');
        const envExamplePath = path.join(process.cwd(), '.env.example');

        if (!fs.existsSync(envPath)) {
            if (fs.existsSync(envExamplePath)) {
                fs.writeFileSync(
                    envPath,
                    fs
                        .readFileSync(envExamplePath, 'utf8')
                        .replace(/^([A-Z0-9_]+)=<[^>\n]*>$/gm, '$1='),
                    { mode: 0o600 }
                );
                console.log('📄 .env file created from .env.example');
            } else {
                console.error('.env.example not found. Cannot create .env');
                process.exit(1);
            }
        }

        const envLines = fs.readFileSync(envPath, 'utf8').split('\n');
        for (const { key, value } of updates) {
            const line = `${key}=${value}`;
            const index = envLines.findIndex(existing =>
                existing.startsWith(`${key}=`)
            );
            if (index === -1) {
                envLines.push(line);
            } else {
                envLines[index] = line;
            }
        }

        fs.writeFileSync(envPath, envLines.join('\n'));

        try {
            fs.chmodSync(envPath, 0o600);
        } catch {
            console.warn(`Could not set permissions for ${envPath}`);
        }

        console.log(
            `📝 .env file updated: ${updates.map(({ key }) => key).join(', ')}`
        );
    }
}

function main(): void {
    const argv = process.argv.slice(2);

    const useDirectInsert = argv.includes('--direct-insert');
    const command = argv.find(arg => !arg.startsWith('--'));

    const generator = new SecretGenerator(path.join(process.cwd(), 'keys'));

    if (command === 'all') {
        generator.generateJwtKeys(useDirectInsert);
        generator.generateEncryptionSecrets(useDirectInsert);
        generator.generateStorageSigningKey(useDirectInsert);
        generator.generateMongoKeyfile();
    } else if (command === 'jwt') {
        generator.generateJwtKeys(useDirectInsert);
    } else if (command === 'encryption') {
        generator.generateEncryptionSecrets(useDirectInsert);
    } else if (command === 'storage') {
        generator.generateStorageSigningKey(useDirectInsert);
    } else if (command === 'mongo') {
        generator.generateMongoKeyfile();
    } else {
        console.error(Usage);
        process.exit(1);
    }
}

main();
