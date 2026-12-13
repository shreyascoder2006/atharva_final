/**
 * The Baileys transport without a WhatsApp connection: which messages it answers (and the
 * many it must not), how questions become numbered text, how it sends, the /link page, and a
 * whole conversation answered with typed numbers through a fake socket.
 *
 * Numbers are synthetic (91980000xxxx).
 */
import type { AddressInfo } from 'node:net';

import type { AnyMessageContent, WAMessage } from 'baileys';
import { describe, expect, it } from 'vitest';

import { parseAllowedSenders, readAllowedSenders, readConfig, type BotConfig } from '../config';
import { createDispatcher } from '../dispatch';
import { Dedupe, RateLimiter } from '../limits';
import { silentLogger } from '../log';
import { ACK, createPipeline, TYPED_ONLY } from '../pipeline';
import { isLocalHost, linkPage, createServer } from '../server';
import { MemoryStateStore } from '../state';
import { BaileysTransport, MAX_AGE_S, MIN_GAP_MS, PAUSE_AFTER_YOU_WRITE_MS, phoneOf, readInbound, toPlainText, type LinkStatus, type WaSocketLike } from '../transport/baileys';
import { CMD_PREFIX } from '../transport/cloudApi';
import { ANSWER_HINT, type Reply } from '../types';

const ME = '919800000001'; // the allowed tester
const OTHER = '919800000099'; // one of the account's other contacts
const BOT = '919800000050'; // the linked account, when it is not the tester's own
const NOW_S = 1_800_000_000;
const pn = (n: string) => `${n}@s.whatsapp.net`;
const allowed = new Set([ME]);

let seq = 0;
function wa(text: string | null, opts: { chat?: string; fromMe?: boolean; alt?: string; id?: string; ts?: number | { toNumber(): number }; message?: WAMessage['message'] } = {}): WAMessage {
  return {
    key: { remoteJid: opts.chat ?? pn(ME), fromMe: opts.fromMe ?? false, id: opts.id ?? `MSG${++seq}`, ...(opts.alt ? { remoteJidAlt: opts.alt } : {}) },
    message: opts.message ?? (text === null ? undefined : { conversation: text }),
    messageTimestamp: opts.ts ?? NOW_S,
  } as WAMessage;
}
const read = (m: WAMessage, self: { pn?: string; lid?: string } = { pn: `${BOT}:3@s.whatsapp.net` }, ownIds?: Set<string>) => readInbound(m, { self, allowed, nowS: NOW_S, ownIds });

