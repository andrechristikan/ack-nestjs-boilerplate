import { HelperDateService } from '@common/helper/services/helper.date.service';
import { HelperHashService } from '@common/helper/services/helper.hash.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import type { EnumUserSocialProvider } from '@generated/prisma-client/client';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthSocialNonceInvalidException } from '@modules/auth/exceptions/auth.social-nonce-invalid.exception';
import type {
    IAuthSocialAdapters,
    IAuthSocialNonce,
} from '@modules/auth/interfaces/auth.interface';
import { AuthSocialNonceRepository } from '@modules/auth/repositories/auth.social-nonce.repository';
import { AuthSocialGithubService } from '@modules/auth/services/auth.social.github.service';
import { AuthSocialGoogleService } from '@modules/auth/services/auth.social.google.service';

@Injectable()
export class AuthSocialService {
    private readonly adapters: IAuthSocialAdapters;

    private readonly nonceLength: number;
    private readonly expiresInMs: number;

    constructor(
        private readonly configService: ConfigService,
        private readonly authSocialNonceRepository: AuthSocialNonceRepository,
        private readonly helperStringService: HelperStringService,
        private readonly helperHashService: HelperHashService,
        private readonly helperDateService: HelperDateService,
        private readonly authSocialGithubService: AuthSocialGithubService,
        private readonly authSocialGoogleService: AuthSocialGoogleService
    ) {
        this.nonceLength = this.configService.get<number>(
            'auth.social.nonce.length'
        )!;
        this.expiresInMs = this.configService.get<number>(
            'auth.social.nonce.expiresInMs'
        )!;
        this.adapters = {
            socialGithub: this.authSocialGithubService,
            socialGoogle: this.authSocialGoogleService,
        };
    }

    /** Stores the SHA-256 hash of a freshly drawn nonce, deletes the expired rows in the same call, and returns the plain nonce once. */
    async createNonce(): Promise<IAuthSocialNonce> {
        const nonce = this.helperStringService.random(this.nonceLength);
        const nonceHash = this.helperHashService.sha256Hash(nonce);
        const now = this.helperDateService.now();
        const duration = this.helperDateService.createDuration({
            milliseconds: this.expiresInMs,
        });
        const expiredAt = this.helperDateService.forward(now, duration);

        await Promise.all([
            this.authSocialNonceRepository.create(nonceHash, expiredAt),
            this.authSocialNonceRepository.deleteExpired(now),
        ]);

        return { nonce, expiredAt };
    }

    /** Spends the sign-in nonce: the one `deleteMany` statement lets only one of two concurrent calls win. */
    async consumeNonce(nonce: string | null): Promise<void> {
        if (nonce === null || nonce === '') {
            throw new AuthSocialNonceInvalidException();
        }

        const nonceHash = this.helperHashService.sha256Hash(nonce);
        const now = this.helperDateService.now();
        const consumed = await this.authSocialNonceRepository.consume(
            nonceHash,
            now
        );

        if (!consumed) {
            throw new AuthSocialNonceInvalidException();
        }
    }

    async revoke(
        provider: EnumUserSocialProvider,
        tokenClientId: string,
        token: string
    ): Promise<void> {
        await this.adapters[provider].revoke(tokenClientId, token);
    }
}
