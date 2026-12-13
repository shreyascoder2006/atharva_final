/**
 * The Cloud API edge: the verify handshake, X-Hub-Signature-256, webhook parsing, the
 * Graph payloads and their limits, dedupe, the 4,096-character split and state expiry.
 */
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { GRAPH_API_VERSION, type BotConfig } from '../config';
import { createDispatcher, type PipelineLike } from '../dispatch';
import { Dedupe } from '../limits';
import { mask, silentLogger } from '../log';
import { splitBlocks } from '../report/message';
import { createServer } from '../server';
import { MemoryStateStore, STATE_TTL_MS, type SenderState } from '../state';
import { CloudApiTransport, parseWebhook, signBody, toPayload, verifyChallenge, verifySignature } from '../transport/cloudApi';
import { MockTransport } from '../transport/mock';
import { LIMITS, type Incoming, type Reply } from '../types';

// Test values only: generated here, never real credentials.
const SECRET = 'test-app-secret-not-real';
const VERIFY = 'test-verify-token-not-real';
const WA = { token: 'test-token-not-real', phoneNumberId: '100000000000001', verifyToken: VERIFY, appSecret: SECRET, apiVersion: GRAPH_API_VERSION };

const textMessage = (id: string, from: string, body: string) => ({
  object: 'whatsapp_business_account',
  entry: [{ id: 'WABA', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: WA.phoneNumberId }, contacts: [{ wa_id: from }], messages: [{ from, id, timestamp: '1700000000', type: 'text', text: { body } }] } }] }],
});

describe('verify handshake (GET /webhook)', () => {
  it('returns the challenge only for subscribe with the right token', () => {
    const q = (mode: string, token: string) => new URLSearchParams({ 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': '1158201444' });
    expect(verifyChallenge(q('subscribe', VERIFY), VERIFY)).toBe('1158201444');
    expect(verifyChallenge(q('subscribe', 'wrong'), VERIFY)).toBeNull();
    expect(verifyChallenge(q('unsubscribe', VERIFY), VERIFY)).toBeNull();
    expect(verifyChallenge(new URLSearchParams(), VERIFY)).toBeNull();
  });
});

describe('X-Hub-Signature-256', () => {
  const raw = Buffer.from(JSON.stringify(textMessage('wamid.A', '919800000201', 'hello')));

  it('accepts the HMAC-SHA256 of the raw body with the app secret', () => {
    expect(signBody(raw, SECRET)).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(verifySignature(raw, signBody(raw, SECRET), SECRET)).toBe(true);
  });

  it('rejects a changed body, a wrong secret, a missing or malformed header', () => {
    const tampered = Buffer.from(raw.toString().replace('hello', 'hullo'));
    expect(verifySignature(tampered, signBody(raw, SECRET), SECRET)).toBe(false);
    expect(verifySignature(raw, signBody(raw, 'other-secret'), SECRET)).toBe(false);
    expect(verifySignature(raw, undefined, SECRET)).toBe(false);
    expect(verifySignature(raw, 'sha256=xyz', SECRET)).toBe(false);
    expect(verifySignature(raw, signBody(raw, SECRET).replace('sha256=', 'sha1='), SECRET)).toBe(false);
  });
});

describe('webhook parsing', () => {
  it('reads text, button and list replies, and marks voice notes and documents', () => {
    const base = textMessage('wamid.T', '919800000202', 'hi');
    const msgs = base.entry[0].changes[0].value.messages as unknown[];
    msgs.push(
      { from: '919800000202', id: 'wamid.B', type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'cmd:Vehicles', title: 'Vehicles' } } },
      { from: '919800000202', id: 'wamid.L', type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: 'cmd:more options for ocean freight', title: '3. Ocean freight' } } },
      { from: '919800000202', id: 'wamid.V', type: 'audio', audio: { id: 'media-1' } },
      { from: '919800000202', id: 'wamid.D', type: 'document', document: { id: 'media-2' } },
    );
    expect(parseWebhook(base)).toEqual<Incoming[]>([
      { from: '919800000202', id: 'wamid.T', text: 'hi', source: 'text' },
      { from: '919800000202', id: 'wamid.B', text: 'Vehicles', source: 'button' },
      { from: '919800000202', id: 'wamid.L', text: 'more options for ocean freight', source: 'button' },
      { from: '919800000202', id: 'wamid.V', text: '', source: 'voice' },
      { from: '919800000202', id: 'wamid.D', text: '', source: 'document' },
    ]);
  });

  it('ignores delivery statuses and anything malformed', () => {
    const statuses = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { statuses: [{ id: 'wamid.X', status: 'delivered', recipient_id: '919800000203' }] } }] }] };
    expect(parseWebhook(statuses)).toEqual([]);
    expect(parseWebhook(null)).toEqual([]);
    expect(parseWebhook({ entry: 'nope' })).toEqual([]);
  });
});

