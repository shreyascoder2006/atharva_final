/**
 * The one pipeline. Every input (typed text, a tapped button, later a transcribed voice
 * note or text pulled from a document) arrives here as text and leaves as replies.
 *
 *   cap at 2,000 characters → classify (rules first; Claude only picks a label when they
 *   miss) → acknowledge → slot-fill (ask only what is missing, one question at a time)
 *   → build the report from the Autopilot's own modules → messages + PDF.
 *
 * Nothing a model writes reaches a reply: every word below is a template filled from
 * computed data.
 */
import { PROVIDER_BY_ID } from '../src/data/providers';
import type { GateId } from '../src/autopilot/types';
import { applyAnswer, essentialsMissing, intentOf, newBrief, pendingAsks, type AskSpec, type Brief } from './brief';
import { NO_CLAUDE, type ClaudeHelpers } from './claude';
import { classifyRules, THANKS, type Label } from './classify';
import { RATE, RateLimiter } from './limits';
import { mask, silentLogger, type Logger } from './log';
import { simplify } from './normalize';
import { buildReport, documentReply, reportModelFor } from './report/build';
import { renderMoreOptions } from './report/message';
import { partnerCard, type ReportModel } from './report/model';
import { MemoryStateStore, type SenderState, type StateStore } from './state';
import { clip, LIMITS, type Incoming, type Reply } from './types';
import { CMD_PREFIX } from './transport/cloudApi';

export const MAX_INPUT_CHARS = 2000;
export const EXAMPLE = '1000 t defence equipment from Pune to Le Havre by sea, need a warehouse near the factory';
export const ACK = 'Got it. Planning your shipment; your report will arrive in about a minute.';
export const ACK_AFTER_ANSWERS = 'Thanks, that is all I need. Building your report now.';
export const HELP = [
  '*One Shipment planner*',
  'Send one message about your shipment: what it is, how much, from where, to where, and how. I reply with who to contact at each stage of the export, in order, and a PDF report.',
  '',
  `For example: _${EXAMPLE}_`,
  '',
  'You can also send:',
  '• *more options for <stage>*, for example _more options for ocean_',
  '• *resend pdf*',
  '• *new* to start over',
  '• *help*',
  '',
  'Partners come from the One Shipment demo network (fictional companies). Compliance is guidance only.',
].join('\n');
export const OFF_TOPIC = `I plan export shipments. Tell me what you are shipping, how much, from where and to where.\nFor example: _${EXAMPLE}_\nType *help* for more.`;
export const GREETING = `Hello! I am the One Shipment planner. Tell me about your shipment in one message, for example:\n_${EXAMPLE}_`;
export const THANKS_REPLY = 'Glad to help. Send another shipment any time, or type *help* to see what I can do.';
export const TYPED_ONLY = `I can read typed messages for now. Please type your shipment, for example:\n_${EXAMPLE}_`;
export const NO_REPORT = 'I do not have a recent report for you (I keep them for 30 minutes). Send your shipment to get one.';
export const TRUNCATED = `Your message was long, so I read the first ${MAX_INPUT_CHARS.toLocaleString('en-IN')} characters.`;

export interface PipelineDeps {
  store: StateStore;
  claude: ClaudeHelpers;
  appUrl: string;
  now: () => number;
  limiter: RateLimiter;
  log: Logger;
}

export interface HandleOptions {
  /** Called with the acknowledgement the moment the message is classified, before any slow work. */
  onAck?: (r: Reply) => Promise<void> | void;
}

const text = (t: string): Reply => ({ type: 'text', text: t });

/** A follow-up question: up to three chips as reply buttons, more as a list message; typing always works. */
export function askReply(spec: AskSpec, n: number, total: number): Reply {
  const head = total > 1 ? `*Question ${n} of ${total}*` : '*One question*';
  const hints = spec.chips.length > 0 && spec.chips.length <= LIMITS.maxButtons ? spec.chips.filter((c) => c.hint).map((c) => `• ${c.label}: ${c.hint}`) : [];
  const example = spec.key === 'readyIncoterm' ? ['You can type both, for example: _FOB, ready 15 Jan_.'] : [];
  const how = spec.chips.length ? 'Tap an option or type your answer.' : 'Type your answer.';
  const skip = spec.skippable ? ' Type *skip* to leave it open, or *report* to skip the rest.' : '';
  const body = [head, spec.text, ...hints, ...example, `${how}${skip}`].join('\n');
  if (!spec.chips.length) return text(body);
  if (spec.chips.length <= LIMITS.maxButtons)
    return { type: 'buttons', text: body, buttons: spec.chips.map((c) => ({ id: `${CMD_PREFIX}${c.label}`, title: clip(c.label, LIMITS.buttonTitleChars) })) };
  return {
    type: 'list',
    text: body,
    button: 'Choose',
    rows: spec.chips.map((c) => ({ id: `${CMD_PREFIX}${c.label}`, title: clip(c.label, LIMITS.listRowTitleChars), description: c.hint ? clip(c.hint, LIMITS.listRowDescriptionChars) : undefined })),
  };
}

