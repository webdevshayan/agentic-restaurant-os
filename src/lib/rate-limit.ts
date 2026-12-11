/**
 * Rate limiting for POST /api/agent/run (issue #9). Pure in-process state;
 * the deployment is a single Node process with SQLite (see PR #4's
 * serializable-write note), so process-local windows are the deployment
 * truth. Multi-process deployments need a shared store - out of scope here.
 */

/** Sliding-window counter with an injectable clock for tests. */
export class SlidingWindowLimiter {
  private hits: number[] = [];

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  tryAcquire(): boolean {
    const t = this.now();
    while (this.hits.length > 0 && t - this.hits[0] >= this.windowMs) {
      this.hits.shift();
    }
    if (this.hits.length >= this.max) return false;
    this.hits.push(t);
    return true;
  }

  /** Requests currently counted inside the window (observability/tests). */
  get active(): number {
    return this.hits.length;
  }
}

/**
 * Hourly AgentRun row cap. `count` = rows created in the last hour
 * (measured from the DB), `cap` = configured maximum. Misconfiguration
 * (non-finite or non-positive cap) fails closed with 503.
 */
export function hourlyRowCap(count: number, cap: number): { allowed: boolean; status: number } {
  if (!Number.isFinite(cap) || cap <= 0) return { allowed: false, status: 503 };
  return count >= cap ? { allowed: false, status: 429 } : { allowed: true, status: 200 };
}

/** Positive integer from an env value, falling back to the default. */
export function positiveIntEnv(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}
