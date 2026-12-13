/**
 * Entry point.
 *
 *   npm run bot:dev     mock transport: a local CLI (type messages) plus POST /dev/simulate
 *   npm run bot:start   WhatsApp Cloud API webhook (falls back to the mock without the WhatsApp values)
 *   npm run bot:baileys WhatsApp through Baileys, as a linked device (unofficial; testing only).
 *                       Needs BOT_ALLOWED_SENDERS (numbers, or * for anyone); link it at http://127.0.0.1:8787/link
 *
 * Loads .env from the repo root. Nothing here prints a key: only which values are missing.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

import { createClaudeHelpers, NO_CLAUDE } from './claude';
import { missingWhatsAppKeys, readConfig, REPO_DIR } from './config';
import { createDispatcher } from './dispatch';
import { Dedupe, RateLimiter } from './limits';
import { createLogger } from './log';
import { createPipeline } from './pipeline';
import { createServer } from './server';
import { MemoryStateStore } from './state';
import { BaileysTransport, connectBaileys, type BaileysLink } from './transport/baileys';
import { CloudApiTransport } from './transport/cloudApi';
import { MockTransport, sweepOldPdfs } from './transport/mock';
import type { Transport } from './transport/types';

// UTF-8 output everywhere (the playbook's Windows lesson): Hindi, ₹ and emoji must never kill a job.
process.stdout.setDefaultEncoding?.('utf8');
process.stderr.setDefaultEncoding?.('utf8');

const envFile = path.join(REPO_DIR, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const args = new Set(process.argv.slice(2));
const fromEnv = process.env.BOT_TRANSPORT === 'cloud' || process.env.BOT_TRANSPORT === 'baileys' ? process.env.BOT_TRANSPORT : 'mock';
const want = args.has('--baileys') ? 'baileys' : args.has('--cloud') ? 'cloud' : args.has('--mock') ? 'mock' : fromEnv;
const config = readConfig(process.env, want);
const log = createLogger({ production: config.production });

if (config.transport === 'baileys' && config.allowedSenders !== 'anyone' && !config.allowedSenders.length) {
  // A linked device sees every chat on the account: answering everyone must be asked for (BOT_ALLOWED_SENDERS=*), never a default.
  log.error('baileys_needs_allowed_senders', { fix: 'set BOT_ALLOWED_SENDERS in .env: numbers with country code, comma-separated, or * for anyone' });
  process.exit(1);
}
if (config.transport === 'baileys' && config.allowedSenders === 'anyone')
  log.warn('baileys_answers_anyone', { note: 'anyone who messages this account directly gets bot replies; groups, status and chats you are writing in are left alone' });

if (want === 'cloud' && config.transport === 'mock') log.warn('whatsapp_values_missing_running_mock', { missing: missingWhatsAppKeys().join(',') });
if (config.transport === 'cloud' && !process.env.APP_URL) log.warn('app_url_missing', { using: config.appUrl });

const mockEcho = args.has('--cli') ? (text: string) => console.log(`\n${text.split('\n').map((l) => `  bot │ ${l}`).join('\n')}`) : undefined;
const transport: Transport =
  config.transport === 'baileys'
    ? new BaileysTransport({ allowed: config.allowedSenders === 'anyone' ? 'anyone' : new Set(config.allowedSenders) })
    : config.transport === 'cloud' && config.whatsapp
      ? new CloudApiTransport(config.whatsapp)
      : new MockTransport({ outDir: config.outDir, echo: mockEcho });

const runLog = args.has('--cli') ? createLogger({ production: true, quiet: true }) : log;
// Claude is optional: without ANTHROPIC_API_KEY or an `ant auth login` profile the calls fail fast,
// switch themselves off for ten minutes, and the rules carry on alone. BOT_CLAUDE=off skips them entirely.
const hasClaudeKey = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
if (config.claude && !hasClaudeKey) log.info('claude_key_not_in_env', { note: 'trying an ant auth login profile; rules-only if none' });
const store = new MemoryStateStore();
setInterval(() => store.sweep(), 5 * 60_000).unref();
const pipeline = createPipeline({ store, claude: config.claude ? createClaudeHelpers() : NO_CLAUDE, appUrl: config.appUrl, limiter: new RateLimiter(), log: runLog });
const dispatcher = createDispatcher({ pipeline, transport, dedupe: new Dedupe(), log: runLog });

if (transport.name === 'mock') {
  sweepOldPdfs(config.outDir);
  setInterval(() => sweepOldPdfs(config.outDir), 3_600_000).unref();
}

let link: BaileysLink | undefined;
if (transport instanceof BaileysTransport) link = await connectBaileys({ transport, authDir: config.baileysAuthDir, onIncoming: (m) => dispatcher.receive(m), log, debug: process.env.BOT_DEBUG_INBOUND === '1' });

const host = process.env.BOT_HOST || (transport.name === 'cloud' ? '0.0.0.0' : '127.0.0.1');
const answers = config.allowedSenders === 'anyone' ? 'anyone' : config.allowedSenders.length;
const server = createServer({ config, dispatcher, transport, log, link, allowedCount: answers });

async function shutdown(code = 0) {
  server.close();
  await link?.stop();
  await dispatcher.idle();
  process.exit(code);
}
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());

if (args.has('--cli') && !process.stdin.isTTY) {
  // Script mode: one message per line from stdin, in order, then exit. "@from <number>" switches the (synthetic) sender.
  let from = process.env.BOT_MOCK_FROM || '919800000001';
  const lines = fs.readFileSync(0, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    if (!line.trim() || line.startsWith('#')) continue;
    const sender = /^@from\s+(\S+)/.exec(line);
    if (sender) {
      from = sender[1];
      console.log(`\n── sender ${from} ──`);
      continue;
    }
    console.log(`\nyou │ ${line}`);
    dispatcher.receive({ from, text: line, source: 'text' });
    await dispatcher.idle();
  }
  process.exit(0);
}

server.listen(config.port, host, () => {
  log.info('listening', { transport: transport.name, host, port: config.port, claude: config.claude, production: config.production });
  if (transport.name === 'mock') log.info('mock_output', { dir: path.relative(REPO_DIR, config.outDir) });
  if (link) log.info('link_page', { url: `http://127.0.0.1:${config.port}/link`, allowed: answers });
});

if (args.has('--cli')) {
  const from = process.env.BOT_MOCK_FROM || '919800000001';
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: 'you │ ' });
  console.log('Mock WhatsApp chat. Type a message, or "exit". Transcript and PDFs go to bot/out/.');
  rl.prompt();
  rl.on('line', async (line) => {
    if (line.trim() === 'exit') return shutdown();
    if (line.trim()) {
      dispatcher.receive({ from, text: line, source: 'text' });
      await dispatcher.idle();
    }
    rl.prompt();
  });
  rl.on('close', () => void shutdown());
}
