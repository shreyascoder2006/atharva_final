/**
 * The whole pipeline through the mock transport and the real dispatcher: what a sender
 * would see on their phone, message by message.
 */
import { describe, expect, it } from 'vitest';

import { buildScript } from '../../src/autopilot/script';
import type { ShipmentIntent } from '../../src/autopilot/types';
import { PROVIDER_BY_ID } from '../../src/data/providers';
import { intentOf } from '../brief';
import type { ClaudeHelpers } from '../claude';
import { APOLOGY, createDispatcher } from '../dispatch';
import { Dedupe, RateLimiter } from '../limits';
import { silentLogger } from '../log';
import { ACK, createPipeline, GREETING, HELP, MAX_INPUT_CHARS, NO_REPORT, OFF_TOPIC, THANKS_REPLY, TRUNCATED, TYPED_ONLY } from '../pipeline';
import { MemoryStateStore } from '../state';
import { MockTransport } from '../transport/mock';
import { LIMITS, type Incoming, type Reply } from '../types';

const APP = 'https://app.oneshipment.example';
const EXAMPLE = '1000 t defence equipment from Pune to Le Havre by sea, need a warehouse near the factory';

function rig(opts: { claude?: Partial<ClaudeHelpers>; now?: () => number } = {}) {
  let t = 1_700_000_000_000;
  const now = opts.now ?? (() => t);
  const store = new MemoryStateStore(30 * 60_000, now);
  const claude: ClaudeHelpers = { parse: async () => null, classify: async () => null, ...opts.claude };
  const pipeline = createPipeline({ store, claude, appUrl: APP, now, limiter: new RateLimiter(now) });
  const transport = new MockTransport({ outDir: null });
  const dispatcher = createDispatcher({ pipeline, transport, dedupe: new Dedupe(), log: silentLogger });
  let n = 0;
  const say = async (from: string, text: string, extra: Partial<Incoming> = {}) => {
    const before = transport.sent.length;
    dispatcher.receive({ from, text, source: 'text', id: `wamid.${++n}`, ...extra });
    await dispatcher.idle();
    return transport.sent.slice(before).filter((s) => s.to === from).map((s) => s.reply);
  };
  return { say, transport, dispatcher, store, pipeline, advance: (ms: number) => (t += ms) };
}

const texts = (rs: Reply[]) => rs.filter((r): r is Extract<Reply, { type: 'text' }> => r.type === 'text').map((r) => r.text);
const docs = (rs: Reply[]) => rs.filter((r): r is Extract<Reply, { type: 'document' }> => r.type === 'document');

/** Answer every question the bot asks with its first chip (or a typed value), until the report arrives. */
async function converse(say: (t: string) => Promise<Reply[]>, first: string, typed: Record<string, string> = {}) {
  let replies = await say(first);
  const all = [...replies];
  for (let i = 0; i < 10 && !docs(replies).length; i++) {
    const q = replies.at(-1)!;
    const body = q.type === 'text' || q.type === 'buttons' || q.type === 'list' ? q.text : '';
    const key = Object.keys(typed).find((k) => body.toLowerCase().includes(k));
    const answer = key ? typed[key] : q.type === 'buttons' ? q.buttons[0].title : q.type === 'list' ? q.rows[0].title : 'skip';
    replies = await say(answer);
    all.push(...replies);
  }
  return { all, last: replies };
}

