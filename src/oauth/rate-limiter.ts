import type { IncomingMessage } from "node:http";

const MS_PER_SECOND = 1000;

export class RateLimiter {
  private counts = new Map<string, number>();
  private windowEndsAt = 0;

  constructor(private readonly limit: number, private readonly windowMs: number) {}

  secondsToWait(caller: string): number {
    const now = Date.now();
    if (now >= this.windowEndsAt) {
      this.counts = new Map();
      this.windowEndsAt = now + this.windowMs;
    }
    const count = (this.counts.get(caller) ?? 0) + 1;
    this.counts.set(caller, count);
    return count > this.limit ? Math.ceil((this.windowEndsAt - now) / MS_PER_SECOND) : 0;
  }
}

export function callerAddress(req: IncomingMessage): string {
  const behindFly = req.headers["fly-client-ip"];
  return (Array.isArray(behindFly) ? behindFly[0] : behindFly) ?? req.socket.remoteAddress ?? "unknown";
}
