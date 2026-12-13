/**
 * The bot's HTTP server: GET /healthz always; GET/POST /webhook on the Cloud API
 * transport; POST /dev/simulate on the mock transport outside production.
 */
import http from 'node:http';

import type { BotConfig } from './config';
import type { Dispatcher } from './dispatch';
import type { Logger } from './log';
import { readRaw, webhookRoute } from './transport/cloudApi';
import { renderReply, type MockTransport } from './transport/mock';
import type { Transport } from './transport/types';
import type { Source } from './types';

const SOURCES: Source[] = ['text', 'button', 'voice', 'document'];

export function createServer(deps: { config: BotConfig; dispatcher: Dispatcher; transport: Transport; log: Logger }) {
  const { config, dispatcher, transport, log } = deps;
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
      if (url.pathname === '/healthz') return json(res, 200, { ok: true, transport: transport.name, uptimeS: Math.round((Date.now() - startedAt) / 1000) });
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