const STAGE_WORDS: [GateId, RegExp][] = [
  ['import_customs', /\b(import (customs|clearance|brokers?)|destination customs|customs at destination)\b/],
  ['on_carriage', /\b(on-?carriage|on carriage|last mile|barges?|inland|final delivery|delivery)\b/],
  ['warehousing', /\b(warehouses?|warehousing|storage|store|godown)\b/],
  ['export_customs', /\b(export (customs|clearance|brokers?)|customs|cha|brokers?|clearance)\b/],
  ['first_mile', /\b(first mile|first-mile|trucks?|transporters?|transport|pickup|road|trucking)\b/],
  ['ocean', /\b(ocean|sea|freight|forwarders?|shipping lines?|lines?|carriers?|vessels?|air freight|air|main leg)\b/],
];

export function stageFromText(raw: string): GateId | null {
  const t = simplify(raw).replace(/\b(more|other|aur|options?|partners?|choices?|alternatives?|for|the|please|pls)\b/g, ' ');
  return STAGE_WORDS.find(([, re]) => re.test(t))?.[0] ?? null;
}

function moreOptions(model: ReportModel, gate: GateId | null, script: ReturnType<typeof reportModelFor>['script']): Reply[] {
  const covered = model.stages.filter((s) => s.covered);
  const s = gate ? model.stages.find((x) => x.gate === gate) : null;
  if (!s) {
    return [
      {
        type: 'list',
        text: `Which stage of ${model.ref} do you want more options for?`,
        button: 'Pick a stage',
        rows: covered.map((x) => ({ id: `${CMD_PREFIX}more options for ${x.name.toLowerCase()}`, title: clip(`${x.n}. ${x.name}`, LIMITS.listRowTitleChars), description: clip(`${x.label} · ${x.leg}`, LIMITS.listRowDescriptionChars) })),
      },
    ];
  }
  const q = script.queries?.[s.gate];
  const cards = s.moreIds.slice(0, 5).map((id) => partnerCard(PROVIDER_BY_ID[id], q));
  return renderMoreOptions(model, s, cards).map(text);
}