describe('which messages the Baileys transport answers', () => {
  it('a direct message from an allowed number', () => {
    const r = read(wa('hello', { id: 'ABC' }));
    expect(r).toEqual({ ok: true, chat: pn(ME), incoming: { from: ME, text: 'hello', source: 'text', id: 'ABC' } });
  });

  it('nobody else: other contacts, groups, status updates, broadcasts, channels', () => {
    expect(read(wa('hi', { chat: pn(OTHER) }))).toEqual({ ok: false, skip: 'not_allowed' });
    expect(read(wa('hi', { chat: '120363000000000000@g.us' }))).toEqual({ ok: false, skip: 'not_direct' });
    expect(read(wa('hi', { chat: 'status@broadcast' }))).toEqual({ ok: false, skip: 'not_direct' });
    expect(read(wa('hi', { chat: '1700000000@broadcast' }))).toEqual({ ok: false, skip: 'not_direct' });
    expect(read(wa('hi', { chat: '120363000000000001@newsletter' }))).toEqual({ ok: false, skip: 'not_direct' });
  });

  it('a chat known only by its LID is answered when WhatsApp gives the phone number alongside', () => {
    const r = read(wa('hello', { chat: '123456789012345@lid', alt: pn(ME) }));
    expect(r.ok && r.chat).toBe('123456789012345@lid');
    expect(r.ok && r.incoming.from).toBe(ME);
    expect(read(wa('hello', { chat: '123456789012345@lid' }))).toEqual({ ok: false, skip: 'no_number' });
  });

  it('your own messages count only in your "Message yourself" chat, never in a chat with someone else', () => {
    const self = { pn: `${ME}:7@s.whatsapp.net`, lid: '998877665544332@lid' };
    expect(read(wa('to a friend', { chat: pn(OTHER), fromMe: true }), self)).toEqual({ ok: false, skip: 'own_message' });
    expect(read(wa('to a friend', { chat: '111111111111111@lid', fromMe: true }), self)).toEqual({ ok: false, skip: 'own_message' });
    const notes = read(wa('1000 t rice from Mundra to Rotterdam', { chat: pn(ME), fromMe: true }), self);
    expect(notes.ok && notes.incoming.from).toBe(ME);
    const viaLid = read(wa('hello', { chat: '998877665544332@lid', fromMe: true }), self);
    expect(viaLid.ok && viaLid.chat).toBe('998877665544332@lid');
  });

  it('a self chat on an account that is not allowed is not answered', () => {
    const self = { pn: `${OTHER}:1@s.whatsapp.net` };
    expect(read(wa('hello', { chat: pn(OTHER), fromMe: true }), self)).toEqual({ ok: false, skip: 'not_allowed' });
  });

  it('its own replies are never read back as new messages', () => {
    const self = { pn: `${ME}:7@s.whatsapp.net` };
    expect(read(wa('Got it.', { chat: pn(ME), fromMe: true, id: 'OWN1' }), self, new Set(['OWN1']))).toEqual({ ok: false, skip: 'own_message' });
  });

  it('skips a backlog older than ten minutes, including Long timestamps', () => {
    expect(read(wa('old', { ts: NOW_S - MAX_AGE_S - 1 }))).toEqual({ ok: false, skip: 'stale' });
    expect(read(wa('recent', { ts: { toNumber: () => NOW_S - 60 } })).ok).toBe(true);
  });

  it('reads wrapped text, and turns voice notes and files into the typed-only reply', () => {
    const disappearing = read(wa(null, { message: { ephemeralMessage: { message: { extendedTextMessage: { text: 'steel pipes' } } } } }));
    expect(disappearing.ok && disappearing.incoming).toMatchObject({ text: 'steel pipes', source: 'text' });
    const voice = read(wa(null, { message: { audioMessage: { seconds: 4 } } }));
    expect(voice.ok && voice.incoming).toMatchObject({ source: 'voice', text: '' });
    const photo = read(wa(null, { message: { imageMessage: { caption: 'my cargo' } } }));
    expect(photo.ok && photo.incoming).toMatchObject({ source: 'document', text: 'my cargo' });
  });

  it('does not answer reactions, deletions or empty messages', () => {
    expect(read(wa(null, { message: { reactionMessage: { text: '👍' } } }))).toEqual({ ok: false, skip: 'unsupported' });
    expect(read(wa(null, { message: { protocolMessage: { type: 0 } } }))).toEqual({ ok: false, skip: 'unsupported' });
    expect(read(wa(null))).toEqual({ ok: false, skip: 'no_content' });
  });

  it('phoneOf reads phone-number JIDs only', () => {
    expect(phoneOf(`${ME}:12@s.whatsapp.net`)).toBe(ME);
    expect(phoneOf('123456789012345@lid')).toBeUndefined();
    expect(phoneOf(undefined)).toBeUndefined();
  });
});

describe('questions as plain text', () => {
  it('numbers the options, uses the full label, and says to reply with a number', () => {
    const r: Reply = {
      type: 'buttons',
      text: `*Question 2 of 4*\nWhich way should the main leg go?\n${ANSWER_HINT.tap}`,
      buttons: [
        { id: `${CMD_PREFIX}Sea freight via Nhava Sheva`, title: 'Sea freight via Nhav…' },
        { id: `${CMD_PREFIX}Air`, title: 'Air' },
      ],
    };
    const out = toPlainText(r);
    expect(out).toContain(ANSWER_HINT.number);
    expect(out).not.toContain('Tap');
    expect(out).toMatch(/\n\n1\. Sea freight via Nhava Sheva\n2\. Air$/);
  });

  it('keeps list descriptions', () => {
    const out = toPlainText({ type: 'list', text: `Pick one\n${ANSWER_HINT.tap}`, button: 'Choose', rows: [{ id: `${CMD_PREFIX}Vehicles`, title: 'Vehicles', description: 'HS 87' }] });
    expect(out).toBe(`Pick one\n${ANSWER_HINT.number}\n\n1. Vehicles · HS 87`);
  });
});

function fakeSocket(user = { id: `${BOT}:3@s.whatsapp.net` }) {
  const calls: { jid: string; content: AnyMessageContent; messageId?: string }[] = [];
  const sock: WaSocketLike = { user, sendMessage: async (jid, content, options) => void calls.push({ jid, content, messageId: options?.messageId }) };
  return { sock, calls };
}

