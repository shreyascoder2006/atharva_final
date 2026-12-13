/**
 * Per-sender conversation state, behind an interface so it can move to SQLite (or
 * Redis) later without touching the pipeline. The in-memory store forgets a sender
 * after 30 minutes without a message.
 */
import type { ShipmentIntent } from '../src/autopilot/types';
import type { AskKey, Brief } from './brief';

export interface PendingConversation {
  brief: Brief;
  /** The intent as it stands, with every answer so far applied. */
  intent: ShipmentIntent;
  /** The question waiting for an answer, if any. */
  waitingOn: AskKey | null;
}

export interface LastReport {
  ref: string;
  /** Enough to rebuild the same report (resend, more options) without keeping the PDF. */
  brief: Brief;
}

export interface SenderState {
  pending: PendingConversation | null;
  lastReport: LastReport | null;
  lastActivity: number;
}

export interface StateStore {
  get(sender: string): Promise<SenderState | undefined>;
  set(sender: string, state: SenderState): Promise<void>;
  delete(sender: string): Promise<void>;
}

export const STATE_TTL_MS = 30 * 60_000;

export class MemoryStateStore implements StateStore {
  private map = new Map<string, SenderState>();

  constructor(
    private ttlMs = STATE_TTL_MS,
    private now: () => number = Date.now,
  ) {}

  async get(sender: string): Promise<SenderState | undefined> {
    const s = this.map.get(sender);
    if (!s) return undefined;
    if (this.now() - s.lastActivity > this.ttlMs) {
      this.map.delete(sender);
      return undefined;
    }
    return s;
  }

  async set(sender: string, state: SenderState): Promise<void> {
    this.map.set(sender, state);
  }

  async delete(sender: string): Promise<void> {
    this.map.delete(sender);
  }

  /** Drop every expired sender. Returns how many went. */
  sweep(): number {
    let n = 0;
    for (const [k, s] of this.map) {
      if (this.now() - s.lastActivity > this.ttlMs) {
        this.map.delete(k);
        n++;
      }
    }
    return n;
  }

  get size() {
    return this.map.size;
  }
}
