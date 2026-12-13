/**
 * Normalisation: one step before classification and parsing, on the same pipeline.
 *
 * It rewrites how people actually type on WhatsApp into the English the rules parser
 * (src/autopilot/localParser.ts) already reads, and records what it assumed:
 * - emoji, zero-width characters and smart quotes go;
 * - common misspellings are corrected, and place names within one or two letters of a
 *   gazetteer name snap to it ("hamburgg", "roterdam");
 * - Hinglish word order becomes English ("Pune se Hamburg tak" → "from pune to hamburg",
 *   "maal" → "goods", "bhejna hai" ends the clause, "godown" → "warehouse");
 * - container counts become tonnes at the planner's 20 t per 20ft ("50 containers").
 * Pure, so it is tested directly.
 */
import { PLACES, findPlaces } from '../src/autopilot/gazetteer';
import { parseQuantity } from '../src/autopilot/localParser';
import { TONNES_PER_20FT } from '../src/autopilot/planner';

export interface Normalized {
  text: string;
  notes: string[];
}

/** Whole-word misspellings seen in shipping chat. Keys are regex sources, matched on word boundaries. */
const TYPOS: [string, string][] = [
  ['defen[cs]e?|defnce|defance|defens', 'defence'],
  ['mill?itt?ary|militry|militery|millitry', 'military'],
  ['equi?p?e?ments?|equipmnts?|equpments?|eqipments?|equipement|equiptment', 'equipment'],
  ['amm?unn?ations?|amunitions?|amunation', 'ammunition'],
  ['explossives?|explosivs|explosive', 'explosives'],
  ['pharama|farma|pharmacutical', 'pharma'],
  ['medecines?|medicens?', 'medicines'],
  ['chemcials?|chemicles?|chemikals?', 'chemicals'],
  ['cont[ae]i?ne?rs|contianers|conatiners|containrs|cntrs|ctrs|cntainers', 'containers'],
  ['cont[ae]i?ne?r|contianer|conatiner|containr|cntr|ctr|cntainer', 'container'],
  ['tonn?s|tonns|tones|tonnes|tonne|tonn|tns', 'tonnes'],
  ['shipmnt|shipmant|shipement', 'shipment'],
  ['expot|exprt|exort|exprot|exporting', 'export'],
  ['ware ?hose|warehoue|wherehouse|werehouse|warehous|wearhouse|warhouse|godown|godam|gowdown', 'warehouse'],
  ['storge|storag|storeage', 'storage'],
  ['frm|fron', 'from'],
  ['tto', 'to'],
  ['bysea|by-sea|by see|via see|via sea|via ship|sea route|seaway|by ocean|samundar se|samudri rasta se|jahaz se|jahaj se|ship se', 'by sea'],
  ['byair|by-air|via air|air se|plane se|flight se|hawai jahaz se', 'by air'],
  ['by trucks?|truck se|road se|sadak se', 'by road'],
  ['nava sheva|nhavasheva|nhava-sheva|nhava shewa|nava shiva|nhava shiva|navasheva', 'nhava sheva'],
  ['le harve|lehavre|le havere|le havr|la havre|le-havre|lehavere', 'le havre'],
  ['poona', 'pune'],
  ['madrass?', 'chennai'],
  ['marseilles|marsielle|marsaille|marseile', 'marseille'],
];

/** Hindi / Hinglish shipping words into English the parser reads. */
const HINGLISH: [RegExp, string][] = [
  [/\b(maal|maals|saman|samaan|saaman)\b/g, 'goods'],
  [/\b(chahiye|chaiye|chahie|chahye)\b/g, 'need'],
  [/\b(ke liye|ke liy|k liye)\b/g, 'for'],
  [/\b(aur)\b/g, 'and'],
  // A few cargo words, so the brief and the partners' "cargo" field read in English.
  [/\b(chawal|chaawal)\b/g, 'rice'],
  [/\b(kapas)\b/g, 'cotton'],
  [/\b(masale|masala)\b/g, 'spices'],
  [/\b(dawai|dawaiyan|dawaiyaan|dawa)\b/g, 'medicines'],
  [/\b(kapda|kapde|kapada)\b/g, 'textiles'],
  [/\b(din)\b/g, 'days'],
  [/\b(hafte|hafta|hafton)\b/g, 'weeks'],
  [/\b(mahine|mahina)\b/g, 'months'],
  // "30 days for" (from "30 din ke liye") reads as the parser's "for 30 days".
  [/\b(\d+)\s+(days?|weeks?|months?)\s+for\b/g, 'for $1 $2'],
  // A Hindi verb ends the clause: "500 ton steel pipes bhejna hai" → "500 t steel pipes."
  [/\s*\b(bhejna|bhejni|bhejne|bhejana|bhejo|bhej|bhijwana|bhejwana|bhejvana|export karna|ship karna|bhejenge|bhejna chahte|bhejna chahta)\b(\s+(hai|h|he|hain|ha|tha|karna|chahte|chahta|chahti|hoga|hai\?))*/g, '.'],
];

/** Words that are never place typos, however close they look. */
const NOT_PLACES = new Set(['parts', 'ports', 'merlin', 'hamburger', 'chennel', 'nagging', 'berlins']);

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