describe('sending', () => {
  it('sends only to a chat that has written to it, from an allowed number', async () => {
    const t = new BaileysTransport({ allowed, minGapMs: 0 });
    await expect(t.send(ME, { type: 'text', text: 'hi' })).rejects.toThrow('whatsapp_not_connected');
    const { sock, calls } = fakeSocket();
    t.attach(sock);
    await expect(t.send(ME, { type: 'text', text: 'hi' })).rejects.toThrow('no_open_chat_for_recipient');
    t.accept(wa('hello', { chat: pn(OTHER) }), NOW_S);
    await expect(t.send(OTHER, { type: 'text', text: 'hi' })).rejects.toThrow('no_open_chat_for_recipient');
    expect(calls).toHaveLength(0);

    t.accept(wa('hello', { chat: '123456789012345@lid', alt: pn(ME) }), NOW_S);
    await t.send(ME, { type: 'text', text: 'hi' });
    expect(calls).toEqual([{ jid: '123456789012345@lid', content: { text: 'hi' }, messageId: expect.any(String) }]);
    expect(t.ownIds.has(calls[0].messageId!)).toBe(true);
  });

  it('sends the PDF as a document with its name and caption', async () => {
    const t = new BaileysTransport({ allowed, minGapMs: 0 });
    const { sock, calls } = fakeSocket();
    t.attach(sock);
    t.accept(wa('hello'), NOW_S);
    const bytes = new Uint8Array([37, 80, 68, 70, 45]);
    await t.send(ME, { type: 'document', filename: 'OneShipment-OS-1234.pdf', caption: 'Full report', mime: 'application/pdf', bytes });
    const c = calls[0].content as { document: Buffer; mimetype: string; fileName: string; caption: string };
    expect(Buffer.isBuffer(c.document) && [...c.document]).toEqual([...bytes]);
    expect(c).toMatchObject({ mimetype: 'application/pdf', fileName: 'OneShipment-OS-1234.pdf', caption: 'Full report' });
  });

  it('spaces its sends apart', async () => {
    let now = 1_000;
    const waits: number[] = [];
    const t = new BaileysTransport({ allowed, now: () => now, sleep: async (ms) => void (waits.push(ms), (now += ms)) });
    const { sock } = fakeSocket();
    t.attach(sock);
    t.accept(wa('hello'), NOW_S);
    await t.send(ME, { type: 'text', text: 'one' });
    now += 100;
    await t.send(ME, { type: 'text', text: 'two' });
    expect(waits).toEqual([MIN_GAP_MS - 100]);
  });

  it('a reply it sent into your "Message yourself" chat is not answered', async () => {
    const t = new BaileysTransport({ allowed, minGapMs: 0 });
    const { sock, calls } = fakeSocket({ id: `${ME}:7@s.whatsapp.net` });
    t.attach(sock);
    expect(t.accept(wa('hello', { fromMe: true }), NOW_S).ok).toBe(true);
    await t.send(ME, { type: 'text', text: 'Hello!' });
    expect(t.accept(wa('Hello!', { fromMe: true, id: calls[0].messageId }), NOW_S)).toEqual({ ok: false, skip: 'own_message' });
  });
});

describe('a whole conversation over Baileys, answered with numbers', () => {
  it('asks in numbered text, accepts "1" for each question, and ends with the PDF', async () => {
    const now = () => NOW_S * 1000;
    const pipeline = createPipeline({ store: new MemoryStateStore(30 * 60_000, now), claude: { parse: async () => null, classify: async () => null }, appUrl: 'https://app.oneshipment.example', now, limiter: new RateLimiter(now) });
    const transport = new BaileysTransport({ allowed, minGapMs: 0, now });
    const { sock, calls } = fakeSocket();
    transport.attach(sock);
    const dispatcher = createDispatcher({ pipeline, transport, dedupe: new Dedupe(), log: silentLogger });
    const say = async (text: string) => {
      const before = calls.length;
      const r = transport.accept(wa(text), NOW_S);
      if (r.ok) dispatcher.receive(r.incoming);
      await dispatcher.idle();
      return calls.slice(before);
    };

    let sent = await say('1000 t defence equipment from Pune to Le Havre by sea, need a warehouse near the factory');
    expect((sent[0].content as { text: string }).text).toBe(ACK);
    const all = [...sent];
    let questions = 0;
    for (let i = 0; i < 10 && !sent.some((c) => 'document' in c.content); i++) {
      const q = (sent.at(-1)!.content as { text: string }).text;
      if (q.includes('\n1. ')) {
        questions++;
        expect(q).toContain(ANSWER_HINT.number);
        sent = await say('1');
      } else sent = await say('skip');
      all.push(...sent);
    }
    expect(questions).toBeGreaterThanOrEqual(3);
    expect(all.every((c) => c.jid === pn(ME))).toBe(true);
    const texts = all.filter((c) => 'text' in c.content).map((c) => (c.content as { text: string }).text);
    expect(texts.some((t) => t.includes('did not catch that'))).toBe(false);
    expect(texts.some((t) => t.startsWith('*Your shipment plan*'))).toBe(true);
    const doc = all.find((c) => 'document' in c.content)!.content as { fileName: string };
    expect(doc.fileName).toMatch(/^OneShipment-OS-\d{4}\.pdf$/);
  });

  it('a voice note gets the typed-only reply', async () => {
    const pipeline = createPipeline({ store: new MemoryStateStore(), claude: { parse: async () => null, classify: async () => null }, appUrl: 'https://app.oneshipment.example', limiter: new RateLimiter() });
    const transport = new BaileysTransport({ allowed, minGapMs: 0 });
    const { sock, calls } = fakeSocket();
    transport.attach(sock);
    const dispatcher = createDispatcher({ pipeline, transport, dedupe: new Dedupe(), log: silentLogger });
    const r = transport.accept(wa(null, { message: { audioMessage: { seconds: 3 } }, ts: Math.floor(Date.now() / 1000) }));
    if (r.ok) dispatcher.receive(r.incoming);
    await dispatcher.idle();
    expect(calls.map((c) => (c.content as { text: string }).text)).toEqual([TYPED_ONLY]);
  });
});