describe('a full conversation', () => {
  it('acknowledges first, asks one question at a time, then sends the plan and the PDF', async () => {
    const { say } = rig();
    const from = '919800000101';
    const first = await say(from, EXAMPLE);
    expect(first[0]).toEqual({ type: 'text', text: ACK });
    // Four chips: a list message. Up to three: reply buttons.
    expect(first[1].type).toBe('list');
    expect((first[1] as Extract<Reply, { type: 'list' }>).text).toMatch(/^\*Question 1 of 4\*\nWhat kind of equipment is it\?/);

    const q2 = await say(from, 'Vehicles', { source: 'button' });
    expect(q2).toHaveLength(1);
    expect(q2[0].type).toBe('buttons');
    expect((q2[0] as Extract<Reply, { type: 'buttons' }>).buttons.map((b) => b.title)).toEqual(['Containerised', 'Out of gauge']);

    // Typed answers always work, buttons or not.
    const q3 = await say(from, 'yes it fits in containers');
    expect((q3[0] as Extract<Reply, { type: 'buttons' }>).text).toMatch(/explosives/);
    const q4 = await say(from, 'no');
    expect((q4[0] as Extract<Reply, { type: 'buttons' }>).text).toMatch(/Incoterm/);
    const report = await say(from, 'FOB, ready 15 Jan');

    expect(texts(report)[0]).toBe('Thanks, that is all I need. Building your report now.');
    const plan = texts(report).slice(1);
    expect(plan[0]).toMatch(/^\*Your shipment plan\* · OS-\d{4}\n1,000 t defence equipment · Pune → Le Havre · 50 × 20ft · sea/);
    expect(plan.join('\n')).toContain('⚠ *Before anyone moves:*');
    expect(plan.at(-1)).toMatch(/\*Next steps:\*.*\nFull report attached\. Partners are from the demo network \(fictional\)\. Compliance is guidance only; confirm with your licensed customs broker\.$/s);
    for (const t of plan) expect(t.length).toBeLessThanOrEqual(LIMITS.textChars);

    const [pdf] = docs(report);
    expect(pdf.filename).toMatch(/^OneShipment-OS-\d{4}\.pdf$/);
    const ref = pdf.filename.slice('OneShipment-'.length, -4);
    expect(pdf.caption).toBe(`Full report: partners, contacts, documents and compliance for ${ref}`);
    expect(plan[0]).toContain(ref);
    expect(pdf.bytes.length).toBeLessThan(1024 * 1024);
    expect(Buffer.from(pdf.bytes.subarray(0, 5)).toString()).toBe('%PDF-');
  });

  it('sends the acknowledgement well inside two seconds, before the slow work', async () => {
    const { pipeline } = rig();
    const t0 = performance.now();
    let ackAt = -1;
    const out = await pipeline.handleIncoming({ from: '919800000102', text: '500 t basmati rice from Mundra to Rotterdam by sea, FOB ready 10 Jan, containerised', source: 'text' }, { onAck: () => void (ackAt = performance.now() - t0) });
    expect(ackAt).toBeGreaterThanOrEqual(0);
    expect(ackAt).toBeLessThan(2000);
    expect(out.length).toBeGreaterThan(0);
  });

  it('recommends exactly buildScript(intent, answers).requests, in the message and nowhere else', async () => {
    const { say, store } = rig();
    const from = '919800000103';
    const { last } = await converse((t) => say(from, t), EXAMPLE, { incoterm: 'FOB, ready 15 Jan' });
    const state = await store.get(from);
    const brief = state!.lastReport!.brief;
    const script = buildScript(intentOf(brief), brief.answers);
    const body = texts(last).join('\n');
    const named = new Set<string>();
    for (const req of Object.values(script.requests)) for (const r of req!.recipients) named.add(PROVIDER_BY_ID[r.id].name);
    for (const name of named) expect(body).toContain(`*${name}*`);
    // Bold names in the plan are the recommended partners and nothing else ("Also good" alternates are plain).
    const bold = [...body.matchAll(/\*([^*\n]+)\*/g)].map((m) => m[1]).filter((s) => !/^(Your shipment plan|Before anyone moves:|Next steps:|\d+\. )/.test(s));
    expect(new Set(bold)).toEqual(named);
  });

  it('labels every partner as a fictional demo company and points contact through One Shipment', async () => {
    const { say } = rig();
    const { last } = await converse((t) => say('919800000104', t), '200 t ceramic tiles from Mundra to Rotterdam by sea', { incoterm: 'CIF' });
    const plan = texts(last).join('\n\n');
    const stages = plan.split(/\n\n(?=\*\d+\. )/).slice(1);
    expect(stages.length).toBeGreaterThanOrEqual(3);
    for (const s of stages) {
      expect(s).toContain('_Demo network · fictional company_');
      expect(s).toContain(`Contact through One Shipment: ${APP}`);
    }
    // No invented contact details: no phone numbers, no email addresses.
    expect(plan).not.toMatch(/\+\d{6,}|\b\d{10,}\b/);
    expect(plan).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
  });

  it('remembers answers per sender, so two senders never mix', async () => {
    const { say } = rig();
    const a = await say('919800000105', EXAMPLE);
    const b = await say('919800000106', '300 t chemicals from Hyderabad to Berlin by sea');
    expect((a.at(-1) as Extract<Reply, { type: 'list' }>).text).toMatch(/equipment/);
    expect((b.at(-1) as Extract<Reply, { type: 'buttons' }>).text).toMatch(/standard containers/);
    const a2 = await say('919800000105', 'Electronics');
    expect((a2[0] as Extract<Reply, { type: 'buttons' }>).text).toMatch(/standard containers/);
    const b2 = await say('919800000106', 'Containerised');
    expect((b2[0] as Extract<Reply, { type: 'buttons' }>).text).toMatch(/Incoterm/);
  });

  it('asks for a missing place in words, and re-asks when it cannot use the answer', async () => {
    const { say } = rig();
    const from = '919800000107';
    const r = await say(from, 'export 300 t chemicals to Hamburg');
    expect(texts(r)[1]).toMatch(/^\*Question 1 of \d\*\nWhere does it start\?/);
    const bad = await say(from, 'Kathmandu');
    expect(texts(bad)[0]).toMatch(/could not find that/);
    expect(texts(bad)[1]).toMatch(/Where does it start\?/);
    const skip = await say(from, 'skip');
    expect(texts(skip)[0]).toMatch(/I need this one/);
    const ok = await say(from, 'hyderbad');
    expect(ok[0].type).toBe('buttons');
    expect((ok[0] as Extract<Reply, { type: 'buttons' }>).text).toMatch(/Sea or air/);
  });

  it('skips the rest on "report" and still sends the full report', async () => {
    const { say } = rig();
    const from = '919800000108';
    await say(from, EXAMPLE);
    const r = await say(from, 'report');
    expect(docs(r)).toHaveLength(1);
    expect(texts(r).join('\n')).toContain('*Your shipment plan*');
  });
});

