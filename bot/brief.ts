/**
 * Slot-filling: from the first message to a complete brief, asking only for what is missing.
 *
 * The brief keeps the normalised text and appends each clarification to it ("from
 * pune", "to hamburg", "500 t"), so the rules parser (localParse) stays the one thing
 * that reads places and quantities. Chip answers go into `answers`, applied by the
 * Autopilot's own applyAnswers. Claude's fields, when it was asked, fill only what the
 * rules left empty.
 */
import { findPlaces, PLACES } from '../src/autopilot/gazetteer';
import { localParse, parseQuantity } from '../src/autopilot/localParser';
import { questions, type Question } from '../src/autopilot/planner';
import { SERVICES, type Answers, type ShipmentIntent } from '../src/autopilot/types';
import { normalize, simplify } from './normalize';

export const ESSENTIALS = ['commodity', 'quantity', 'origin', 'destination'] as const;
export type Essential = (typeof ESSENTIALS)[number];
export type AskKey = Essential | 'mainMode' | Question['id'];

export interface Brief {
  /** The first message as received (after the 2,000-character cap). */
  raw: string;
  /** Normalised text plus every clarification, as the rules parser reads it. */
  text: string;
  answers: Answers;
  /** A typed answer to "what is it?", when the text did not say. */
  commodity?: string;
  /** Follow-ups already answered or skipped. */
  asked: AskKey[];
  /** How many questions have been answered or skipped, for "Question 2 of 4". */
  answered: number;
  /** Claude's parse, when the rules left an essential empty and Claude was available. */
  claude: ShipmentIntent | null;
  claudeTried: boolean;
  /** What the bot assumed while reading (containers to tonnes, a bare number as tonnes). */
  notes: string[];
}

export function newBrief(raw: string): Brief {
  const n = normalize(raw);
  const { answers, asked } = prefill(raw);
  return { raw, text: n.text, answers, asked, answered: 0, claude: null, claudeTried: false, notes: n.notes };
}

/** What the first message already answers: "ready 10 March, FOB" needs no follow-up question. */
function prefill(raw: string): { answers: Answers; asked: AskKey[] } {
  const t = simplify(raw);
  const answers: Answers = {};
  const term = /\b(fob|cif|dap)\b/.exec(t)?.[1];
  if (term) answers.incoterm = term.toUpperCase() as Answers['incoterm'];
  // A date counts as the ready date only next to "ready" (or "by"), so a delivery date is not misread.
  const near = /\b(?:ready|by|from|after|on)\s+(?:on\s+|by\s+|from\s+)?/i;
  const date = new RegExp(`${near.source}(${DATE.source})`, 'i').exec(raw)?.[1];
  if (date && /\bready\b/i.test(raw)) answers.readyDate = date;
  return { answers, asked: term && answers.readyDate ? ['readyIncoterm'] : [] };
}

export function rulesIntent(b: Brief): ShipmentIntent {
  const i = localParse(b.text, b.answers);
  if (!b.commodity) return i;
  return { ...i, commodity: b.commodity, missing: i.missing.filter((m) => m !== 'commodity') };
}

export function essentialsMissing(i: ShipmentIntent): Essential[] {
  return ESSENTIALS.filter((e) => (e === 'commodity' ? !i.commodity : e === 'quantity' ? !i.quantity : !i[e]));
}

/** Fill what the rules left empty from Claude's parse. Nothing else, and no model-written text. */
export function mergeClaude(rules: ShipmentIntent, c: ShipmentIntent | null): ShipmentIntent {
  if (!c) return rules;
  const out: ShipmentIntent = { ...rules };
  const filled: string[] = [];
  if (!out.commodity && c.commodity) {
    out.commodity = c.commodity;
    if (out.cargoCategory === 'general') out.cargoCategory = c.cargoCategory;
    filled.push('commodity');
  }
  if (!out.quantity && c.quantity && c.quantity.value > 0) {
    out.quantity = c.quantity;
    filled.push('quantity');
  }
  if (!out.origin && c.origin) {
    out.origin = c.origin;
    out.exportPort ??= c.exportPort;
    filled.push('origin');
  }
  if (!out.destination && c.destination) {
    out.destination = c.destination;
    out.importPort ??= c.importPort;
    out.onCarriage ??= c.onCarriage;
    filled.push('destination');
  }
  if (!filled.length) return rules;
  if (!out.mainMode && c.mainMode) out.mainMode = c.mainMode;
  if (!out.warehousing && c.warehousing) out.warehousing = c.warehousing;
  out.services = SERVICES.filter((s) => rules.services.includes(s) || c.services.includes(s));
  out.missing = rules.missing.filter((m) => !filled.includes(m) && !(m === 'mainMode' && out.mainMode));
  out.notes = [...rules.notes, `Read with Claude from your message: ${filled.join(', ')}. Check these in the brief below.`];
  return out;
}

