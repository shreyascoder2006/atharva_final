/**
 * The report model: the Script and the compliance report, turned into everything the
 * WhatsApp message and the PDF show. Pure and deterministic: the same brief gives the
 * same model, byte for byte.
 *
 * Nothing here is invented. Recommended partners are exactly buildScript(...).requests;
 * alternates and the "why" come from the same matching query the Autopilot ran
 * (match, whyRecommended); every number is the provider's own demo data. Contacts are
 * the directory's contact role, never a person, phone number or email.
 */
import { GUIDANCE_LABEL, LICENCE_FLAG, type ComplianceItem, type ComplianceReport, type Rag } from '../../src/autopilot/compliance/engine';
import type { WhoProvides } from '../../src/autopilot/compliance/rules';
import { match, scoreProvider, whyRecommended, type MatchQuery } from '../../src/autopilot/matching';
import { describeUnits } from '../../src/autopilot/planner';
import type { Script } from '../../src/autopilot/script';
import { GATE_LABEL } from '../../src/autopilot/summary';
import { GATE_IDS, type Answers, type GateId, type StageId } from '../../src/autopilot/types';
import { CAPABILITY_LABEL, CATEGORY_LABEL, PROVIDER_BY_ID, providerCurrency, type Provider } from '../../src/data/providers';
import { showUsd } from '../../src/lib/money';

export const DEMO_LABEL = 'Demo network · fictional company';
export const DEMO_FOOTER = 'Demo network: fictional companies';
export { GUIDANCE_LABEL, LICENCE_FLAG };

export interface PartnerCard {
  id: string;
  name: string;
  categoryLabel: string;
  city: string;
  country: string;
  /** A role at the company ("Dispatch desk"), never a person. */
  contact: string;
  responseHrs: number;
  responseText: string;
  onTimePct: number;
  rating: number;
  capacityText: string | null;
  priceBand: string;
  pricePer: Provider['price']['per'];
  /** Transit days, or typical clearance hours. */
  timingText: string | null;
  capabilities: string[];
  badges: string[];
  score: number;
  why: string;
  /** Trucks allocated to this fleet, for a transporter. */
  units?: number;
  label: typeof DEMO_LABEL;
}

export interface DocRow {
  title: string;
  authority: string;
  status: string;
  owner: string;
  blocking: boolean;
}

export interface StageSection {
  n: number;
  gate: GateId;
  name: string;
  /** Who: GATE_LABEL, or the on-carriage partners' category. */
  label: string;
  leg: string;
  covered: boolean;
  recommended: PartnerCard[];
  alternates: PartnerCard[];
  /** Every other match in score order, for "more options". */
  moreIds: string[];
  shared: { label: string; value: string }[];
  withheld: string[];
  documents: DocRow[];
  rag: Rag | null;
  licenceFlag: boolean;
  cost: { low: string; high: string; basis: string; currency: string } | null;
  allocationText: string | null;
}

export interface ComplianceRow extends DocRow {
  id: string;
  display: string;
  next: string;
  verify: boolean;
  stage: StageId;
}

export interface SequenceStep {
  n: number;
  title: string;
  detail: string;
  after: string | null;
}

export interface ReportModel {
  ref: string;
  query: string;
  headline: string;
  brief: { label: string; value: string }[];
  notes: string[];
  units: string;
  route: { from: string; to: string; mode: string }[];
  compliance: {
    rag: Rag;
    canBook: boolean;
    licenceFlag: boolean;
    blockers: ComplianceRow[];
    rows: ComplianceRow[];
    guidance: string;
  };
  stages: StageSection[];
  sequence: SequenceStep[];
  nextSteps: string;
  appUrl: string;
  /** True while the directory is the demo one. */
  demo: boolean;
}

const CATEGORY_NAME: Record<string, string> = {
  general: 'General cargo',
  defence_military: 'Defence / military (controlled)',
  explosives: 'Explosives (IMDG Class 1)',
  hazardous: 'Hazardous',
  perishable: 'Perishable',
  pharma: 'Pharma',
};

