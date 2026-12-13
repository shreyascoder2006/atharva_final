/**
 * The official WhatsApp Business Cloud API: the webhook Meta calls, and the Graph API
 * calls that send replies.
 *
 * - GET  /webhook  answers Meta's verification handshake (hub.mode, hub.verify_token, hub.challenge).
 * - POST /webhook  checks X-Hub-Signature-256 (HMAC-SHA256 of the raw body with the app
 *   secret, compared in constant time), answers 200 at once, ignores status callbacks,
 *   and hands each message to the dispatcher, which drops ids it has already seen.
 * - Replies: text, up to three reply buttons, list messages, and documents (uploaded to
 *   /{phone-number-id}/media, then sent by media id).
 *
 * The Graph API version is one config value (config.ts). Tokens are read from config and
 * never logged.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import type { WhatsAppConfig } from '../config';
import type { Dispatcher } from '../dispatch';
import { mask, type Logger } from '../log';
import { clip, LIMITS, type Incoming, type Reply } from '../types';
import type { Transport } from './types';

/* --- Verification ------------------------------------------------------------------- */

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Meta's GET handshake. Returns the challenge to echo, or null to refuse with 403. */
export function verifyChallenge(query: URLSearchParams, verifyToken: string): string | null {
  const mode = query.get('hub.mode');
  const token = query.get('hub.verify_token') ?? '';
  const challenge = query.get('hub.challenge');
  if (mode !== 'subscribe' || challenge == null || !verifyToken) return null;
  return safeEqual(token, verifyToken) ? challenge : null;
}

/** X-Hub-Signature-256: "sha256=" + hex HMAC-SHA256 of the raw request body with the app secret. */
export function verifySignature(raw: Buffer, header: string | undefined, appSecret: string): boolean {
  if (!appSecret || !header || !header.startsWith('sha256=')) return false;
  const hex = header.slice('sha256='.length);
  if (!/^[0-9a-f]{64}$/i.test(hex)) return false;
  const expected = createHmac('sha256', appSecret).update(raw).digest();
  return timingSafeEqual(Buffer.from(hex, 'hex'), expected);
}

export function signBody(raw: Buffer | string, appSecret: string): string {
  return `sha256=${createHmac('sha256', appSecret).update(raw).digest('hex')}`;
}

/* --- Parsing ------------------------------------------------------------------------- */

interface WaMessage {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
  interactive?: { type?: string; button_reply?: { id?: string; title?: string }; list_reply?: { id?: string; title?: string } };
  button?: { text?: string; payload?: string };
}

/** A tapped button or row whose id starts with this carries the full command as text. */
export const CMD_PREFIX = 'cmd:';

/**
 * Messages from a webhook payload, as pipeline input. Status callbacks (sent, delivered,
 * read) carry no messages and yield nothing. Voice notes and files come through with
 * empty text and their source, so the pipeline can say it reads typed messages for now.
 */
export function parseWebhook(body: unknown): Incoming[] {
  const out: Incoming[] = [];
  const entries = (body as { entry?: unknown[] })?.entry;
  if (!Array.isArray(entries)) return out;
  for (const entry of entries) {
    const changes = (entry as { changes?: unknown[] })?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const value = (change as { field?: string; value?: { messages?: WaMessage[] } })?.value;
      if ((change as { field?: string }).field !== 'messages' || !Array.isArray(value?.messages)) continue;
      for (const m of value.messages) {
        if (!m?.from || !m.id) continue;
        const base = { from: String(m.from), id: String(m.id) };
        if (m.type === 'text') out.push({ ...base, source: 'text', text: m.text?.body ?? '' });
        else if (m.type === 'interactive') {
          const r = m.interactive?.button_reply ?? m.interactive?.list_reply;
          const id = r?.id ?? '';
          out.push({ ...base, source: 'button', text: id.startsWith(CMD_PREFIX) ? id.slice(CMD_PREFIX.length) : (r?.title ?? '') });
        } else if (m.type === 'button') out.push({ ...base, source: 'button', text: m.button?.text ?? m.button?.payload ?? '' });
        else if (m.type === 'audio') out.push({ ...base, source: 'voice', text: '' });
        else if (m.type === 'document' || m.type === 'image') out.push({ ...base, source: 'document', text: '' });
        // Reactions, stickers, locations and contacts are ignored.
      }
    }
  }
  return out;
}

/* --- Sending ------------------------------------------------------------------------- */