export function createPipeline(partial: Partial<PipelineDeps> = {}) {
  const deps: PipelineDeps = {
    store: partial.store ?? new MemoryStateStore(),
    claude: partial.claude ?? NO_CLAUDE,
    appUrl: partial.appUrl ?? 'http://localhost:5173',
    now: partial.now ?? Date.now,
    limiter: partial.limiter ?? new RateLimiter(partial.now ?? Date.now),
    log: partial.log ?? silentLogger,
  };

  async function handleIncoming(msg: Incoming, opts: HandleOptions = {}): Promise<Reply[]> {
    const out: Reply[] = [];
    const ack = async (r: Reply) => {
      if (opts.onAck) await opts.onAck(r);
      else out.push(r);
    };
    const from = msg.from;

    const rate = deps.limiter.hit(`msg:${from}`, RATE.messagesPerMinute, RATE.minute);
    if (!rate.ok) return rate.notify ? [text(`You are sending messages faster than I can plan. Please wait about ${Math.ceil(rate.retryInMs / 1000)} seconds, then try again.`)] : [];

    if ((msg.source === 'voice' || msg.source === 'document') && !msg.text.trim()) return [text(TYPED_ONLY)];

    const truncated = msg.text.length > MAX_INPUT_CHARS;
    const raw = truncated ? msg.text.slice(0, MAX_INPUT_CHARS) : msg.text;

    const state: SenderState = (await deps.store.get(from)) ?? { pending: null, lastReport: null, lastActivity: deps.now() };
    state.lastActivity = deps.now();
    const waiting = !!state.pending?.waitingOn;

    let label: Label | null = classifyRules(raw, { waiting });
    let by = 'rules';
    if (label == null) {
      label = await deps.claude.classify(raw);
      by = label ? 'claude' : 'default';
      label ??= 'out_of_scope';
      if (label === 'answer' && !waiting) label = 'out_of_scope';
    }
    deps.log.info('classified', { from: mask(from), label, by });

    const reportQuota = () => deps.limiter.hit(`report:${from}`, RATE.reportsPerHour, RATE.hour);
    const quotaText = (ms: number) => `That is ${RATE.reportsPerHour} reports in the last hour, the most I send. Please try again in about ${Math.max(1, Math.ceil(ms / 60_000))} minutes.`;

    /** Ask the next missing thing, or build the report when nothing is missing. */
    const advance = async (brief0: Brief, afterAnswer: boolean) => {
      const brief: Brief = { ...brief0 };
      let intent = intentOf(brief);
      if (essentialsMissing(intent).length && !brief.claudeTried) {
        // Only now, and only once per brief: the rules left origin, destination, commodity or quantity empty.
        brief.claudeTried = true;
        const c = await deps.claude.parse(brief.raw);
        if (c) {
          brief.claude = c;
          intent = intentOf(brief);
        }
      }
      const asks = pendingAsks(brief, intent);
      if (asks.length) {
        state.pending = { brief, intent, waitingOn: asks[0].key };
        out.push(askReply(asks[0], brief.answered + 1, brief.answered + asks.length));
        return;
      }
      const quota = reportQuota();
      if (!quota.ok) {
        state.pending = { brief, intent, waitingOn: null };
        out.push(text(quotaText(quota.retryInMs)));
        return;
      }
      if (afterAnswer) await ack(text(ACK_AFTER_ANSWERS));
      const report = await buildReport(brief, { appUrl: deps.appUrl, generatedAt: new Date(deps.now()) });
      state.pending = null;
      state.lastReport = { ref: report.ref, brief };
      out.push(...report.messages.map(text), documentReply(report.ref, report.pdf));
      deps.log.info('report', { from: mask(from), ref: report.ref, messages: report.messages.length, pdfKb: Math.round(report.pdf.length / 1024) });
    };

    switch (label) {
      case 'new':
        state.pending = null;
        out.push(text(`Starting over. Send me your shipment in one message, for example:\n_${EXAMPLE}_`));
        break;
      case 'help':
        out.push(text(HELP));
        break;
      case 'greeting':
        out.push(text(THANKS.test(simplify(raw)) ? THANKS_REPLY : GREETING));
        break;
      case 'out_of_scope':
        out.push(text(OFF_TOPIC));
        break;
      case 'resend': {
        if (!state.lastReport) {
          out.push(text(NO_REPORT));
          break;
        }
        const quota = reportQuota();
        if (!quota.ok) {
          out.push(text(quotaText(quota.retryInMs)));
          break;
        }
        const r = await buildReport(state.lastReport.brief, { appUrl: deps.appUrl, generatedAt: new Date(deps.now()) });
        out.push(documentReply(r.ref, r.pdf));
        break;
      }
      case 'more_options': {
        if (!state.lastReport) {
          out.push(text(NO_REPORT));
          break;
        }
        const { model, script } = reportModelFor(state.lastReport.brief, deps.appUrl);
        out.push(...moreOptions(model, stageFromText(raw), script));
        break;
      }
      case 'shipment_query': {
        await ack(text(ACK));
        if (truncated) out.push(text(TRUNCATED));
        await advance(newBrief(raw), false);
        break;
      }
      case 'answer': {
        const p = state.pending;
        if (!p?.waitingOn) {
          out.push(text(OFF_TOPIC));
          break;
        }
        const spec = pendingAsks(p.brief, p.intent).find((a) => a.key === p.waitingOn);
        if (!spec) {
          await advance(p.brief, true);
          break;
        }
        const res = applyAnswer(p.brief, spec, raw);
        const again = () => askReply(spec, p.brief.answered + 1, p.brief.answered + pendingAsks(p.brief, p.intent).length);
        if (res.status === 'not_understood') out.push(text('Sorry, I did not catch that.'), again());
        else if (res.status === 'unresolved') out.push(text(`I could not find that among the places the demo network covers yet.`), again());
        else if (res.status === 'cannot_skip') out.push(text('I need this one to pick the right partners. Type *new* to start over.'), again());
        else await advance(res.brief, true);
        break;
      }
    }

    await deps.store.set(from, state);
    return out;
  }

  return { handleIncoming, deps };
}

export type Pipeline = ReturnType<typeof createPipeline>;