const OWNER: Record<WhoProvides, string> = {
  exporter: 'You (exporter)',
  cha: 'Customs broker (CHA)',
  forwarder: 'Forwarder',
  transporter: 'Transporter',
  authority: 'Licensing authority',
  buyer: 'Buyer / end user',
  importer: 'Importer',
  insurer: 'Insurer',
};

const STATUS: Record<ComplianceItem['status'], string> = {
  provided: 'On file',
  drafted: 'Drafted',
  uploaded: 'Uploaded, not verified',
  pending: 'Pending',
  with_partner: 'With partner',
};

/** Which compliance stages a gate's partner needs documents from. */
const GATE_DOCS: Record<GateId, StageId[]> = {
  first_mile: ['first_mile'],
  export_customs: ['compliance', 'export_customs'],
  ocean: ['ocean'],
  import_customs: ['destination'],
  on_carriage: [],
  warehousing: ['warehousing'],
};

export const fmtT = (t: number) => t.toLocaleString('en-IN');

export function responseText(hrs: number): string {
  return hrs < 1 ? `~${Math.round(hrs * 60)} min` : `~${hrs} h`;
}

function capacityText(p: Provider): string | null {
  switch (p.category) {
    case 'transporter':
      return p.kind === 'driver' ? '1 truck (owner-driver)' : `${p.capacity} trucks`;
    case 'warehouse':
      return `${fmtT(p.capacity)} t space`;
    case 'shipping_line':
      return `${fmtT(p.capacity)} TEU per sailing`;
    case 'barge':
      return `${fmtT(p.capacity)} TEU per barge`;
    default:
      return null;
  }
}

function timingText(p: Provider): string | null {
  if (p.transitDays != null) return `${p.transitDays} days in transit`;
  if (p.customsHrs != null) return `clears in ~${p.customsHrs} h`;
  return null;
}

export function priceBand(p: Provider): string {
  const cur = providerCurrency(p);
  return `${showUsd(p.price.low, cur)}–${showUsd(p.price.high, cur)}`;
}

export function partnerCard(p: Provider, q: MatchQuery | undefined, units?: number): PartnerCard {
  return {
    id: p.id,
    name: p.name,
    categoryLabel: CATEGORY_LABEL[p.category],
    city: p.city,
    country: p.country,
    contact: p.contact,
    responseHrs: p.responseHrs,
    responseText: responseText(p.responseHrs),
    onTimePct: p.onTimePct,
    rating: p.rating,
    capacityText: capacityText(p),
    priceBand: priceBand(p),
    pricePer: p.price.per,
    timingText: timingText(p),
    capabilities: p.capabilities.map((c) => CAPABILITY_LABEL[c]),
    badges: p.badges,
    score: scoreProvider(p, q?.prefers),
    why: q ? whyRecommended(p, q) : '',
    units,
    label: DEMO_LABEL,
  };
}

/** "SCOMET authorisation" stays as it is; "Fumigation certificate" becomes "fumigation certificate". */
const lcFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

function nextAction(i: ComplianceItem): string {
  const r = i.rule;
  if (i.status === 'provided' || i.status === 'drafted') return r.note;
  if (i.status === 'uploaded') return 'Uploaded. Have your customs broker confirm it.';
  if (r.fields) return `Add it to your exporter profile on One Shipment (${r.authority}).`;
  if (r.document?.kind === 'draft') return 'One Shipment drafts it from the brief; you complete the buyer and the value.';
  if (r.document?.kind === 'upload') {
    switch (r.whoProvides) {
      case 'authority':
        return `Apply to ${r.authority}, then upload the ${lcFirst(r.document.name)} when it is issued.`;
      case 'buyer':
        return `Ask the buyer to have the end user sign it, then upload it.`;
      case 'importer':
        return `Ask the importer to obtain it before the cargo arrives, then upload it.`;
      case 'forwarder':
        return `Your forwarder prepares it; check it and upload it.`;
      case 'cha':
        return `Your customs broker obtains it from the port; upload it when issued.`;
      default:
        return `Prepare it and upload it (${r.note.replace(/\.$/, '')}).`;
    }
  }
  return r.whoProvides === 'exporter' ? `You prepare it: ${r.note}` : `${OWNER[r.whoProvides]} handles it: ${r.note}`;
}