describe('follow-up commands', () => {
  it('resend pdf, more options for a stage, new, help', async () => {
    const { say } = rig();
    const from = '919800000109';
    const none = await say(from, 'resend pdf');
    expect(texts(none)).toEqual([NO_REPORT]);

    const { last } = await converse((t) => say(from, t), '500 t basmati rice from Mundra to Rotterdam by sea', { incoterm: 'FOB' });
    const ref = docs(last)[0].filename;

    const again = await say(from, 'resend pdf');
    expect(again).toHaveLength(1);
    expect(docs(again)[0].filename).toBe(ref);

    const more = await say(from, 'more options for ocean');
    expect(texts(more)[0]).toMatch(/^\*More options · Ocean freight · Forwarders and shipping lines\*/);
    expect(texts(more).join('\n')).toContain('Contact through One Shipment');

    const which = await say(from, 'more options');
    expect(which[0].type).toBe('list');
    expect((which[0] as Extract<Reply, { type: 'list' }>).rows.length).toBeGreaterThanOrEqual(3);

    const fresh = await say(from, 'new');
    expect(texts(fresh)[0]).toMatch(/^Starting over/);
    expect(texts(await say(from, 'help'))).toEqual([HELP]);
  });

  it('greets, thanks, and answers off-topic messages with help and an example', async () => {
    const { say } = rig();
    const from = '919800000110';
    expect(texts(await say(from, 'Hi'))).toEqual([GREETING]);
    expect(texts(await say(from, 'thank you so much'))).toEqual([THANKS_REPLY]);
    const off = texts(await say(from, 'can you recommend a good restaurant'));
    expect(off).toEqual([OFF_TOPIC]);
    expect(off[0]).toContain('For example:');
  });

  it('asks for typed text when a voice note or a document arrives', async () => {
    const { say } = rig();
    expect(texts(await say('919800000111', '', { source: 'voice' }))).toEqual([TYPED_ONLY]);
    expect(texts(await say('919800000111', '', { source: 'document' }))).toEqual([TYPED_ONLY]);
  });

  it('reads only the first 2,000 characters of a very long message, and says so', async () => {
    const { say } = rig();
    const long = `200 t ceramic tiles from Mundra to Rotterdam by sea. ${'We are an exporter with a long history in tiles. '.repeat(60)}`;
    expect(long.length).toBeGreaterThan(MAX_INPUT_CHARS);
    const r = texts(await say('919800000112', long));
    expect(r[0]).toBe(ACK);
    expect(r[1]).toBe(TRUNCATED);
  });

  it('takes Claude’s label only when no rule places the message, and never Claude’s words', async () => {
    const { say } = rig({ claude: { classify: async () => 'help' } });
    expect(texts(await say('919800000113', 'what is this number for'))).toEqual([HELP]);
    // An "answer" label with no open question is not an answer.
    const r2 = rig({ claude: { classify: async () => 'answer' } });
    expect(texts(await r2.say('919800000114', 'blue'))).toEqual([OFF_TOPIC]);
  });

  it('asks Claude to parse only when the rules leave an essential empty, and merges its fields', async () => {
    let calls = 0;
    const parse = async (): Promise<ShipmentIntent | null> => {
      calls++;
      return {
        commodity: 'industrial solvents',
        cargoCategory: 'hazardous',
        quantity: { value: 1, unit: 't' },
        origin: { name: 'Hyderabad', region: 'Telangana', country: 'IN', kind: 'city', locode: null, assumed: false },
        exportPort: null,
        mainMode: null,
        destination: null,
        importPort: null,
        onCarriage: null,
        services: [],
        warehousing: null,
        missing: [],
        notes: ['MODEL TEXT THAT MUST NEVER BE SHOWN'],
      };
    };
    const { say } = rig({ claude: { parse } });
    const from = '919800000115';
    const r = await say(from, 'export 300 t chemicals to Hamburg');
    expect(calls).toBe(1);
    // Origin came from Claude, so the bot moves on to the next question.
    expect((r.at(-1) as Extract<Reply, { type: 'buttons' }>).text).toMatch(/Sea or air/);
    const { last } = await converse((t) => say(from, t), 'Sea', { incoterm: 'FOB' });
    const plan = texts(last).join('\n');
    expect(plan).toContain('300 t chemicals · Hyderabad → Hamburg');
    expect(plan).toContain('_Read with Claude from your message: origin. Check these in the brief below._');
    expect(plan).not.toContain('MODEL TEXT');
    // A complete brief never calls Claude.
    await say('919800000116', '300 t chemicals from Hyderabad to Berlin by sea');
    expect(calls).toBe(1);
  });
});

