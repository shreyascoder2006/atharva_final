/**
 * Every synthetic dataset in the prototype, as plain tables, for `npm run export:data`
 * (scripts/export-synthetic-data.mjs), which writes them to data/synthetic/*.xlsx.
 *
 * Not used by the app. All of it is fictional demo data: companies, people, vehicles,
 * prices, statistics and documents were made up for the prototype.
 */
import { DEMO_EXPORTER, RULES } from '@/autopilot/compliance/rules';
import { PLACES as GAZETTEER } from '@/autopilot/gazetteer';
import { BUYERS, INVOICE_LINES } from '@/autopilot/integrations/tally';
import { localParse } from '@/autopilot/localParser';
import { SCENARIOS } from '@/autopilot/scenarios';
import { buildScript } from '@/autopilot/script';
import * as books from './books';
import * as comms from './comms';
import * as finance from './finance';
import * as fleet from './fleet';
import * as glossary from './glossary';
import * as lanes from './lanes';
import * as partners from './partners';
import * as portfolio from './portfolio';
import { CAPABILITY_LABEL, CATEGORY_LABEL, PROVIDERS } from './providers';
import * as shipment from './shipment';
import * as xray from './xray';

export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;
export interface Sheet {
  name: string;
  rows: Row[];
}
export interface Workbook {
  file: string;
  title: string;
  sheets: Sheet[];
}

const flat = (v: unknown): Cell => {
  if (v == null) return null;
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
  if (Array.isArray(v) && v.every((x) => x == null || typeof x !== 'object')) return v.join(', ');
  return JSON.stringify(v);
};

/** One level of nesting becomes "parent.child" columns; deeper values stay JSON. */
export function toRow(o: Record<string, unknown>): Row {
  const row: Row = {};
  for (const [k, v] of Object.entries(o)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k2, v2] of Object.entries(v as Record<string, unknown>)) row[`${k}.${k2}`] = flat(v2);
    else row[k] = flat(v);
  }
  return row;
}

/** Any exported value as rows: arrays, records of objects, records of values. Functions are skipped. */
export function rowsOf(v: unknown): Row[] | null {
  if (typeof v === 'function' || v == null) return null;
  if (Array.isArray(v)) {
    if (!v.length) return null;
    return v.map((x, i) => (x && typeof x === 'object' && !Array.isArray(x) ? toRow(x as Record<string, unknown>) : { '#': i + 1, value: flat(x) }));
  }
  if (typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>);
    if (!entries.length) return null;
    if (entries.every(([, x]) => x && typeof x === 'object' && !Array.isArray(x))) return entries.map(([key, x]) => ({ key, ...toRow(x as Record<string, unknown>) }));
    return entries.map(([key, x]) => ({ key, value: flat(x) }));
  }
  return [{ value: flat(v) }];
}

/** "BOOKING_STAGES" → "Booking stages". */
const label = (name: string) => (/^[A-Z0-9_]+$/.test(name) ? name.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : name);

function moduleBook(file: string, title: string, mod: Record<string, unknown>): Workbook {
  const sheets = Object.entries(mod)
    // Lookup tables keyed by id repeat a list that is already exported.
    .filter(([name]) => !/_BY_[A-Z]+$/.test(name))
    .map(([name, v]) => ({ name: label(name), rows: rowsOf(v) }))
    .filter((s): s is Sheet => !!s.rows?.length);
  return { file, title, sheets };
}

function partnerNetwork(): Workbook {
  const row = (p: (typeof PROVIDERS)[number]) => ({
    id: p.id,
    name: p.name,
    category: CATEGORY_LABEL[p.category],
    kind: p.kind ?? null,
    city: p.city,
    country: p.country,
    serves: p.serves.join(', '),
    capabilities: p.capabilities.map((c) => CAPABILITY_LABEL[c]).join(', '),
    badges: p.badges.join(', '),
    'response (h)': p.responseHrs,
    'on time (%)': p.onTimePct,
    rating: p.rating,
    capacity: p.capacity,
    'vehicle no.': p.vehicleNo ?? null,
    'price low': p.price.low,
    'price high': p.price.high,
    'price per': p.price.per,
    'transit (days)': p.transitDays ?? null,
    'g CO2e per t-km': p.gPerTkm ?? null,
    'customs (h)': p.customsHrs ?? null,
    'demurrage rate': p.demurrageRate ?? null,
    contact: p.contact,
  });
  const cats = [...new Set(PROVIDERS.map((p) => p.category))];
  return {
    file: 'partner-network.xlsx',
    title: 'Demo partner network: transporters, brokers, forwarders, lines, barges, warehouses',
    sheets: [
      { name: 'All partners', rows: PROVIDERS.map(row) },
      ...cats.map((c) => ({ name: CATEGORY_LABEL[c], rows: PROVIDERS.filter((p) => p.category === c).map(row) })),
      { name: 'Summary', rows: cats.map((c) => ({ category: CATEGORY_LABEL[c], partners: PROVIDERS.filter((p) => p.category === c).length, countries: [...new Set(PROVIDERS.filter((p) => p.category === c).map((p) => p.country))].join(', ') })) },
    ],
  };
}