describe('Graph payloads keep inside WhatsApp limits', () => {
  it('at most 3 buttons of 20 characters, 10 list rows of 24, 4,096-character text', () => {
    const buttons: Reply = { type: 'buttons', text: 'Pick', buttons: ['A very long button title indeed', 'B', 'C', 'D'].map((t, i) => ({ id: `cmd:${i}`, title: t })) };
    const p = toPayload('919800000204', buttons) as { interactive: { action: { buttons: { reply: { title: string } }[] } } };
    expect(p.interactive.action.buttons).toHaveLength(LIMITS.maxButtons);
    for (const b of p.interactive.action.buttons) expect(b.reply.title.length).toBeLessThanOrEqual(LIMITS.buttonTitleChars);

    const list: Reply = { type: 'list', text: 'Pick', button: 'Choose a stage please now', rows: Array.from({ length: 14 }, (_, i) => ({ id: `r${i}`, title: `Row number ${i} with a long title`, description: 'x'.repeat(100) })) };
    const l = toPayload('919800000204', list) as { interactive: { action: { button: string; sections: { rows: { title: string; description: string }[] }[] } } };
    expect(l.interactive.action.button.length).toBeLessThanOrEqual(LIMITS.listButtonChars);
    expect(l.interactive.action.sections[0].rows).toHaveLength(LIMITS.maxListRows);
    for (const r of l.interactive.action.sections[0].rows) {
      expect(r.title.length).toBeLessThanOrEqual(LIMITS.listRowTitleChars);
      expect(r.description.length).toBeLessThanOrEqual(LIMITS.listRowDescriptionChars);
    }

    const t = toPayload('919800000204', { type: 'text', text: 'x'.repeat(5000) }) as { text: { body: string } };
    expect(t.text.body.length).toBeLessThanOrEqual(LIMITS.textChars);
    expect(() => toPayload('919800000204', { type: 'document', filename: 'a.pdf', caption: 'c', mime: 'application/pdf', bytes: new Uint8Array() })).toThrow(/media id/);
  });
});

describe('CloudApiTransport', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uploads a PDF to /{phone-number-id}/media, then sends it by media id, on the configured Graph version', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, init });
        return new Response(JSON.stringify(url.endsWith('/media') ? { id: 'MEDIA-1' } : { messages: [{ id: 'wamid.OUT' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      }),
    );
    const t = new CloudApiTransport(WA);
    await t.send('919800000205', { type: 'document', filename: 'OneShipment-OS-1234.pdf', caption: 'Full report', mime: 'application/pdf', bytes: new Uint8Array([37, 80, 68, 70]) });
    expect(calls.map((c) => c.url)).toEqual([
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${WA.phoneNumberId}/media`,
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${WA.phoneNumberId}/messages`,
    ]);
    expect(calls[0].init.body).toBeInstanceOf(FormData);
    expect(JSON.parse(String(calls[1].init.body))).toMatchObject({ to: '919800000205', type: 'document', document: { id: 'MEDIA-1', filename: 'OneShipment-OS-1234.pdf' } });
    expect(new Headers(calls[1].init.headers).get('authorization')).toBe(`Bearer ${WA.token}`);
  });

  it('retries once on a 5xx, and gives up on a 4xx', async () => {
    let n = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => (++n === 1 ? new Response('{}', { status: 503 }) : new Response('{"messages":[{"id":"x"}]}', { status: 200 }))),
    );
    await new CloudApiTransport(WA).send('919800000206', { type: 'text', text: 'hi' });
    expect(n).toBe(2);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":{"code":131030}}', { status: 400 })));
    await expect(new CloudApiTransport(WA).send('919800000206', { type: 'text', text: 'hi' })).rejects.toThrow();
  });
});

describe('the webhook over HTTP', () => {
  const config: BotConfig = { transport: 'cloud', port: 0, appUrl: 'https://app.oneshipment.example', production: true, whatsapp: WA, claude: false, outDir: '', allowedSenders: [], baileysAuthDir: '' };

  async function serve(pipeline: PipelineLike) {
    const sent: { to: string; reply: Reply }[] = [];
    const transport = { name: 'cloud' as const, send: async (to: string, reply: Reply) => void sent.push({ to, reply }) };
    const dispatcher = createDispatcher({ pipeline, transport, dedupe: new Dedupe(), log: silentLogger });
    const server = createServer({ config, dispatcher, transport, log: silentLogger });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return { base, sent, dispatcher, close: () => new Promise<void>((r) => server.close(() => r())) };
  }

  it('verifies, rejects bad signatures, answers 200 at once and dedupes by message id', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const seen: string[] = [];
    const { base, sent, dispatcher, close } = await serve({
      handleIncoming: async (msg, opts) => {
        seen.push(msg.text);
        await opts?.onAck?.({ type: 'text', text: 'ack' });
        await gate; // the slow part: the webhook must not wait for it
        return [{ type: 'text', text: `echo: ${msg.text}` }];
      },
    });
    try {
      const ok = await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=42`);
      expect([ok.status, await ok.text()]).toEqual([200, '42']);
      expect((await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42`)).status).toBe(403);

      const body = JSON.stringify(textMessage('wamid.HTTP1', '919800000207', 'hello'));
      const bad = await fetch(`${base}/webhook`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-hub-signature-256': signBody(body, 'wrong') } });
      expect(bad.status).toBe(401);

      const post = () => fetch(`${base}/webhook`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-hub-signature-256': signBody(body, SECRET) } });
      const first = await post();
      expect(first.status).toBe(200); // answered while the job is still blocked on `gate`
      const again = await post(); // Meta redelivers the same message id
      expect(again.status).toBe(200);
      await vi.waitFor(() => expect(sent.map((s) => s.reply)).toEqual([{ type: 'text', text: 'ack' }]));
      release();
      await dispatcher.idle();
      expect(seen).toEqual(['hello']);
      expect(sent.map((s) => (s.reply as { text: string }).text)).toEqual(['ack', 'echo: hello']);
      expect(sent.every((s) => s.to === '919800000207')).toBe(true);

      const health = await fetch(`${base}/healthz`);
      expect(await health.json()).toMatchObject({ ok: true, transport: 'cloud' });
      // The dev simulator does not exist on the live transport.
      expect((await fetch(`${base}/dev/simulate`, { method: 'POST', body: '{}' })).status).toBe(404);
    } finally {
      release();
      await close();
    }
  });
});