describe('Baileys configuration', () => {
  it('reads the allowed numbers with country code, ignoring spaces, + and duplicates', () => {
    expect(parseAllowedSenders('+91 98000 00001, 919800000002;919800000002')).toEqual(['919800000001', '919800000002']);
    expect(parseAllowedSenders('12345, ')).toEqual([]);
    expect(parseAllowedSenders(undefined)).toEqual([]);
  });

  it('runs Baileys without any Meta values', () => {
    const c = readConfig({ BOT_ALLOWED_SENDERS: ME } as NodeJS.ProcessEnv, 'baileys');
    expect(c.transport).toBe('baileys');
    expect(c.allowedSenders).toEqual([ME]);
    expect(c.baileysAuthDir).toMatch(/\.baileys-auth$/);
  });
});

describe('the /link page', () => {
  it('shows the QR while waiting, and the masked account once linked', async () => {
    const waiting = await linkPage({ state: 'qr', qr: '2@synthetic-qr-payload', since: 0 }, 1);
    expect(waiting).toContain('<svg');
    expect(waiting).toContain('Linked devices');
    expect(waiting).toContain('one number');
    const linked = await linkPage({ state: 'open', account: '••••0050', since: 0 }, 1);
    expect(linked).toContain('••••0050');
    expect(linked).not.toContain('<svg');
  });

  it('is served to this machine only', async () => {
    expect(isLocalHost('127.0.0.1:8787')).toBe(true);
    expect(isLocalHost('localhost')).toBe(true);
    expect(isLocalHost('evil.example')).toBe(false);
    expect(isLocalHost('127.0.0.1.evil.example:8787')).toBe(false);

    const status: LinkStatus = { state: 'qr', qr: '2@synthetic-qr-payload', since: 0 };
    const transport = new BaileysTransport({ allowed });
    const dispatcher = createDispatcher({ pipeline: { handleIncoming: async () => [] }, transport, dedupe: new Dedupe(), log: silentLogger });
    const config: BotConfig = { transport: 'baileys', port: 0, appUrl: '', production: true, whatsapp: null, claude: false, outDir: '', allowedSenders: [ME], baileysAuthDir: '' };
    const server = createServer({ config, dispatcher, transport, log: silentLogger, link: { status: () => status, stop: async () => {} }, allowedCount: 1 });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const page = await fetch(`${base}/link`);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain('<svg');
      const health = await (await fetch(`${base}/healthz`)).json();
      expect(health).toMatchObject({ ok: true, transport: 'baileys', link: 'qr' });
      const http = await import('node:http');
      const foreign = await new Promise<number>((resolve) =>
        http.get(`${base}/link`, { headers: { host: 'rebound.example' } }, (res) => (res.resume(), resolve(res.statusCode ?? 0))),
      );
      expect(foreign).toBe(403);
      expect((await fetch(`${base}/dev/simulate`, { method: 'POST', body: '{}' })).status).toBe(404);
    } finally {
      server.close();
    }
  });
});

