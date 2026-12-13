/**
 * WhatsApp through Baileys: the bot runs as a linked device on a WhatsApp account (the way
 * WhatsApp Web does), so it needs no Meta app, no webhook and no public URL.
 *
 * Unofficial. Baileys is not made or endorsed by WhatsApp, and automating an account this way
 * is against WhatsApp's terms: numbers can be banned. Use it for testing, at low volume, on a
 * number you can afford to lose. The Cloud API transport is the production path.
 *
 * A linked device sees every chat on the account, so this transport answers only
 * - direct chats: never groups, status, broadcasts or channels;
 * - numbers in BOT_ALLOWED_SENDERS, or anyone who writes to the account when it is "*";
 * - for the account's own number, only its "Message yourself" chat, never your own
 *   messages in any other chat;
 * - and not in a chat where you have just written yourself: the bot steps aside there for
 *   PAUSE_AFTER_YOU_WRITE_MS, so it never talks over your own conversations.
 * It sends only to a chat that has just written to it, paces its sends, and registers every
 * reply's id before sending it, so its own replies are never read back as new messages.
 */
import fs from 'node:fs';

import makeWASocket, {
  areJidsSameUser,
  Browsers,
  DisconnectReason,
  generateMessageIDV2,
  getContentType,
  isJidBroadcast,
  isJidGroup,
  isJidNewsletter,
  isLidUser,
  isPnUser,
  jidDecode,
  normalizeMessageContent,
  proto,
  // Renamed: a Baileys function, not a React hook (the "use" prefix trips the hooks lint rule).
  useMultiFileAuthState as loadAuthState,
  type AnyMessageContent,
  type WAMessage,
  type WAMessageContent,
} from 'baileys';

import { mask, type Logger } from '../log';
import { ANSWER_HINT, type Incoming, type Reply, type Source } from '../types';
import { CMD_PREFIX } from './cloudApi';
import type { Transport } from './types';

/** Messages older than this are not answered (a backlog delivered after the bot was offline). */
export const MAX_AGE_S = 10 * 60;
/**
 * History sync. The first sync after linking carries the phone-number ↔ LID mappings WhatsApp now
 * addresses chats with, and Baileys needs them (switching all sync off makes sessions fail). Keep that
 * bootstrap, contact names and the non-blocking data; skip recent and full message history, statuses
 * and on-demand fetches. The bot never listens to the history event, so nothing in it is read or kept.
 */
const SYNC_TYPES = proto.HistorySync.HistorySyncType;
const KEEP_SYNC: ReadonlySet<number> = new Set([SYNC_TYPES.INITIAL_BOOTSTRAP, SYNC_TYPES.PUSH_NAME, SYNC_TYPES.NON_BLOCKING_DATA]);
export const shouldSyncHistory = ({ syncType }: { syncType?: number | null }) => syncType != null && KEEP_SYNC.has(syncType);

/** After you write in a chat yourself, the bot stays out of that chat for this long. */
export const PAUSE_AFTER_YOU_WRITE_MS = 30 * 60_000;

/** Who the bot answers: a set of numbers (digits, with country code), or anyone who writes to the account. */
export type Allowed = ReadonlySet<string> | 'anyone';

/** The least time between two sends, so replies arrive in order and the account does not look like a burst sender. */
export const MIN_GAP_MS = 700;

export type SkipReason = 'no_chat' | 'not_direct' | 'own_message' | 'no_number' | 'not_allowed' | 'paused' | 'stale' | 'no_content' | 'unsupported';
export type Inbound = { ok: true; incoming: Incoming; chat: string } | { ok: false; skip: SkipReason };

/** The linked account: its phone-number JID and, on newer accounts, its LID. */
export interface SelfIds {
  pn?: string;
  lid?: string;
}

/** "919800000001:12@s.whatsapp.net" → "919800000001"; anything that is not a phone-number JID → undefined. */
export function phoneOf(jid: string | null | undefined): string | undefined {
  if (!jid || !isPnUser(jid)) return undefined;
  const user = jidDecode(jid)?.user;
  return user && /^\d{6,15}$/.test(user) ? user : undefined;
}

function toSeconds(ts: WAMessage['messageTimestamp']): number | undefined {
  if (ts == null) return undefined;
  if (typeof ts === 'number') return ts;
  const n = typeof (ts as { toNumber?: () => number }).toNumber === 'function' ? (ts as { toNumber(): number }).toNumber() : Number(ts);
  return Number.isFinite(n) ? n : undefined;
}

