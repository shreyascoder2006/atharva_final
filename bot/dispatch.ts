/**
 * Ack-then-defer, shared by every transport.
 *
 * `receive` returns at once (the webhook answers 200 straight after), drops a message id
 * it has already seen, and queues the work. Each sender's messages run one after another,
 * in order; different senders run side by side. The pipeline's acknowledgement goes out
 * the moment the message is classified, before any slow parse, plan or PDF work, and the
 * results follow through the transport's own send API. A failure sends a short apology,
 * never silence.
 */
import { mask, type Logger } from './log';
import type { Dedupe } from './limits';
import type { Transport } from './transport/types';
import type { Incoming, Reply } from './types';

export const APOLOGY = 'Sorry, something went wrong while planning that. Please try again, or type *help*.';

export interface PipelineLike {
  handleIncoming(msg: Incoming, opts?: { onAck?: (r: Reply) => Promise<void> }): Promise<Reply[]>;
}

export interface Dispatcher {
  /** Accept a message. False if it is a duplicate delivery and was dropped. */
  receive(msg: Incoming): boolean;
  /** Resolves when every queued job has finished (tests, the CLI, shutdown). */
  idle(): Promise<void>;
}

export function createDispatcher(deps: { pipeline: PipelineLike; transport: Transport; dedupe: Dedupe; log: Logger }): Dispatcher {
  const { pipeline, transport, dedupe, log } = deps;
  const queues = new Map<string, Promise<void>>();

  const send = async (to: string, r: Reply) => {
    await transport.send(to, r);
    log.info('sent', { to: mask(to), type: r.type });
  };

  const job = async (msg: Incoming) => {
    const started = Date.now();
    try {
      const replies = await pipeline.handleIncoming(msg, { onAck: (r) => send(msg.from, r) });
      for (const r of replies) await send(msg.from, r);
      log.info('handled', { from: mask(msg.from), replies: replies.length, ms: Date.now() - started });
    } catch (e) {
      log.error('job_failed', { from: mask(msg.from), error: e instanceof Error ? e.name : 'unknown', ms: Date.now() - started });
      try {
        await send(msg.from, { type: 'text', text: APOLOGY });
      } catch {
        log.error('apology_failed', { from: mask(msg.from) });
      }
    }
  };

  return {
    receive(msg) {
      if (msg.id && dedupe.seen(msg.id)) {
        log.info('duplicate_dropped', { from: mask(msg.from) });
        return false;
      }
      transport.received?.(msg);
      log.info('received', { from: mask(msg.from), source: msg.source, chars: msg.text.length });
      log.body('in:', msg.text);
      const prev = queues.get(msg.from) ?? Promise.resolve();
      const next = prev.then(() => job(msg));
      queues.set(msg.from, next);
      void next.finally(() => {
        if (queues.get(msg.from) === next) queues.delete(msg.from);
      });
      return true;
    },
    async idle() {
      while (queues.size) await Promise.all([...queues.values()]);
    },
  };
}