function complianceRow(i: ComplianceItem): ComplianceRow {
  return {
    id: i.rule.id,
    title: i.rule.title,
    authority: i.rule.authority,
    status: STATUS[i.status],
    display: i.display,
    owner: OWNER[i.rule.whoProvides],
    next: nextAction(i),
    blocking: i.blocksDispatch,
    verify: i.rule.verify,
    stage: i.rule.stage,
  };
}

const list = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export interface ReportInput {
  ref: string;
  /** The message as received. */
  query: string;
  script: Script;
  /** evaluate(intent, answers): what this sender still has to provide. */
  compliance: ComplianceReport;
  answers: Answers;
  appUrl: string;
}

export function buildReportModel(input: ReportInput): ReportModel {
  const { ref, query, script, compliance, answers, appUrl } = input;
  const { intent, plan } = script;
  const pol = intent.exportPort;
  const pod = intent.importPort;
  const air = intent.services.includes('air_freight');
  const units = describeUnits(plan.units);
  const modeWord = intent.mainMode ?? (air ? 'air' : 'sea');
  const onCarriageMode = plan.onCarriage === 'inland_waterway_seine' ? 'Barge (Seine)' : plan.onCarriage === 'rail' ? 'Rail' : 'Road';

  const rows = compliance.items.map(complianceRow);
  const planned = new Set(plan.stages.flatMap((s) => s.gates));
  const gates = GATE_IDS.filter((g) => planned.has(g));

  const legOf: Record<GateId, string> = {
    first_mile: `${intent.origin?.name ?? 'Origin'} → ${pol?.name ?? 'port of loading'}`,
    export_customs: `at ${pol?.name ?? 'the port of loading'}`,
    ocean: `${pol?.name ?? 'Port of loading'} → ${pod?.name ?? 'port of discharge'}`,
    import_customs: `at ${pod?.name ?? 'the port of discharge'}`,
    on_carriage: `${pod?.name ?? 'Port'} → ${intent.destination?.name ?? 'destination'} by ${onCarriageMode.toLowerCase()}`,
    warehousing: intent.warehousing ? `${intent.warehousing.region}${intent.warehousing.nearFactory ? ', near the factory' : ''}` : 'Destination',
  };
  const nameOf: Record<GateId, string> = {
    first_mile: 'First mile',
    export_customs: 'Export clearance',
    ocean: air ? 'Air freight' : 'Ocean freight',
    import_customs: 'Import clearance',
    on_carriage: 'On-carriage',
    warehousing: 'Storage',
  };

  const stages: StageSection[] = gates.map((gate, idx) => {
    const req = script.requests[gate];
    const q = script.queries?.[gate];
    const ranked = q ? match(q) : [];
    const ids = new Set(req?.recipients.map((r) => r.id) ?? []);
    const recommended = (req?.recipients ?? []).map((r) => partnerCard(PROVIDER_BY_ID[r.id], q, r.units));
    const others = ranked.filter((m) => !ids.has(m.provider.id));
    const first = req?.recipients[0] ? PROVIDER_BY_ID[req.recipients[0].id] : null;
    const cur = first ? providerCurrency(first) : 'INR';
    const trucks = recommended.filter((c) => c.units != null);
    return {
      n: idx + 1,
      gate,
      name: nameOf[gate],
      label: gate === 'on_carriage' && first ? CATEGORY_LABEL[first.category] : GATE_LABEL[gate],
      leg: legOf[gate],
      covered: !!req,
      recommended,
      alternates: others.slice(0, 2).map((m) => partnerCard(m.provider, q)),
      moreIds: others.map((m) => m.provider.id),
      shared: (req?.shared ?? []).filter((s) => s.label !== 'Status'),
      withheld: req?.withheld ?? [],
      documents: rows.filter((r) => GATE_DOCS[gate].includes(r.stage)).map(({ title, authority, status, owner, blocking, display }) => ({ title, authority, status: display || status, owner, blocking })),
      rag: req?.rag ?? null,
      licenceFlag: req?.licenceFlag ?? false,
      cost: req ? { low: showUsd(req.costRange.low, cur), high: showUsd(req.costRange.high, cur), basis: req.costRange.basis, currency: cur } : null,
      allocationText: trucks.length ? `${trucks.reduce((a, c) => a + (c.units ?? 0), 0)} trucks: ${trucks.map((c) => `${c.name} ${c.units}`).join(', ')}` : null,
    };
  });

  const route: ReportModel['route'] = [];
  if (intent.services.includes('first_mile_transport') && intent.origin && pol) route.push({ from: intent.origin.name, to: pol.name, mode: 'Road' });
  if (pol && pod && (intent.services.includes('ocean_freight') || air)) route.push({ from: pol.name, to: pod.name, mode: air ? 'Air' : 'Sea' });
  if (intent.services.includes('on_carriage') && pod && intent.destination) route.push({ from: pod.name, to: intent.destination.name, mode: onCarriageMode });
  if (intent.warehousing) route.push({ from: intent.warehousing.region, to: intent.warehousing.durationDays ? `${intent.warehousing.durationDays} days` : 'duration to be confirmed', mode: 'Storage' });

  const place = (p: typeof intent.origin, kind = true) => (p ? `${p.name}${kind && p.kind !== 'city' && p.kind !== 'port' ? ` ${p.kind}` : ''}${p.region ? `, ${p.region}` : ''}${p.assumed ? ' (assumed)' : ''}` : 'Not given');
  const brief: ReportModel['brief'] = [
    { label: 'Cargo', value: intent.commodity || 'Not given' },
    { label: 'Category', value: CATEGORY_NAME[intent.cargoCategory] },
    { label: 'Quantity', value: intent.quantity ? `${fmtT(intent.quantity.value)} t` : 'Not given' },
    { label: 'Units', value: units },
    { label: 'Main leg', value: intent.mainMode ? intent.mainMode[0].toUpperCase() + intent.mainMode.slice(1) : 'Not given' },
    { label: 'From', value: place(intent.origin) },
    { label: 'Port of loading', value: place(pol, false) },
    { label: 'Port of discharge', value: place(pod, false) },
    { label: 'To', value: place(intent.destination) },
  ];
  if (plan.onCarriage) brief.push({ label: 'On-carriage', value: `${onCarriageMode}${answers.onCarriage || intent.onCarriage?.chosen ? '' : ' (default, not chosen)'}` });
  if (intent.warehousing) brief.push({ label: 'Storage', value: legOf.warehousing + (intent.warehousing.durationDays ? `, ${intent.warehousing.durationDays} days` : ', duration to be confirmed') });
  if (answers.equipmentType) brief.push({ label: 'Equipment type', value: answers.equipmentType[0].toUpperCase() + answers.equipmentType.slice(1) });
  if (answers.cargoForm) brief.push({ label: 'Cargo form', value: answers.cargoForm === 'container' ? 'Containerised' : 'Out of gauge (break-bulk / RoRo)' });
  if (answers.containsExplosives != null) brief.push({ label: 'Explosives', value: answers.containsExplosives ? 'Yes, IMDG Class 1' : 'None' });
  brief.push({ label: 'Ready', value: answers.readyDate ?? 'To be confirmed' });
  brief.push({ label: 'Incoterm', value: answers.incoterm ?? 'To be confirmed' });

  const blockers = rows.filter((r) => r.blocking);
  const licences = blockers.filter((r) => !['iec', 'gst', 'ad'].includes(r.id));
  const profile = blockers.filter((r) => ['iec', 'gst', 'ad'].includes(r.id));
  const st = (g: GateId) => stages.find((s) => s.gate === g && s.covered);
  const names = (g: GateId) => list(st(g)?.recommended.map((c) => c.name) ?? []);

  const sequence: SequenceStep[] = [];
  const push = (title: string, detail: string, after: string | null) => sequence.push({ n: sequence.length + 1, title, detail, after });
  if (licences.length) push('Start the licences now', `${list(licences.map((l) => l.title))}. These take longest; nothing is booked or dispatched until they clear.`, null);
  if (profile.length) push('Put your registrations on file', `${list(profile.map((p) => p.title))}: the customs broker needs them to file.`, null);
  const early = (['first_mile', 'export_customs'] as GateId[]).filter(st);
  if (early.length)
    push(
      early.length === 2 ? 'Contact the transporters and the export customs broker together' : `Contact the ${early[0] === 'first_mile' ? 'transporters' : 'export customs broker'}`,
      early.map((g) => `${nameOf[g]}: ${names(g)}`).join('. ') + '.',
      licences.length ? `Quotes can go out now, marked "${LICENCE_FLAG}"; dispatch waits for step 1.` : null,
    );
  if (st('ocean')) push(`Send the ${air ? 'air' : 'ocean'} freight request`, `${names('ocean')}, for ${legOf.ocean}.`, early.length ? 'Once the export broker confirms the port of loading.' : null);
  const late = (['import_customs', 'on_carriage', 'warehousing'] as GateId[]).filter(st);
  if (late.length) push('Line up the destination side before the vessel sails', late.map((g) => `${nameOf[g]}: ${names(g)}`).join('. ') + '.', st('ocean') ? 'Once a sailing is booked.' : null);
  if (blockers.length) push('Book and dispatch', `Only when the ${blockers.length} blocking item${blockers.length === 1 ? '' : 's'} above ${blockers.length === 1 ? 'is' : 'are'} cleared.`, 'Every earlier step.');

  const nextBits: string[] = [];
  if (licences.length) nextBits.push(`clear ${licences.length === 1 ? licences[0].title : 'the export licences'}`);
  else if (profile.length) nextBits.push('put your IEC, GSTIN and AD code on file');
  if (early.length === 2) nextBits.push('then the transporter and the export broker together');
  else if (early.length) nextBits.push(`then the ${early[0] === 'first_mile' ? 'transporter' : 'export broker'}`);
  if (st('ocean')) nextBits.push(`then the ${air ? 'air' : 'ocean'} freight request`);
  if (late.length) nextBits.push('then the destination partners before the vessel sails');
  const nextSteps = nextBits.length ? nextBits.join(', ').replace(/^./, (c) => c.toUpperCase()) + '.' : 'Nothing to book yet.';

  return {
    ref,
    query,
    headline: `${intent.quantity ? `${fmtT(intent.quantity.value)} t` : 'Quantity to confirm'} ${intent.commodity || 'cargo'} · ${intent.origin?.name ?? '?'} → ${intent.destination?.name ?? '?'} · ${units} · ${modeWord}`,
    brief,
    notes: intent.notes,
    units,
    route,
    compliance: { rag: compliance.rag, canBook: compliance.canBook, licenceFlag: compliance.licenceFlag, blockers, rows, guidance: GUIDANCE_LABEL },
    stages,
    sequence,
    nextSteps,
    appUrl,
    demo: true,
  };
}

/** Every partner the report recommends, gate by gate: exactly buildScript's recipients. */
export function recommendedIds(m: ReportModel): Partial<Record<GateId, string[]>> {
  return Object.fromEntries(m.stages.filter((s) => s.covered).map((s) => [s.gate, s.recommended.map((c) => c.id)]));
}