function readContent(c: WAMessageContent): { text: string; source: Source } | null {
  const text = c.conversation ?? c.extendedTextMessage?.text;
  if (typeof text === 'string') return { text, source: 'text' };
  if (c.audioMessage) return { text: '', source: 'voice' };
  const doc = c.documentMessage ?? c.documentWithCaptionMessage?.message?.documentMessage;
  if (doc || c.imageMessage || c.videoMessage) return { text: doc?.caption ?? c.imageMessage?.caption ?? c.videoMessage?.caption ?? '', source: 'document' };
  // Reactions, edits, deletions, polls, stickers, contacts, locations: not answered.
  return null;
}

/**
 * Decides whether one received message is for the bot, and if so turns it into an Incoming.
 * Pure, so every rule above is tested without a WhatsApp connection.
 */
export function readInbound(msg: WAMessage, ctx: { self: SelfIds; allowed: Allowed; nowS: number; ownIds?: ReadonlySet<string> }): Inbound {
  const skip = (reason: SkipReason): Inbound => ({ ok: false, skip: reason });
  const key = msg.key;
  const chat = key.remoteJid ?? '';
  if (!chat) return skip('no_chat');
  if (isJidGroup(chat) || isJidBroadcast(chat) || isJidNewsletter(chat)) return skip('not_direct');
  if (key.id && ctx.ownIds?.has(key.id)) return skip('own_message');

  let number: string | undefined;
  if (key.fromMe) {
    // Your own message counts only in the "Message yourself" chat; anywhere else it is you talking to someone.
    const isSelf = (j: string | null | undefined) => !!j && ((!!ctx.self.pn && areJidsSameUser(j, ctx.self.pn)) || (!!ctx.self.lid && areJidsSameUser(j, ctx.self.lid)));
    if (!isSelf(chat) && !isSelf(key.remoteJidAlt)) return skip('own_message');
    number = phoneOf(ctx.self.pn);
  } else {
    number = phoneOf(isPnUser(chat) ? chat : key.remoteJidAlt);
    // Open to anyone: a chat WhatsApp shows only by its LID (the number hidden) is still answered, keyed by that LID.
    if (!number && ctx.allowed === 'anyone' && isLidUser(chat)) number = jidDecode(chat)?.user;
  }
  if (!number) return skip('no_number');
  if (ctx.allowed !== 'anyone' && !ctx.allowed.has(number)) return skip('not_allowed');

  const ts = toSeconds(msg.messageTimestamp);
  if (ts !== undefined && ctx.nowS - ts > MAX_AGE_S) return skip('stale');
  if (msg.messageStubType) return skip('no_content');
  const content = normalizeMessageContent(msg.message);
  if (!content) return skip('no_content');
  const read = readContent(content);
  if (!read) return skip('unsupported');
  return { ok: true, chat, incoming: { from: number, text: read.text, source: read.source, id: key.id ?? undefined } };
}

/**
 * WhatsApp no longer shows buttons or lists sent from a linked device, so a question becomes
 * plain text with numbered options. The pipeline reads "1", "2"… as the matching option.
 */
export function toPlainText(r: Exclude<Reply, { type: 'document' }>): string {
  if (r.type === 'text') return r.text;
  const full = (id: string, title: string) => (id.startsWith(CMD_PREFIX) ? id.slice(CMD_PREFIX.length) : title);
  const body = r.text.replace(ANSWER_HINT.tap, ANSWER_HINT.number);
  const options =
    r.type === 'buttons'
      ? r.buttons.map((b, i) => `${i + 1}. ${full(b.id, b.title)}`)
      : r.rows.map((x, i) => `${i + 1}. ${full(x.id, x.title)}${x.description ? ` · ${x.description}` : ''}`);
  return `${body}\n\n${options.join('\n')}`;
}

/** The part of a Baileys socket the transport uses, so tests can pass a fake. */
export interface WaSocketLike {
  readonly user?: { id: string; lid?: string } | undefined;
  sendMessage(jid: string, content: AnyMessageContent, options?: { messageId?: string }): Promise<unknown>;
}

