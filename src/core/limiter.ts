/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
/** Small in-memory sliding-window limiter (per guild, per user, per feature). */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly maxKeys = 5000) {}

  take(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
    if (limit <= 0) return false;
    const cutoff = now - windowMs;
    const list = (this.hits.get(key) ?? []).filter((timestamp) => timestamp > cutoff);
    if (list.length >= limit) {
      this.hits.set(key, list);
      return false;
    }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > this.maxKeys) {
      for (const [oldKey, values] of this.hits) {
        if (values.length === 0 || values[values.length - 1]! <= cutoff) this.hits.delete(oldKey);
        if (this.hits.size <= this.maxKeys * 0.8) break;
      }
    }
    return true;
  }

  remaining(key: string, limit: number, windowMs: number, now = Date.now()): number {
    const cutoff = now - windowMs;
    const list = (this.hits.get(key) ?? []).filter((timestamp) => timestamp > cutoff);
    return Math.max(0, limit - list.length);
  }

  reset(key?: string): void {
    if (key) this.hits.delete(key);
    else this.hits.clear();
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Exponential backoff with jitter, capped at 10 seconds. */
export function backoffDelay(attempt: number, baseMs = 500): number {
  const exponential = Math.min(baseMs * 2 ** attempt, 10_000);
  return exponential + Math.floor(Math.random() * 250);
}
