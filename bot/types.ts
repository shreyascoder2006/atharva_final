/**
 * The shapes the WhatsApp bot agrees on: what comes in, what goes out.
 *
 * Every kind of input (typed text, a tapped button, later a voice note or a document)
 * becomes an `Incoming` with plain text, and goes through the one pipeline. Every reply
 * is one of four kinds, which each transport knows how to send.
 */

export type Source = 'text' | 'button' | 'voice' | 'document';

export interface Incoming {
  /** The sender's WhatsApp number (wa_id), digits only. On Baileys, when WhatsApp hides the number, its LID (also digits). */
  from: string;
  text: string;
  source: Source;
  /** The transport's message id, for de-duplication. */
  id?: string;
}

export interface Button {
  id: string;
  /** WhatsApp allows 20 characters. */
  title: string;
}

export interface ListRow {
  id: string;
  /** WhatsApp allows 24 characters. */
  title: string;
  /** WhatsApp allows 72 characters. */
  description?: string;
}

export type Reply =
  | { type: 'text'; text: string }
  /** Up to three reply buttons. */
  | { type: 'buttons'; text: string; buttons: Button[] }
  /** A list message: one button that opens up to ten rows. */
  | { type: 'list'; text: string; button: string; rows: ListRow[] }
  | { type: 'document'; filename: string; caption: string; mime: 'application/pdf'; bytes: Uint8Array };

/** WhatsApp's limits, enforced before anything is sent. */
export const LIMITS = {
  textChars: 4096,
  interactiveBodyChars: 1024,
  buttonTitleChars: 20,
  maxButtons: 3,
  listButtonChars: 20,
  listRowTitleChars: 24,
  listRowDescriptionChars: 72,
  maxListRows: 10,
  captionChars: 1024,
} as const;

/**
 * How a question says to answer. Transports that draw buttons use `tap`; text-only
 * transports (Baileys) swap it for `number` and list the options as numbered lines.
 */
export const ANSWER_HINT = {
  tap: 'Tap an option or type your answer.',
  number: 'Reply with a number, or type your answer.',
} as const;

export const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);