describe('safety limits', () => {
  it('drops a duplicate delivery of the same message id', async () => {
    const { dispatcher, transport } = rig();
    const msg: Incoming = { from: '919800000117', text: 'Hi', source: 'text', id: 'wamid.SAME' };
    expect(dispatcher.receive(msg)).toBe(true);
    expect(dispatcher.receive({ ...msg })).toBe(false);
    await dispatcher.idle();
    expect(transport.textsTo('919800000117')).toEqual([GREETING]);
  });

  it('allows 10 messages a minute per sender, says so once, then stays quiet', async () => {
    const { say, advance } = rig();
    const from = '919800000118';
    for (let i = 0; i < 10; i++) expect(texts(await say(from, 'Hi'))).toEqual([GREETING]);
    expect(texts(await say(from, 'Hi'))[0]).toMatch(/faster than I can plan/);
    expect(await say(from, 'Hi')).toEqual([]);
    expect(texts(await say('919800000119', 'Hi'))).toEqual([GREETING]);
    advance(61_000);
    expect(texts(await say(from, 'Hi'))).toEqual([GREETING]);
  });

  it('sends at most 5 reports an hour per sender', async () => {
    const { say, advance } = rig();
    const from = '919800000120';
    const full = '300 t chemicals from Hyderabad to Berlin by sea, containerised, FOB, ready 10 Jan';
    for (let i = 0; i < 5; i++) {
      const r = await say(from, full);
      const left = await say(from, 'report');
      expect(docs([...r, ...left])).toHaveLength(1);
      advance(61_000); // stay under the per-minute message limit
    }
    const refused = [...(await say(from, full)), ...(await say(from, 'report'))];
    expect(docs(refused)).toHaveLength(0);
    expect(texts(refused).join('\n')).toMatch(/That is 5 reports in the last hour, the most I send\. Please try again in about \d+ minutes\./);
  });

  it('apologises instead of going silent when the work fails', async () => {
    const transport = new MockTransport({ outDir: null });
    const dispatcher = createDispatcher({
      pipeline: {
        handleIncoming: async () => {
          throw new Error('boom');
        },
      },
      transport,
      dedupe: new Dedupe(),
      log: silentLogger,
    });
    dispatcher.receive({ from: '919800000121', text: 'Hi', source: 'text' });
    await dispatcher.idle();
    expect(transport.textsTo('919800000121')).toEqual([APOLOGY]);
  });

  it('forgets a half-finished conversation after 30 minutes', async () => {
    const { say, advance } = rig();
    const from = '919800000122';
    await say(from, 'export 300 t chemicals to Hamburg');
    advance(31 * 60_000);
    // "Mundra" no longer answers anything: it is just a place name now.
    expect(texts(await say(from, 'Mundra'))).toEqual([OFF_TOPIC]);
  });
});
