export const REPEAT_GRACE_MS = 30_000;

interface GrantState {
  step: number;
  usedAt: number;
  revoked: boolean;
}

export class GrantLedger {
  private readonly grants = new Map<string, GrantState>();

  constructor(private readonly memoryMs: number) {}

  get size(): number {
    return this.grants.size;
  }

  use(grantId: string, step: number): boolean {
    this.forgetOldest();
    const state = this.grants.get(grantId);
    if (state && step <= state.step) return this.acceptRepeat(grantId, step, state);
    this.remember(grantId, { step, usedAt: Date.now(), revoked: false });
    return true;
  }

  revoke(grantId: string): void {
    this.remember(grantId, { step: Number.MAX_SAFE_INTEGER, usedAt: Date.now(), revoked: true });
  }

  isRevoked(grantId: string): boolean {
    return this.grants.get(grantId)?.revoked ?? false;
  }

  private acceptRepeat(grantId: string, step: number, state: GrantState): boolean {
    const isRefresh = step > 0;
    if (isRefresh && step === state.step && Date.now() - state.usedAt <= REPEAT_GRACE_MS) return true;
    this.revoke(grantId);
    return false;
  }

  private remember(grantId: string, state: GrantState): void {
    this.grants.delete(grantId);
    this.grants.set(grantId, state);
  }

  private forgetOldest(): void {
    const limit = Date.now() - this.memoryMs - REPEAT_GRACE_MS;
    for (const [grantId, state] of this.grants) {
      if (state.usedAt > limit) return;
      this.grants.delete(grantId);
    }
  }
}