export function intentOf(b: Brief): ShipmentIntent {
  const merged = mergeClaude(rulesIntent(b), b.claude);
  return { ...merged, notes: [...b.notes, ...merged.notes] };
}

/* --- Questions -------------------------------------------------------------------------- */

export interface Chip {
  label: string;
  answer?: Answers;
  hint?: string;
}

export interface AskSpec {
  key: AskKey;
  text: string;
  chips: Chip[];
  /** Essentials cannot be skipped: the partners depend on them. */
  skippable: boolean;
}

const placesIn = (country: 'IN' | 'abroad') =>
  PLACES.filter((p) => (country === 'IN' ? p.country === 'IN' : p.country !== 'IN'))
    .map((p) => p.name)
    .join(', ');

const ESSENTIAL_TEXT: Record<Essential, string> = {
  commodity: 'What are you shipping? For example: steel pipes, basmati rice, defence equipment.',
  quantity: 'How much is it? Send the weight (for example *500 t*) or the number of containers (for example *25 containers*).',
  origin: `Where does it start? The demo network covers ${placesIn('IN')}.`,
  destination: `Where is it going? The demo network covers ${placesIn('abroad')}.`,
};

/** Every question still to ask, in order: essentials, the main mode, then the Autopilot's follow-ups. */
export function pendingAsks(b: Brief, intent: ShipmentIntent): AskSpec[] {
  const out: AskSpec[] = [];
  for (const e of essentialsMissing(intent)) out.push({ key: e, text: ESSENTIAL_TEXT[e], chips: [], skippable: false });
  if (intent.missing.includes('mainMode') && !b.asked.includes('mainMode'))
    out.push({ key: 'mainMode', text: 'Sea or air for the main leg?', chips: [{ label: 'Sea' }, { label: 'Air' }], skippable: true });
  for (const q of questions(intent)) {
    if (b.asked.includes(q.id)) continue;
    // "What kind of equipment is it?" and its chips are about controlled goods.
    if (q.id === 'equipmentType' && intent.cargoCategory !== 'defence_military' && intent.cargoCategory !== 'explosives') continue;
    out.push({ key: q.id, text: q.text, chips: q.chips.map((c) => ({ label: c.label, answer: c.answer, hint: c.hint })), skippable: true });
  }
  return out;
}

/* --- Answers ---------------------------------------------------------------------------- */

export type AnswerStatus = 'ok' | 'skip' | 'skip_all' | 'not_understood' | 'cannot_skip' | 'unresolved';

// Not "none" or "na": to "does it contain explosives?" those mean no.
const SKIP = /^(?:skip|pass|next|later|dont know|don t know|do not know|not sure|no idea|n\/a|pata nahi|nahi pata|baad me|baad mein)$/;
const SKIP_ALL = /^(?:skip all|skip the rest|skip rest|report|send report|send the report|just send|go|go ahead|done|thats all|that s all|no more|enough|bas)$/;

const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec';
const DATE = new RegExp(
  `\\b(?:\\d{1,2}(?:st|nd|rd|th)?\\s*(?:${MONTHS})[a-z]*(?:\\s+\\d{4})?|(?:${MONTHS})[a-z]*\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s*\\d{4})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|next (?:week|month)|this (?:week|month)|end of (?:the )?(?:week|month)|tomorrow|today|in \\d+ (?:days?|weeks?)|asap)\\b`,
);

/** Words people type for each chip, beyond its label. */
const CHIP_WORDS: Record<string, RegExp> = {
  Vehicles: /\b(vehicles?|trucks?|tanks?|apcs?|armou?red|jeeps?|carriers?)\b/,
  Electronics: /\b(electronics?|electronic|radars?|radios?|optics?|sensors?|comms?)\b/,
  Spares: /\b(spares?|spare parts?|parts?|components?)\b/,
  Ammunition: /\b(ammunition|ammo|shells?|rounds?|munitions?|cartridges?)\b/,
  Containerised: /\b(containeri[sz]ed|containers?|yes|haan|ha|fits?|standard|fcl|20 ?ft|40 ?ft)\b/,
  'Out of gauge': /\b(out of gauge|oog|odc|break ?bulk|ro-?ro|oversi[sz]ed?|no|nahi|nahin|too big)\b/,
  'No explosives': /^(no|nope|nahi|nahin|na|none|not|nothing)\b/,
  'Yes, Class 1': /^(yes|haan|ha|yeah|yep|it does|contains)\b|^(class 1|explosives?|ammunition)\b/,
  Sea: /\b(sea|ship|ocean|vessel|water|samundar)\b/,
  Air: /\b(air|plane|flight|aircraft|hawai)\b/,
};