describe('answering anyone (BOT_ALLOWED_SENDERS=*)', () => {
  const open = (m: WAMessage, self: { pn?: string; lid?: string } = { pn: `${ME}:7@s.whatsapp.net`, lid: '998877665544332@lid' }) =>
    readInbound(m, { self, allowed: 'anyone', nowS: NOW_S });

  it('answers any direct chat, including one WhatsApp shows only by its LID', () => {
    const other = open(wa('1000 t rice from Mundra to Rotterdam', { chat: pn(OTHER) }));
    expect(other.ok && other.incoming.from).toBe(OTHER);
    const hidden = open(wa('hello', { chat: '123456789012345@lid' }));
    expect(hidden.ok && hidden).toMatchObject({ chat: '123456789012345@lid', incoming: { from: '123456789012345' } });
  });

  it('still never answers groups, status, broadcasts or channels, or your own messages to someone else', () => {
    expect(open(wa('hi', { chat: '120363000000000000@g.us' }))).toEqual({ ok: false, skip: 'not_direct' });
    expect(open(wa('hi', { chat: 'status@broadcast' }))).toEqual({ ok: false, skip: 'not_direct' });
    expect(open(wa('hi', { chat: '120363000000000001@newsletter' }))).toEqual({ ok: false, skip: 'not_direct' });
    expect(open(wa('see you at 8', { chat: pn(OTHER), fromMe: true }))).toEqual({ ok: false, skip: 'own_message' });
    expect(open(wa('hello', { chat: '998877665544332@lid', fromMe: true })).ok).toBe(true);
  });

  it('steps out of a chat for 30 minutes after you write in it yourself, then answers again', async () => {
    let now = NOW_S * 1000;
    const t = new BaileysTransport({ allowed: 'anyone', minGapMs: 0, now: () => now });
    const { sock, calls } = fakeSocket({ id: `${ME}:7@s.whatsapp.net` });
    t.attach(sock);
    const nowS = () => Math.floor(now / 1000);
    expect(t.accept(wa('are you free?', { chat: '123456789012345@lid', alt: pn(OTHER), ts: nowS() }), nowS()).ok).toBe(true);
    // You answer them yourself, from your phone (seen by the bot under either of the chat's ids).
    expect(t.accept(wa('yes, calling you', { chat: pn(OTHER), fromMe: true, ts: nowS() }), nowS())).toEqual({ ok: false, skip: 'own_message' });
    expect(t.accept(wa('ok!', { chat: '123456789012345@lid', alt: pn(OTHER), ts: nowS() }), nowS())).toEqual({ ok: false, skip: 'paused' });
    // Other chats are not affected, and its own replies never pause anything.
    expect(t.accept(wa('hi', { chat: pn('919800000077'), ts: nowS() }), nowS()).ok).toBe(true);
    await t.send('919800000077', { type: 'text', text: 'Hello!' });
    expect(t.accept(wa('Hello!', { chat: pn('919800000077'), fromMe: true, id: calls[0].messageId, ts: nowS() }), nowS())).toEqual({ ok: false, skip: 'own_message' });
    expect(t.accept(wa('more', { chat: pn('919800000077'), ts: nowS() }), nowS()).ok).toBe(true);
    now += PAUSE_AFTER_YOU_WRITE_MS + 1_000;
    expect(t.accept(wa('500 t steel pipes from Pune to Hamburg', { chat: pn(OTHER), ts: nowS() }), nowS()).ok).toBe(true);
  });

  it('sends only to chats that wrote to it', async () => {
    const t = new BaileysTransport({ allowed: 'anyone', minGapMs: 0 });
    const { sock, calls } = fakeSocket();
    t.attach(sock);
    await expect(t.send(OTHER, { type: 'text', text: 'hi' })).rejects.toThrow('no_open_chat_for_recipient');
    t.accept(wa('hello', { chat: pn(OTHER) }), NOW_S);
    await t.send(OTHER, { type: 'text', text: 'hi' });
    expect(calls.map((c) => c.jid)).toEqual([pn(OTHER)]);
    expect(t.allowedCount).toBe('anyone');
  });

  it('is turned on only by * or "anyone", never by an empty value', () => {
    expect(readAllowedSenders('*')).toBe('anyone');
    expect(readAllowedSenders(' Anyone ')).toBe('anyone');
    expect(readAllowedSenders('919800000001, *')).toBe('anyone');
    expect(readAllowedSenders('')).toEqual([]);
    expect(readAllowedSenders('919800000001')).toEqual(['919800000001']);
    expect(readConfig({ BOT_ALLOWED_SENDERS: '*' } as NodeJS.ProcessEnv, 'baileys').allowedSenders).toBe('anyone');
  });

  it('the /link page says it answers anyone', async () => {
    expect(await linkPage({ state: 'open', account: '••••0001', since: 0 }, 'anyone')).toContain('answers anyone who messages this number');
  });
});