const SINGLE_WORD_ALIASES = [...new Set(PLACES.flatMap((p) => p.aliases).filter((a) => !a.includes(' ') && a.length >= 6))];

/** Snap a misspelt place name to the gazetteer: one letter off for short names, two for long ones. */
export function fixPlaceTypos(text: string): string {
  return text.replace(/\b[a-z]{5,}\b/g, (w) => {
    if (NOT_PLACES.has(w) || SINGLE_WORD_ALIASES.includes(w)) return w;
    let best: string | null = null;
    let bestD = Infinity;
    for (const alias of SINGLE_WORD_ALIASES) {
      if (Math.abs(alias.length - w.length) > 2) continue;
      const d = levenshtein(w, alias);
      const max = alias.length >= 8 ? 2 : 1;
      if (d <= max && d < bestD) {
        best = alias;
        bestD = d;
      }
    }
    return best ?? w;
  });
}

/** "Pune se Hamburg tak", "Hamburg ko": mark the place before each postposition. */
function hinglishDirections(t: string): string {
  let out = t;
  // Right to left, so earlier indices stay valid while the text changes.
  const hits = findPlaces(out).sort((a, b) => b.index - a.index);
  for (const h of hits) {
    const end = h.index + h.alias.length;
    const after = out.slice(end);
    const se = /^\s+(se|sey|say|seh)\b/.exec(after);
    const tak = /^\s+(tak|tk|taq|ko|ku|bhejna|me|mein|main)\b/.exec(after);
    if (se) out = `${out.slice(0, h.index)}from ${h.alias}${after.slice(se[0].length)}`;
    else if (tak) out = `${out.slice(0, h.index)}to ${h.alias}${after.slice(tak[0].length)}`;
  }
  // Places outside the gazetteer still read the same way, for the Claude parser.
  out = out.replace(/\b([a-z]{3,}) (?:se|sey) ([a-z]{3,}) (?:tak|tk)\b/g, 'from $1 to $2');
  return out;
}

const CONTAINERS = /\b(\d{1,4})\s*(?:[x×*]\s*)?(?:(?:20|40)\s*(?:ft|feet|foot|')\s*)?(?:containers?|boxes|teus?|fcls?)\b|\b(\d{1,4})\s*(?:[x×*]\s*)?(?:20|40)\s*(?:ft|feet|foot|')(?!\w)/;

export function normalize(raw: string): Normalized {
  const notes: string[] = [];
  let t = raw
    .normalize('NFKC')
    // Zero-width joiners and emoji variation selectors, written as escapes (an alternation, not a class: they combine).
    .replace(/\u200B|\u200C|\u200D|\uFE0E|\uFE0F/g, '')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/[‘’`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .toLowerCase();

  // "1k tons", "1.5k t" and "2 lakh kg".
  t = t.replace(/\b(\d+(?:\.\d+)?)\s*k\s+(tonnes?|tons?|t|mt|kgs?)\b/g, (_, n, u) => `${Math.round(Number(n) * 1000)} ${u}`);
  t = t.replace(/\b(\d+(?:\.\d+)?)\s*(lakh|lac|lakhs)\s+(kgs?|kilos?|kilograms?)\b/g, (_, n, __, u) => `${Math.round(Number(n) * 100000)} ${u}`);
  // "1000ton", "1000mt": glue the unit on with a space.
  t = t.replace(/\b(\d+)(tonnes?|tons?|mt|kgs?)\b/g, '$1 $2');

  for (const [src, to] of TYPOS) t = t.replace(new RegExp(`\\b(?:${src})\\b`, 'g'), to);
  // "ton" alone is the parser's word already; "1000 ton" stays as it is.
  t = fixPlaceTypos(t);
  for (const [re, to] of HINGLISH) t = t.replace(re, to);
  t = hinglishDirections(t);

  // Container counts, when no weight was given: the planner's own 20 t per 20ft unit.
  if (parseQuantity(t) == null) {
    const m = CONTAINERS.exec(t);
    const n = m ? Number(m[1] ?? m[2]) : 0;
    if (m && n > 0) {
      const tonnes = n * TONNES_PER_20FT;
      // The weight takes the count's place, so "50 containers basmati rice" still reads as cargo; the count goes last.
      t = `${t.slice(0, m.index)}${tonnes} t${t.slice(m.index + m[0].length)}, in ${n} containers`;
      notes.push(
        /\b40\s*(?:ft|feet|foot|')/.test(m[0])
          ? `${n} × 40ft container${n === 1 ? '' : 's'} read as ${tonnes.toLocaleString('en-IN')} t, at an assumed ${TONNES_PER_20FT} t each. The plan counts 20ft units: send the real weight, and confirm the equipment with your forwarder.`
          : `${n} container${n === 1 ? '' : 's'} read as ${tonnes.toLocaleString('en-IN')} t, at ${TONNES_PER_20FT} t per 20ft container (assumed; send the real weight to change it).`,
      );
    }
  }

  t = t
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/([.])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return { text: t, notes };
}

/** Emoji-free, lower-case, single-spaced: for matching commands and answers. */
export function simplify(text: string): string {
  return normalize(text)
    .text.replace(/[^\p{L}\p{N}\s/-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
