import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import geoIp from 'geoip-lite';
import Bowser from 'bowser';
import type {
    GeoLocation,
    UserAgent,
    UserAgentBrowser,
    UserAgentDevice,
    UserAgentEngine,
    UserAgentOs,
} from '@generated/prisma-client/client';
import type { IRequestLog } from '@common/request/interfaces/request.interface';
import { EnumRequestHeader } from '@common/request/enums/request.enum';

@Injectable()
export class RequestUtil {
    private groupOrNull<T>(group: T, values: (string | null)[]): T | null {
        return values.some(value => value !== null) ? group : null;
    }

    private textOrNull(value: string): string | null {
        return value === '' ? null : value;
    }

    private nameOrNull(group: Bowser.Parser.Details): string | null {
        return this.textOrNull(group.name ?? '');
    }

    getClientIp(req: Request): string {
        return req.ip ?? req.socket.remoteAddress ?? '';
    }

    parseUserAgent(raw: string | null): UserAgent {
        if (raw === null || raw === '') {
            return {
                ua: null,
                browser: null,
                device: null,
                engine: null,
                os: null,
            };
        }

        const result = Bowser.parse(raw);
        const version =
            result.os.name === Bowser.OS_MAP.Windows
                ? result.os.versionName
                : result.os.version;

        const browserName = this.nameOrNull(result.browser);
        const browserVersion = this.textOrNull(result.browser.version ?? '');
        const deviceType = this.textOrNull(result.platform.type ?? '');
        const deviceVendor = this.textOrNull(result.platform.vendor ?? '');
        const deviceModel = this.textOrNull(result.platform.model ?? '');
        const engineName = this.nameOrNull(result.engine);
        const osName = this.nameOrNull(result.os);
        const osVersion = this.textOrNull(version ?? '');

        const browser: UserAgentBrowser = {
            name: browserName,
            version: browserVersion,
        };
        const device: UserAgentDevice = {
            type: deviceType,
            vendor: deviceVendor,
            model: deviceModel,
        };
        const engine: UserAgentEngine = {
            name: engineName,
        };
        const os: UserAgentOs = {
            name: osName,
            version: osVersion,
        };

        const browserGroup = this.groupOrNull(browser, [
            browser.name,
            browser.version,
        ]);
        const deviceGroup = this.groupOrNull(device, [
            device.type,
            device.vendor,
            device.model,
        ]);
        const engineGroup = this.groupOrNull(engine, [engine.name]);
        const osGroup = this.groupOrNull(os, [os.name, os.version]);

        return {
            ua: raw,
            browser: browserGroup,
            device: deviceGroup,
            engine: engineGroup,
            os: osGroup,
        };
    }

    buildRequestLog(req: Request): IRequestLog {
        const userAgent = this.parseUserAgent(
            req.headers[EnumRequestHeader.userAgent] ?? null
        );
        const clientIp = this.getClientIp(req);
        const ipAddress = clientIp === '' ? null : clientIp;

        let geoLocation: GeoLocation | null = null;
        if (ipAddress) {
            const geo = geoIp.lookup(ipAddress);
            if (geo) {
                geoLocation = {
                    latitude: geo.ll[0],
                    longitude: geo.ll[1],
                    country: geo.country,
                    region: geo.region,
                    city: geo.city,
                };
            }
        }

        return { userAgent, ipAddress, geoLocation };
    }
}