/** The Graph API body for a reply. Documents need the media id from an upload first. */
export function toPayload(to: string, reply: Reply, mediaId?: string): Record<string, unknown> {
  const base = { messaging_product: 'whatsapp', recipient_type: 'individual', to };
  switch (reply.type) {
    case 'text':
      return { ...base, type: 'text', text: { preview_url: false, body: clip(reply.text, LIMITS.textChars) } };
    case 'buttons':
      return {
        ...base,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text: clip(reply.text, LIMITS.interactiveBodyChars) },
          action: {
            buttons: reply.buttons.slice(0, LIMITS.maxButtons).map((b) => ({ type: 'reply', reply: { id: b.id, title: clip(b.title, LIMITS.buttonTitleChars) } })),
          },
        },
      };
    case 'list':
      return {
        ...base,
        type: 'interactive',
        interactive: {
          type: 'list',
          body: { text: clip(reply.text, LIMITS.interactiveBodyChars) },
          action: {
            button: clip(reply.button, LIMITS.listButtonChars),
            sections: [
              {
                title: 'Options',
                rows: reply.rows.slice(0, LIMITS.maxListRows).map((r) => ({
                  id: r.id,
                  title: clip(r.title, LIMITS.listRowTitleChars),
                  ...(r.description ? { description: clip(r.description, LIMITS.listRowDescriptionChars) } : {}),
                })),
              },
            ],
          },
        },
      };
    case 'document':
      if (!mediaId) throw new Error('A document needs a media id: upload it first.');
      return { ...base, type: 'document', document: { id: mediaId, filename: reply.filename, caption: clip(reply.caption, LIMITS.captionChars) } };
  }
}

export class GraphError extends Error {
  constructor(
    readonly status: number,
    readonly code: number | null,
  ) {
    super(`WhatsApp Cloud API error ${status}${code != null ? ` (code ${code})` : ''}`);
    this.name = 'GraphError';
  }
}

export class CloudApiTransport implements Transport {
  readonly name = 'cloud' as const;

  constructor(
    private cfg: WhatsAppConfig,
    // Looked up on each call, so the global fetch is used as it is at send time.
    private fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  private url(p: string) {
    return `https://graph.facebook.com/${this.cfg.apiVersion}/${this.cfg.phoneNumberId}/${p}`;
  }

  private async call(p: string, init: RequestInit, attempt = 0): Promise<Record<string, unknown>> {
    let res: Response;
    try {
      res = await this.fetchImpl(this.url(p), { ...init, headers: { authorization: `Bearer ${this.cfg.token}`, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(20_000) });
    } catch (e) {
      if (attempt < 1) return this.call(p, init, attempt + 1);
      throw e;
    }
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      if ((res.status >= 500 || res.status === 429) && attempt < 1) {
        await new Promise((r) => setTimeout(r, 1500));
        return this.call(p, init, attempt + 1);
      }
      const code = (json.error as { code?: number } | undefined)?.code ?? null;
      throw new GraphError(res.status, code);
    }
    return json;
  }

  /** POST /{phone-number-id}/media. The PDF is uploaded from memory: it never touches disk here. */
  async uploadMedia(bytes: Uint8Array, mime: string, filename: string): Promise<string> {
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', mime);
    // A copy backed by a plain ArrayBuffer, which is what Blob accepts.
    form.append('file', new Blob([new Uint8Array(bytes)], { type: mime }), filename);
    const json = await this.call('media', { method: 'POST', body: form });
    if (typeof json.id !== 'string') throw new GraphError(200, null);
    return json.id;
  }

  async send(to: string, reply: Reply): Promise<void> {
    const mediaId = reply.type === 'document' ? await this.uploadMedia(reply.bytes, reply.mime, reply.filename) : undefined;
    await this.call('messages', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(toPayload(to, reply, mediaId)) });
  }
}

/* --- The webhook route ----------------------------------------------------------------- */

const MAX_BODY = 1_000_000;

export async function readRaw(req: IncomingMessage, max = MAX_BODY): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    const b = typeof c === 'string' ? Buffer.from(c) : (c as Buffer);
    size += b.length;
    if (size > max) return null;
    chunks.push(b);
  }
  return Buffer.concat(chunks);
}

/** Handles GET and POST /webhook. Returns false for any other path. */
export function webhookRoute(deps: { cfg: WhatsAppConfig; dispatcher: Dispatcher; log: Logger }) {
  const { cfg, dispatcher, log } = deps;
  return async (req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> => {
    if (url.pathname !== '/webhook') return false;
    if (req.method === 'GET') {
      const challenge = verifyChallenge(url.searchParams, cfg.verifyToken);
      res.statusCode = challenge == null ? 403 : 200;
      res.setHeader('content-type', 'text/plain');
      res.end(challenge ?? 'Forbidden');
      log.info('webhook_verify', { ok: challenge != null });
      return true;
    }
    if (req.method !== 'POST') {
      res.statusCode = 405;
      res.end();
      return true;
    }
    const raw = await readRaw(req);
    if (!raw) {
      res.statusCode = 413;
      res.end();
      return true;
    }
    if (!verifySignature(raw, req.headers['x-hub-signature-256'] as string | undefined, cfg.appSecret)) {
      log.warn('webhook_bad_signature');
      res.statusCode = 401;
      res.end();
      return true;
    }
    // Answer at once: Meta retries anything slower, and the work happens in the background.
    res.statusCode = 200;
    res.end('OK');
    let body: unknown;
    try {
      body = JSON.parse(raw.toString('utf8'));
    } catch {
      log.warn('webhook_bad_json');
      return true;
    }
    for (const msg of parseWebhook(body)) {
      const accepted = dispatcher.receive(msg);
      if (!accepted) log.info('webhook_duplicate', { from: mask(msg.from) });
    }
    return true;
  };
}
