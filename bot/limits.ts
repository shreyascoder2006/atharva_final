/**
 * Per-sender rate limits and message de-duplication. In memory, like the state store.
 */

/** A sliding window of hit times per key. */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  private noticed = new Map<string, number>();

  constructor(private now: () => number = Date.now) {}

  /**
   * Record a hit. `ok` false means over the limit; `notify` is true only for the first
   * refusal in a window, so the sender hears about it once instead of once per message.
   */
  hit(key: string, limit: number, windowMs: number): { ok: boolean; notify: boolean; retryInMs: number } {
    const t = this.now();
    const recent = (this.hits.get(key) ?? []).filter((x) => t - x < windowMs);
    if (recent.length >= limit) {
      this.hits.set(key, recent);
      const last = this.noticed.get(key);
      const notify = last == null || t - last >= windowMs;
      if (notify) this.noticed.set(key, t);
      return { ok: false, notify, retryInMs: windowMs - (t - recent[0]) };
    }
    recent.push(t);
    this.hits.set(key, recent);
    return { ok: true, notify: false, retryInMs: 0 };
  }

  /** Whether a hit would pass, without recording it. */
  peek(key: string, limit: number, windowMs: number): { ok: boolean; retryInMs: number } {
    const t = this.now();
    const recent = (this.hits.get(key) ?? []).filter((x) => t - x < windowMs);
    return { ok: recent.length < limit, retryInMs: recent.length < limit ? 0 : windowMs - (t - recent[0]) };
  }
}

export const RATE = {
  messagesPerMinute: 10,
  reportsPerHour: 5,
  minute: 60_000,
  hour: 3_600_000,
} as const;

/** Remembers message ids for a day: Meta retries a webhook until it gets a 200. */
export class Dedupe {
  private seenAt = new Map<string, number>();

  constructor(
    private ttlMs = 24 * 3_600_000,
    private max = 20_000,
    private now: () => number = Date.now,
  ) {}

  /** True if this id was seen before (a duplicate). Records it otherwise. */
  seen(id: string): boolean {
    const t = this.now();
    const at = this.seenAt.get(id);
    if (at != null && t - at < this.ttlMs) return true;
    this.seenAt.set(id, t);
    if (this.seenAt.size > this.max) {
      // Oldest first: Map keeps insertion order.
      for (const [k, v] of this.seenAt) {
        if (this.seenAt.size <= this.max && t - v < this.ttlMs) break;
        this.seenAt.delete(k);
      }
    }
    return false;
  }
}
