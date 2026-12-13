/**
 * The bot's HTTP server: GET /healthz always; GET/POST /webhook on the Cloud API
 * transport; POST /dev/simulate on the mock transport outside production; GET /link on
 * the Baileys transport (the QR to link the bot, served to localhost only).
 */
import http from 'node:http';

import QRCode from 'qrcode';

import type { BotConfig } from './config';
import type { Dispatcher } from './dispatch';
import type { Logger } from './log';
import type { BaileysLink, LinkStatus } from './transport/baileys';
import { readRaw, webhookRoute } from './transport/cloudApi';
import { renderReply, type MockTransport } from './transport/mock';
import type { Transport } from './transport/types';
import type { Source } from './types';

const SOURCES: Source[] = ['text', 'button', 'voice', 'document'];

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
/** The Host header names this machine: a page elsewhere cannot reach /link by pointing its own name at 127.0.0.1. */
export const isLocalHost = (host: string | undefined) => LOCAL_HOSTS.has((host ?? '').replace(/:\d+$/, '').toLowerCase());

/** The /link page: the QR while waiting for a scan, then which account is linked. Refreshes itself. */
export async function linkPage(s: LinkStatus, allowed: number | 'anyone'): Promise<string> {
  const qr = s.state === 'qr' && s.qr ? await QRCode.toString(s.qr, { type: 'svg', margin: 1, width: 296, errorCorrectionLevel: 'L' }) : '';
  const answers =
    allowed === 'anyone'
      ? 'It answers anyone who messages this number directly (BOT_ALLOWED_SENDERS=*). It ignores groups, status and broadcasts, and stays out of a chat for 30 minutes after you write in it yourself.'
      : `It answers ${allowed === 1 ? 'one number' : `${allowed} numbers`} (BOT_ALLOWED_SENDERS) and ignores every other chat, group and status.`;
  const body: Record<LinkStatus['state'], string> = {
    starting: '<p>Connecting to WhatsApp…</p>',
    reconnecting: '<p>Reconnecting to WhatsApp…</p>',
    qr: `<p>On the phone whose WhatsApp the bot should answer as: <b>Settings → Linked devices → Link a device</b>, then scan.</p>${qr}<p class="note">The code changes every 20 seconds or so; this page keeps up.</p>`,
    open: `<p class="ok">Linked as <b>${s.account ?? '••••'}</b>.</p><p>Send it a message from an allowed number. If the bot is linked to your own number, write in your <b>Message yourself</b> chat.</p>`,
    replaced: '<p class="warn">Another copy of the bot is using this link. Stop it, then restart this one.</p>',
    stopped: '<p>The bot has stopped.</p>',
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="${s.state === 'open' ? 15 : 3}"><title>Link the One Shipment bot</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:34rem;margin:2.5rem auto;padding:0 1rem;color:#1d2433}svg{display:block;margin:1rem 0;width:296px;height:296px}
.ok{color:#17803d}.warn{color:#b45309}.note,.fine{color:#5b6475;font-size:14px}</style></head><body>
<h1>Link the One Shipment bot</h1>${body[s.state]}<p class="fine">${answers}</p>
<p class="fine">Unofficial: this uses Baileys, not WhatsApp's own API. Keep it to testing. To unlink, remove the device under Linked devices on the phone.</p>
</body></html>`;
}

export function createServer(deps: { config: BotConfig; dispatcher: Dispatcher; transport: Transport; log: Logger; link?: BaileysLink; allowedCount?: number | 'anyone' }) {
  const { config, dispatcher, transport, log, link } = deps;
  const startedAt = Date.now();
  const webhook = transport.name === 'cloud' && config.whatsapp ? webhookRoute({ cfg: config.whatsapp, dispatcher, log }) : null;
  const simulate = transport.name === 'mock' && !config.production;

  const json = (res: http.ServerResponse, status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
  };

  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    try {
      if (url.pathname === '/healthz')
        return json(res, 200, { ok: true, transport: transport.name, uptimeS: Math.round((Date.now() - startedAt) / 1000), ...(link ? { link: link.status().state } : {}) });
      if (link && url.pathname === '/link') {
        if (!isLocalHost(req.headers.host)) return json(res, 403, { error: 'Open this page on the machine running the bot: http://127.0.0.1:' + config.port + '/link' });
        res.statusCode = 200;
        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.setHeader('cache-control', 'no-store');
        res.setHeader('x-frame-options', 'DENY');
        return res.end(await linkPage(link.status(), deps.allowedCount ?? 0));
      }
      if (webhook && (await webhook(req, res, url))) return;
      if (simulate && url.pathname === '/dev/simulate') {
        if (req.method !== 'POST') return json(res, 405, { error: 'POST only' });
        const raw = await readRaw(req, 64_000);
        let body: { from?: string; text?: string; id?: string; source?: Source } = {};
        try {
          body = JSON.parse(raw?.toString('utf8') ?? '{}');
        } catch {
          return json(res, 400, { error: 'Send JSON: { "from": "...", "text": "..." }' });
        }
        if (typeof body.text !== 'string') return json(res, 400, { error: 'text is required' });
        const from = String(body.from ?? 'dev-simulator');
        const mock = transport as MockTransport;
        const before = mock.sent.length;
        const accepted = dispatcher.receive({ from, text: body.text, id: body.id, source: SOURCES.includes(body.source as Source) ? (body.source as Source) : 'text' });
        if (url.searchParams.get('wait') === '1') await dispatcher.idle();
        const replies = mock.sent.slice(before).filter((s) => s.to === from).map((s) => ({ type: s.reply.type, text: renderReply(s.reply), file: s.file }));
        return json(res, 200, { accepted, replies });
      }
      json(res, 404, { error: 'Not found' });
    } catch (e) {
      log.error('http_error', { path: url.pathname, error: e instanceof Error ? e.name : 'unknown' });
      if (!res.headersSent) json(res, 500, { error: 'Internal error' });
    }
  });
}