export class BaileysTransport implements Transport {
  readonly name = 'baileys' as const;
  /** Ids of messages this bot sent: never read back as new messages. Bounded. */
  readonly ownIds = new Set<string>();
  private sock: WaSocketLike | null = null;
  /** Where to answer each sender: the chat it last wrote from (a phone-number or LID chat). */
  private readonly chats = new Map<string, string>();
  /** Chats you wrote in yourself (by the JID's user part), and until when the bot stays out of them. */
  private readonly paused = new Map<string, number>();
  private readonly pauseMs: number;
  private lastSendAt = 0;
  private readonly minGapMs: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private readonly opts: { allowed: Allowed; minGapMs?: number; pauseMs?: number; now?: () => number; sleep?: (ms: number) => Promise<void> }) {
    this.minGapMs = opts.minGapMs ?? MIN_GAP_MS;
    this.pauseMs = opts.pauseMs ?? PAUSE_AFTER_YOU_WRITE_MS;
    this.now = opts.now ?? Date.now;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  /** How many numbers it answers, or "anyone". */
  get allowedCount(): number | 'anyone' {
    return this.opts.allowed === 'anyone' ? 'anyone' : this.opts.allowed.size;
  }

  get connected() {
    return !!this.sock;
  }

  attach(sock: WaSocketLike | null) {
    this.sock = sock;
  }

  /** Reads one received message; remembers which chat to answer when it is for the bot. */
  accept(msg: WAMessage, nowS = Math.floor(this.now() / 1000)): Inbound {
    const u = this.sock?.user;
    const key = msg.key;
    const r = readInbound(msg, { self: { pn: u?.id, lid: u?.lid }, allowed: this.opts.allowed, nowS, ownIds: this.ownIds });
    const users = [key.remoteJid, key.remoteJidAlt].map((j) => (j ? jidDecode(j)?.user : undefined)).filter((x): x is string => !!x);
    if (!r.ok) {
      // You wrote in someone's chat yourself (not the bot, not your self chat): step aside there for a while.
      if (r.skip === 'own_message' && key.fromMe && !(key.id && this.ownIds.has(key.id)) && this.pauseMs > 0)
        for (const user of users) this.paused.set(user, this.now() + this.pauseMs);
      return r;
    }
    if (!key.fromMe && users.some((user) => (this.paused.get(user) ?? 0) > this.now())) return { ok: false, skip: 'paused' };
    this.chats.set(r.incoming.from, r.chat);
    return r;
  }

  async send(to: string, reply: Reply): Promise<void> {
    const sock = this.sock;
    if (!sock) throw new Error('whatsapp_not_connected');
    const chat = this.chats.get(to);
    // Only a chat that wrote to the bot and passed the rules above. Nothing else can be messaged.
    if (!chat || (this.opts.allowed !== 'anyone' && !this.opts.allowed.has(to))) throw new Error('no_open_chat_for_recipient');
    const wait = this.lastSendAt + this.minGapMs - this.now();
    if (wait > 0) await this.sleep(wait);
    const content: AnyMessageContent =
      reply.type === 'document' ? { document: Buffer.from(reply.bytes), mimetype: reply.mime, fileName: reply.filename, caption: reply.caption } : { text: toPlainText(reply) };
    const messageId = generateMessageIDV2(sock.user?.id);
    this.ownIds.add(messageId);
    if (this.ownIds.size > 500) this.ownIds.delete(this.ownIds.values().next().value!);
    try {
      await sock.sendMessage(chat, content, { messageId });
    } finally {
      this.lastSendAt = this.now();
    }
  }
}

export type LinkState = 'starting' | 'qr' | 'open' | 'reconnecting' | 'replaced' | 'stopped';
export interface LinkStatus {
  state: LinkState;
  /** The current QR text while waiting for a scan. Shown on the local /link page only, never logged. */
  qr?: string;
  /** The linked account, masked. */
  account?: string;
  since: number;
}
export interface BaileysLink {
  status(): LinkStatus;
  stop(): Promise<void>;
}

/**
 * Baileys' own log lines, reduced to their message (and an error's message), with long digit
 * runs (phone numbers) masked. Pino-style calls pass either (obj, msg) or just (msg).
 */
function baileysLogger(log: Logger) {
  const clean = (s?: string) => (s ? s.replace(/\d{7,}/g, (d) => mask(d)).replace(/\s+/g, ' ').slice(0, 160) : undefined);
  const text = (obj: unknown, msg?: string) => {
    if (typeof obj === 'string') return { msg: clean(obj) };
    const o = obj as { err?: { message?: string }; error?: { message?: string }; msg?: string } | undefined;
    return { msg: clean(msg ?? o?.msg), err: clean(o?.err?.message ?? o?.error?.message) };
  };
  const logger = {
    level: 'warn',
    child: () => logger,
    trace: () => {},
    debug: () => {},
    info: () => {},
    warn: (obj: unknown, msg?: string) => log.warn('baileys', text(obj, msg)),
    error: (obj: unknown, msg?: string) => log.error('baileys', text(obj, msg)),
  };
  return logger;
}

/** The kind of a JID without who it is: "s.whatsapp.net", "lid", "g.us"… */
const serverOf = (jid: string | null | undefined) => (jid ? (jid.split('@')[1] ?? '?') : 'none');

