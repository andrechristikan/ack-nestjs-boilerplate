import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { passportJwtSecret } from 'jwks-rsa';
import type { Algorithm } from 'jsonwebtoken';
import type { IAuthJwtRefreshTokenPayload } from '@modules/auth/interfaces/auth.interface';
import { AuthJwtRefreshGuardKey } from '@modules/auth/constants/auth.constant';
import { EnumAuthScheme } from '@modules/auth/enums/auth.enum';
import { AuthService } from '@modules/auth/services/auth.service';

@Injectable()
export class AuthJwtRefreshStrategy extends PassportStrategy(
    Strategy,
    AuthJwtRefreshGuardKey
) {
    constructor(
        protected readonly configService: ConfigService,
        private readonly authService: AuthService
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderWithScheme(
                EnumAuthScheme.bearer
            ),
            ignoreExpiration: false,
            passReqToCallback: false,
            audience: configService.get<string>('auth.jwt.audience')!,
            issuer: configService.get<string>('auth.jwt.issuer')!,
            jsonWebTokenOptions: {
                ignoreNotBefore: false,
            },
            secretOrKeyProvider: passportJwtSecret({
                cache: true,
                rateLimit: true,
                jwksRequestsPerMinute: configService.get<number>(
                    'auth.jwks.requestsPerMinute'
                )!,
                cacheMaxAge: configService.get<number>(
                    'auth.jwks.cacheMaxAgeInMs'
                )!,
                timeout: configService.get<number>('auth.jwks.timeoutInMs')!,
                jwksUri: configService.get<string>(
                    'auth.jwt.refreshToken.jwksUri'
                )!,
            }),
            algorithms: [
                configService.get<Algorithm>(
                    'auth.jwt.refreshToken.algorithm'
                )!,
            ],
        });
    }

    async validate(
        data: IAuthJwtRefreshTokenPayload
    ): Promise<IAuthJwtRefreshTokenPayload> {
        return this.authService.validateJwtRefreshStrategy(data);
    }
}