function chipFor(spec: AskSpec, t: string): Chip | null {
  const n = Number(t);
  if (Number.isInteger(n) && n >= 1 && n <= spec.chips.length) return spec.chips[n - 1];
  const exact = spec.chips.find((c) => simplify(c.label) === t);
  if (exact) return exact;
  const byWords = spec.chips.filter((c) => CHIP_WORDS[c.label]?.test(t));
  if (byWords.length === 1) return byWords[0];
  const prefix = spec.chips.filter((c) => t.length >= 3 && simplify(c.label).startsWith(t));
  return prefix.length === 1 ? prefix[0] : null;
}

/** Apply one answer to the question being waited on. Returns a new brief; the old one is untouched. */
export function applyAnswer(b0: Brief, spec: AskSpec, rawText: string): { brief: Brief; status: AnswerStatus } {
  const b: Brief = { ...b0, answers: { ...b0.answers }, asked: [...b0.asked], notes: [...b0.notes] };
  const t = simplify(rawText);
  const done = (brief: Brief): { brief: Brief; status: AnswerStatus } => {
    brief.answered += 1;
    if (spec.skippable && !brief.asked.includes(spec.key)) brief.asked.push(spec.key);
    return { brief, status: 'ok' };
  };

  if (SKIP_ALL.test(t) || SKIP.test(t)) {
    if (!spec.skippable) return { brief: b0, status: 'cannot_skip' };
    if (SKIP_ALL.test(t)) {
      for (const a of pendingAsks(b, intentOf(b))) if (a.skippable && !b.asked.includes(a.key)) b.asked.push(a.key);
      b.answered += 1;
      return { brief: b, status: 'skip_all' };
    }
    b.asked.push(spec.key);
    b.answered += 1;
    return { brief: b, status: 'skip' };
  }

  switch (spec.key) {
    case 'commodity': {
      const c = t.replace(/^(?:it s|its|it is|we ship|we are shipping|shipping|cargo is|goods are|maal hai)\s+/, '').trim();
      if (!c || c.length > 60 || /^\d/.test(c)) return { brief: b0, status: 'not_understood' };
      b.commodity = c;
      // So the cargo category (defence, pharma, perishable...) is read from it too.
      b.text = `${b.text}. cargo: ${c}`;
      return done(b);
    }
    case 'quantity': {
      const n = normalize(rawText);
      const bare = /^(\d[\d,]*(?:\.\d+)?)$/.exec(t.replace(/\s/g, ''));
      if (parseQuantity(n.text) != null) {
        b.text = `${b.text}. ${n.text}`;
        b.notes.push(...n.notes);
      } else if (bare && Number(bare[1].replace(/,/g, '')) > 0) {
        const v = Number(bare[1].replace(/,/g, ''));
        b.text = `${b.text}. ${v} t`;
        b.notes.push(`Read "${bare[1]}" as ${v.toLocaleString('en-IN')} tonnes.`);
      } else return { brief: b0, status: 'not_understood' };
      return done(b);
    }
    case 'origin':
    case 'destination': {
      const n = normalize(rawText).text.replace(/^(?:from|to|till|at|in)\s+/, '');
      if (!findPlaces(n).length) return { brief: b0, status: 'unresolved' };
      b.text = `${b.text}. ${spec.key === 'origin' ? 'from' : 'to'} ${n}`;
      const i = rulesIntent(b);
      if (!i[spec.key]) return { brief: b0, status: 'unresolved' };
      return done(b);
    }
    case 'mainMode': {
      const chip = chipFor(spec, t);
      if (!chip) return { brief: b0, status: 'not_understood' };
      b.text = `${b.text} by ${chip.label.toLowerCase()}`;
      return done(b);
    }
    case 'readyIncoterm': {
      const term = /\b(fob|cif|dap)\b/.exec(t)?.[1];
      // Read the date from the message as typed, so "15 Jan" keeps its capital.
      const date = new RegExp(DATE.source, 'i').exec(rawText)?.[0] ?? DATE.exec(t)?.[0];
      if (!term && !date) {
        const chip = chipFor(spec, t);
        if (!chip?.answer) return { brief: b0, status: 'not_understood' };
        Object.assign(b.answers, chip.answer);
        return done(b);
      }
      if (term) b.answers.incoterm = term.toUpperCase() as Answers['incoterm'];
      if (date) b.answers.readyDate = date;
      return done(b);
    }
    default: {
      const chip = chipFor(spec, t);
      if (!chip?.answer) return { brief: b0, status: 'not_understood' };
      Object.assign(b.answers, chip.answer);
      return done(b);
    }
  }
}
