import type { Incoming, Reply } from '../types';

/** Moves bytes to and from WhatsApp. It never decides what to say: the pipeline does. */
export interface Transport {
  readonly name: 'cloud' | 'mock' | 'baileys';
  /** Send one reply to one recipient: always the sender of the message being answered. */
  send(to: string, reply: Reply): Promise<void>;
  /** Optional hook so a transport can record what came in (the mock's transcript). */
  received?(msg: Incoming): void;
}
