/**
 * Rules-first classification into a closed list of labels.
 *
 * Regex and keyword rules decide whenever they can: free, instant and auditable. They run
 * on normalised text, so typos and Hinglish ("se", "tak", "maal", "bhejna", "ton") are
 * already in the parser's English. The rules parser itself is one of the signals. Only
 * when no rule places a message may a model be asked, and then only to pick one label
 * from this same list (bot/claude.ts); it never writes a reply.
 */
import { findPlaces } from '../src/autopilot/gazetteer';
import { localParse, parseCategory, parseQuantity } from '../src/autopilot/localParser';
import { normalize } from './normalize';

export const LABELS = ['shipment_query', 'answer', 'more_options', 'resend', 'new', 'help', 'greeting', 'out_of_scope'] as const;
export type Label = (typeof LABELS)[number];

export interface ClassifyContext {
  /** A follow-up question is waiting for this sender's answer. */
  waiting: boolean;
}

const NEW = /^(?:new|naya|nayi|reset|restart|cancel|start (?:over|again|fresh)|new (?:shipment|query|plan|enquiry|inquiry|request|one))\b(?!\s+delhi)/;
const HELP = /^(?:help|madad|menu|commands|options|\?+|how (?:does|do) (?:this|it|you) work|what can you do|kaise kaam|guide)\b/;
const RESEND = /\b(?:re-?send|send (?:it |the |me the )?(?:pdf|report|file|document) again|(?:pdf|report) (?:again|dobara|phir se|fir se)|(?:pdf|report) (?:bhejo|bhej do)|send (?:me )?(?:the )?(?:pdf|report)|didn'?t get (?:the )?(?:pdf|report)|where is (?:the|my) (?:pdf|report))\b/;
const MORE = /\b(?:more|other|aur|alternative|alternate|another|different)\s+(?:options?|partners?|choices?|alternatives?|names?|companies|providers?|suggestions?)\b|\balternatives?\s+for\b|\bmore for\b|^more\b/;
const GREETING = /^(?:hi+|hey+|hello+|helo|hallo|hlo|namaste|namaskar|namaskaram|hola|yo|good (?:morning|afternoon|evening|day)|gm|greetings|salaam|sat sri akal|vanakkam)\b/;
/** Thanks and short acknowledgements also get the "greeting" label; the pipeline answers them differently. */
export const THANKS = /^(?:thanks?|thank you|thank u|thanku|thx|tx|ty|tysm|shukriya|dhanyavaa?d|ok+|okay|k|cool|great|nice|perfect|super|awesome|got it|noted|done|fine|alright|all right|yes|yeah|yep|no|nope|haan|ji|theek hai|thik hai)\b/;
const SHIPPING_WORDS =
  /\b(?:export\w*|ship|shipping|shipment|send|move|transport|freight|cargo|consignment|container|containers|by sea|by air|by road|port|customs|clearance|warehouse|storage|truck|trucks|forwarder|incoterm|fob|cif|dap|tonnes?|tons?|goods)\b/;

/** How strongly a message reads as a shipment brief: 0 means not at all. */
export function shipmentSignal(normalized: string): { score: number; facts: number } {
  const places = findPlaces(normalized).length;
  const qty = parseQuantity(normalized) != null;
  const category = parseCategory(normalized) !== 'general';
  const words = SHIPPING_WORDS.test(normalized);
  const i = localParse(normalized);
  const facts = [i.commodity, i.quantity, i.origin, i.destination].filter(Boolean).length;
  const score = (qty ? 2 : 0) + Math.min(places, 2) + (words ? 1 : 0) + (category ? 1 : 0);
  return { score, facts };
}

/** The rules. Null means no rule placed the message. */
export function classifyRules(raw: string, ctx: ClassifyContext): Label | null {
  const t = normalize(raw).text.replace(/[^\p{L}\p{N}\s?'/-]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return ctx.waiting ? 'answer' : 'help';
  if (NEW.test(t)) return 'new';
  if (HELP.test(t)) return 'help';
  if (RESEND.test(t)) return 'resend';
  if (MORE.test(t)) return 'more_options';

  const { score, facts } = shipmentSignal(t);
  if (ctx.waiting) {
    // A whole new brief while a question is open starts over; anything else answers it.
    return facts >= 3 ? 'shipment_query' : 'answer';
  }
  if (score >= 2 || facts >= 2 || (SHIPPING_WORDS.test(t) && facts >= 1)) return 'shipment_query';
  if ((GREETING.test(t) || THANKS.test(t)) && t.split(' ').length <= 6) return 'greeting';
  return null;
}