const statusCode = (e: unknown) => (e as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;

/**
 * Connects to WhatsApp as a linked device and keeps the connection up. Received messages that
 * pass `readInbound` go to `onIncoming` (the dispatcher). The session lives in `authDir`.
 */
export async function connectBaileys(deps: {
  transport: BaileysTransport;
  authDir: string;
  onIncoming: (m: Incoming) => void;
  log: Logger;
  /** Log the shape of every received message and event batch (never numbers or text). For diagnosing a link. */
  debug?: boolean;
}): Promise<BaileysLink> {
  const { transport, authDir, onIncoming, log, debug } = deps;
  let status: LinkStatus = { state: 'starting', since: Date.now() };
  const set = (s: Omit<LinkStatus, 'since'>) => (status = { ...s, since: Date.now() });
  let stopped = false;
  let attempt = 0;
  let current: ReturnType<typeof makeWASocket> | null = null;

  const open = async (): Promise<void> => {
    if (stopped) return;
    const { state, saveCreds } = await loadAuthState(authDir);
    const sock = makeWASocket({
      auth: state,
      logger: baileysLogger(log),
      browser: Browsers.windows('Chrome'),
      // Keep your phone's notifications on, and take only the history sync Baileys needs (see KEEP_SYNC).
      markOnlineOnConnect: false,
      syncFullHistory: false,
      shouldSyncHistoryMessage: shouldSyncHistory,
      emitOwnEvents: false,
      generateHighQualityLinkPreview: false,
      shouldIgnoreJid: (jid) => !!(isJidGroup(jid) || isJidBroadcast(jid) || isJidNewsletter(jid)),
    });
    current = sock;
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', (u) => {
      if (u.qr) {
        set({ state: 'qr', qr: u.qr });
        log.info('baileys_waiting_for_scan', { page: '/link' });
      }
      if (u.connection === 'open') {
        attempt = 0;
        transport.attach(sock);
        const account = mask(phoneOf(sock.user?.id) ?? '');
        set({ state: 'open', account });
        log.info('baileys_linked', { account, allowed: transport.allowedCount, hasLid: !!sock.user?.lid });
      }
      if (u.connection === 'close') {
        if (current === sock) transport.attach(null);
        if (stopped) return;
        const code = statusCode(u.lastDisconnect?.error);
        if (code === DisconnectReason.connectionReplaced) {
          set({ state: 'replaced' });
          log.warn('baileys_replaced', { note: 'another copy of the bot is using this link; stop it, then restart this one' });
          return;
        }
        if (code === DisconnectReason.loggedOut) {
          // Unlinked from the phone: the saved session is dead. Start a new one, which shows a new QR.
          log.warn('baileys_logged_out', { note: 'session cleared; scan the new QR at /link to link again' });
          fs.rmSync(authDir, { recursive: true, force: true });
        }
        const delay = code === DisconnectReason.restartRequired || code === DisconnectReason.loggedOut ? 500 : Math.min(60_000, 2_000 * 2 ** attempt++);
        set({ state: 'reconnecting' });
        log.info('baileys_reconnecting', { code: code ?? 'none', delayMs: delay });
        setTimeout(() => void open().catch((e) => log.error('baileys_connect_failed', { error: e instanceof Error ? e.name : 'unknown' })), delay);
      }
    });
    if (debug) sock.ev.process((events) => log.info('baileys_events', { names: Object.keys(events).join(',') }));
    sock.ev.on('messages.upsert', ({ messages, type }) => {
      if (debug)
        for (const m of messages) {
          const k = m.key;
          const self = (j: string | null | undefined) => (!j ? 'no' : sock.user?.id && areJidsSameUser(j, sock.user.id) ? 'pn' : sock.user?.lid && areJidsSameUser(j, sock.user.lid) ? 'lid' : 'no');
          const r = readInbound(m, { self: { pn: sock.user?.id, lid: sock.user?.lid }, allowed: new Set(), nowS: Math.floor(Date.now() / 1000) });
          log.info('baileys_inbound', {
            upsert: type,
            chat: serverOf(k.remoteJid),
            alt: serverOf(k.remoteJidAlt),
            fromMe: !!k.fromMe,
            selfChat: self(k.remoteJid) !== 'no' ? self(k.remoteJid) : self(k.remoteJidAlt),
            content: getContentType(normalizeMessageContent(m.message)) ?? 'none',
            stub: m.messageStubType ?? 0,
            ageS: Math.floor(Date.now() / 1000) - Number(m.messageTimestamp ?? 0),
            // With an empty allowlist, "not_allowed" here means it would pass every other rule.
            rules: r.ok ? 'pass' : r.skip,
          });
        }
      if (type !== 'notify' && type !== 'append') return;
      for (const m of messages) {
        const r = transport.accept(m);
        if (r.ok) onIncoming(r.incoming);
        // Never log who: a skipped message may be from any of the account's contacts.
        else if (r.skip !== 'not_direct' && r.skip !== 'own_message' && r.skip !== 'unsupported') log.info('baileys_skipped', { reason: r.skip });
      }
    });
  };

  await open();
  return {
    status: () => status,
    stop: async () => {
      stopped = true;
      transport.attach(null);
      set({ state: 'stopped' });
      await current?.end(undefined);
    },
  };
}