describe('the dev simulator (mock transport only)', () => {
  it('round-trips a message and returns the replies', async () => {
    const transport = new MockTransport({ outDir: null });
    const dispatcher = createDispatcher({ pipeline: { handleIncoming: async (m) => [{ type: 'text', text: `echo: ${m.text}` }] }, transport, dedupe: new Dedupe(), log: silentLogger });
    const server = createServer({ config: { transport: 'mock', port: 0, appUrl: '', production: false, whatsapp: null, claude: false, outDir: '', allowedSenders: [], baileysAuthDir: '' }, dispatcher, transport, log: silentLogger });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const r = await fetch(`${base}/dev/simulate?wait=1`, { method: 'POST', body: JSON.stringify({ from: '919800000208', text: 'hello', id: 'sim-1' }) });
      expect(await r.json()).toEqual({ accepted: true, replies: [{ type: 'text', text: 'echo: hello' }] });
      const dup = await fetch(`${base}/dev/simulate?wait=1`, { method: 'POST', body: JSON.stringify({ from: '919800000208', text: 'hello', id: 'sim-1' }) });
      expect(await dup.json()).toEqual({ accepted: false, replies: [] });
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });
});

describe('dedupe', () => {
  it('remembers ids for a day, then forgets them', () => {
    let t = 0;
    const d = new Dedupe(24 * 3_600_000, 100, () => t);
    expect(d.seen('a')).toBe(false);
    expect(d.seen('a')).toBe(true);
    t += 24 * 3_600_000 + 1;
    expect(d.seen('a')).toBe(false);
  });
});

describe('splitting at 4,096 characters', () => {
  const block = (n: number, len: number) => `*${n}. Stage*\n${'x'.repeat(len - `*${n}. Stage*\n`.length)}`;

  it('packs whole blocks into each message and never breaks one that fits', () => {
    const blocks = Array.from({ length: 9 }, (_, i) => block(i + 1, 1500));
    const parts = splitBlocks(blocks, LIMITS.textChars);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(LIMITS.textChars);
    // Every block is intact, in order, and each part starts at a block.
    expect(parts.join('\n\n')).toBe(blocks.join('\n\n'));
    for (const p of parts) expect(p).toMatch(/^\*\d+\. Stage\*/);
    expect(parts).toHaveLength(5); // 2 + 2 + 2 + 2 + 1 blocks of 1,500
  });

  it('keeps short plans in one message, and breaks only an oversized block, at line ends', () => {
    expect(splitBlocks(['a', 'b'], LIMITS.textChars)).toEqual(['a\n\nb']);
    const huge = Array.from({ length: 300 }, (_, i) => `line ${i} ${'y'.repeat(20)}`).join('\n');
    const parts = splitBlocks([huge], LIMITS.textChars);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) {
      expect(p.length).toBeLessThanOrEqual(LIMITS.textChars);
      expect(p).toMatch(/^line \d+ y+$/m);
    }
    expect(parts.join('\n')).toBe(huge);
  });
});

describe('per-sender state', () => {
  const state = (at: number): SenderState => ({ pending: null, lastReport: null, lastActivity: at });

  it('expires 30 minutes after the last message, and sweeps what expired', async () => {
    let t = 1_000_000;
    const store = new MemoryStateStore(STATE_TTL_MS, () => t);
    await store.set('a', state(t));
    t += STATE_TTL_MS - 1;
    expect(await store.get('a')).toBeDefined();
    await store.set('b', state(t));
    t += 2;
    expect(await store.get('a')).toBeUndefined();
    expect(await store.get('b')).toBeDefined();
    t += STATE_TTL_MS + 1;
    expect(store.sweep()).toBe(1);
    expect(store.size).toBe(0);
  });
});

describe('logs', () => {
  it('masks phone numbers to the last four digits', () => {
    expect(mask('919812345678')).toBe('••••5678');
    expect(mask('')).not.toContain('undefined');
  });
});
