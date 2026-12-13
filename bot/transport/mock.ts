/**
 * The mock transport: development only. Nothing leaves this machine.
 *
 * Every incoming and outgoing message is appended to bot/out/transcript.md, and every
 * PDF is written to bot/out/. Tests read `sent` instead. PDFs left in bot/out are swept
 * after 24 hours, the same rule as the live bot.
 */
import fs from 'node:fs';
import path from 'node:path';

import type { Incoming, Reply } from '../types';
import type { Transport } from './types';

export interface SentMessage {
  to: string;
  reply: Reply;
  /** Where a document was written, when it was. */
  file?: string;
}

export interface MockOptions {
  outDir?: string | null;
  /** Print each message to the console as it goes out (the CLI). */
  echo?: (line: string) => void;
}

export function renderReply(r: Reply): string {
  switch (r.type) {
    case 'text':
      return r.text;
    case 'buttons':
      return `${r.text}\n${r.buttons.map((b) => `[ ${b.title} ]`).join('  ')}`;
    case 'list':
      return `${r.text}\n[ ${r.button} ▾ ]\n${r.rows.map((x, i) => `  ${i + 1}. ${x.title}${x.description ? ` · ${x.description}` : ''}`).join('\n')}`;
    case 'document':
      return `📄 ${r.filename} (${Math.round(r.bytes.length / 1024)} KB)\n${r.caption}`;
  }
}

export class MockTransport implements Transport {
  readonly name = 'mock' as const;
  readonly sent: SentMessage[] = [];
  readonly inbox: Incoming[] = [];
  private transcript: string | null;

  constructor(private opts: MockOptions = {}) {
    this.transcript = opts.outDir ? path.join(opts.outDir, 'transcript.md') : null;
    if (opts.outDir) fs.mkdirSync(opts.outDir, { recursive: true });
  }

  received(msg: Incoming): void {
    this.inbox.push(msg);
    this.append(`**${msg.from} → bot** (${msg.source})\n\n${quote(msg.text)}`);
  }

  async send(to: string, reply: Reply): Promise<void> {
    let file: string | undefined;
    if (reply.type === 'document' && this.opts.outDir) {
      file = path.join(this.opts.outDir, reply.filename);
      fs.writeFileSync(file, reply.bytes);
    }
    this.sent.push({ to, reply, file });
    const shown = renderReply(reply);
    this.append(`**bot → ${to}** (${reply.type})\n\n${quote(shown)}`);
    this.opts.echo?.(shown);
  }

  /** Everything sent to one recipient, as plain text. */
  textsTo(to: string): string[] {
    return this.sent.filter((s) => s.to === to).map((s) => renderReply(s.reply));
  }

  clear(): void {
    this.sent.length = 0;
    this.inbox.length = 0;
  }

  private append(block: string) {
    if (!this.transcript) return;
    fs.appendFileSync(this.transcript, `${block}\n\n`, 'utf8');
  }
}

const quote = (s: string) =>
  s
    .split('\n')
    .map((l) => `> ${l}`)
    .join('\n');

/** Delete PDFs older than a day from a folder. Returns how many were removed. */
export function sweepOldPdfs(dir: string, maxAgeMs = 24 * 3_600_000, now = Date.now()): number {
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.toLowerCase().endsWith('.pdf')) continue;
    const p = path.join(dir, f);
    try {
      if (now - fs.statSync(p).mtimeMs > maxAgeMs) {
        fs.unlinkSync(p);
        n++;
      }
    } catch {
      /* already gone */
    }
  }
  return n;
}
