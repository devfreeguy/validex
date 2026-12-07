import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

const WINDOW_MS = 60 * 60 * 1000;
const DEFAULT_LIMIT = 10;
const MAX_KEYS = 10_000;
const LIMIT_KEY = 'ipRateLimit';

/** Requests per IP per hour for one route. */
export const HourlyLimit = (limit: number) => SetMetadata(LIMIT_KEY, limit);

/**
 * Per IP, per route, fixed one hour window, held in memory: the API runs as a
 * single container, so a restart only resets the counts.
 */
@Injectable()
export class IpRateLimitGuard implements CanActivate {
  private readonly windows = new Map<
    string,
    { count: number; resetsAt: number }
  >();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    const limit =
      this.reflector.get<number>(LIMIT_KEY, handler) ?? DEFAULT_LIMIT;
    const { ip } = context.switchToHttp().getRequest<{ ip: string }>();
    const key = `${handler.name}:${ip}`;
    const now = Date.now();

    let window = this.windows.get(key);
    if (!window || window.resetsAt <= now) {
      this.prune(now);
      window = { count: 0, resetsAt: now + WINDOW_MS };
      this.windows.set(key, window);
    }
    if (window.count >= limit) {
      const minutes = Math.ceil((window.resetsAt - now) / 60_000);
      throw new HttpException(
        `Too many requests. Try again in ${minutes} minutes.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    window.count++;
    return true;
  }

  private prune(now: number): void {
    if (this.windows.size < MAX_KEYS) return;
    for (const [key, window] of this.windows) {
      if (window.resetsAt <= now) this.windows.delete(key);
    }
    // Still full: drop the oldest entry rather than grow without bound.
    if (this.windows.size >= MAX_KEYS) {
      this.windows.delete(this.windows.keys().next().value as string);
    }
  }
}