const ANSWERS = { cargoForm: 'container', containsExplosives: false, incoterm: 'CIF' } as const;

function scenarioBook(): Workbook {
  const plans: Row[] = [];
  const intents: Row[] = [];
  for (const sc of SCENARIOS) {
    const intent = localParse(sc.prompt);
    const s = buildScript(intent, ANSWERS);
    intents.push({
      scenario: sc.id,
      commodity: intent.commodity,
      category: intent.cargoCategory,
      tonnes: intent.quantity?.value ?? null,
      origin: intent.origin ? `${intent.origin.name} (${intent.origin.kind})` : null,
      'port of export': intent.exportPort ? `${intent.exportPort.name} ${intent.exportPort.locode ?? ''}`.trim() : null,
      'port of discharge': intent.importPort ? `${intent.importPort.name} ${intent.importPort.locode ?? ''}`.trim() : null,
      destination: intent.destination?.name ?? null,
      mode: intent.mainMode,
      services: intent.services.join(', '),
      'still to ask': intent.missing.join(', '),
      units: s.plan.units.kind === 'container20' ? `${s.plan.units.count} × 20ft` : 'Break-bulk',
      controlled: s.plan.controlled,
    });
    for (const st of s.steps) {
      if (st.kind !== 'approve') continue;
      const r = st.request;
      plans.push({
        scenario: sc.id,
        gate: r.gate,
        title: r.title,
        partners: r.recipients.map((x) => `${x.name}${x.units ? ` (${x.units})` : ''}`).join('; '),
        shared: r.shared.map((f) => `${f.label}: ${f.value}`).join(' | '),
        withheld: r.withheld.join(', '),
        'cost low': r.costRange?.low ?? null,
        'cost high': r.costRange?.high ?? null,
        basis: r.costRange?.basis ?? null,
        status: r.licenceFlag ? 'Subject to export licence' : 'Clear',
      });
    }
  }
  return {
    file: 'scenarios.xlsx',
    title: 'Ten autopilot scenarios: the prompts, what the offline reader takes from them, and every gate they open',
    sheets: [
      { name: 'Scenarios', rows: SCENARIOS.map((s, i) => ({ '#': i + 1, id: s.id, title: s.title, cargo: s.cargo, route: s.route, shows: s.shows, prompt: s.prompt })) },
      { name: 'Parsed briefs', rows: intents },
      { name: 'Gates and partners', rows: plans },
    ],
  };
}

export function workbooks(): Workbook[] {
  return [
    partnerNetwork(),
    scenarioBook(),
    { file: 'places.xlsx', title: 'Places the offline reader knows', sheets: [{ name: 'Gazetteer', rows: GAZETTEER.map((p) => toRow(p as unknown as Record<string, unknown>)) }] },
    {
      file: 'compliance-and-invoices.xlsx',
      title: 'Compliance rules, the demo exporter profile, and the demo invoice lines and buyers',
      sheets: [
        { name: 'Rules', rows: RULES.map((r) => toRow(r as unknown as Record<string, unknown>)) },
        { name: 'Demo exporter', rows: rowsOf(DEMO_EXPORTER) ?? [] },
        { name: 'Invoice lines', rows: Object.entries(INVOICE_LINES).flatMap(([category, ls]) => ls.map((l, i) => ({ category, line: i + 1, label: l.label, 'USD per tonne': l.rate }))) },
        { name: 'Buyers', rows: Object.entries(BUYERS).map(([code, b]) => ({ code, buyer: b.name, country: b.country })) },
      ],
    },
    moduleBook('shipments.xlsx', 'Flagship shipment, routes, milestones, documents, ports and feeds', shipment),
    moduleBook('fleet.xlsx', 'Fleet command shipments and ambient routes', fleet),
    moduleBook('portfolio.xlsx', 'Watchlist and trends', portfolio),
    moduleBook('partners-and-quotes.xlsx', 'Collaboration partners, quotes and priority presets', partners),
    moduleBook('finance.xlsx', 'Costs, demurrage and invoices', finance),
    moduleBook('bookings-filings-trips.xlsx', 'Sailings, bookings, filing stages and trucks', books),
    moduleBook('messages.xlsx', 'Message threads', comms),
    moduleBook('lanes.xlsx', 'Trade lanes', lanes),
    moduleBook('document-xray.xlsx', 'Document x-ray data', xray),
    moduleBook('glossary.xlsx', 'Glossary terms', glossary),
  ].filter((b) => b.sheets.length);
}
