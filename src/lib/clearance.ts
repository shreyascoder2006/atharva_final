/**
 * Compliance for a live shipment, arranged as the gates the cargo has to pass.
 *
 * Each requirement says what it is, who asks for it, who must act, and what on the record
 * proves it. State is derived from the same facts every other page reads, so clearing the
 * weight mismatch or uploading the e-BL moves this view too. Guidance, not legal advice.
 */
import { docState } from '@/components/dash/docState';
import { FLEET } from '@/data/fleet';
import { FLAGSHIP, type Role, type ShipmentId } from '@/data/shipment';
import { milestoneStatuses, type Schedule } from '@/lib/schedule';
import type { ShipmentState } from '@/store/shipment';

export type ReqState = 'done' | 'open' | 'blocked' | 'later';
export type GateId = 'factory' | 'customs' | 'loading' | 'arrival' | 'proceeds';

export interface Requirement {
  id: string;
  title: string;
  authority: string;
  /** Why it exists, in one plain sentence. */
  why: string;
  owner: Role | 'importer' | 'bank';
  state: ReqState;
  /** What on the record proves it, or what is missing. */
  evidence: string;
  doc?: string;
  fix?: 'xray';
}

export interface Gate {
  id: GateId;
  label: string;
  place: string;
  atH: number;
  passed: boolean;
  items: Requirement[];
}

const INDIA_EU = new Set<ShipmentId>(['SHP-2611-0482', 'SHP-2611-0519']);

export function clearance(id: ShipmentId, s: ShipmentState, schedule: Schedule): Gate[] {
  const def = FLEET[id];
  const st = milestoneStatuses(schedule, s.nowH, s.nowH);
  const done = (m: string) => st[m] === 'done';
  const at = (...ms: string[]) => {
    for (const m of ms) {
      const x = schedule.byId[m];
      if (x) return x.actualH ?? x.plannedH;
    }
    return s.nowH;
  };
  const air = def.unit.label === 'HAWB';
  const flag = id === FLAGSHIP;
  const eu = INDIA_EU.has(id);
  const doc = (d: string): { state: ReqState; evidence: string; doc: string } => {
    const meta = def.documents.find((x) => x.id === d)!;
    const v = docState(id, meta, s, st);
    return { state: v.tone === 'emerald' ? 'done' : v.tone === 'crimson' ? 'blocked' : 'open', evidence: `${meta.ref}, ${v.label.replace(' · ', ', ').toLowerCase()}`, doc: d };
  };
  const when = (ok: boolean, yes: string, no: string, else_: ReqState = 'later') => ({ state: ok ? ('done' as const) : else_, evidence: ok ? yes : no });

  const agreed = !flag || s.docsVerified;
  const leo = doc('sb');
  const gates: Gate[] = [
    {
      id: 'factory',
      label: 'Leave the factory',
      place: def.origin,
      atH: at('departFactory', 'pickup'),
      passed: done('departFactory') || done('pickup') || done('gateIn'),
      items: [
        { id: 'iec', title: 'Exporter registrations', authority: 'DGFT, GSTN, AD bank', why: 'IEC, GSTIN and the bank’s AD code let this company export through this port.', owner: 'exporter', state: 'done', evidence: 'On the exporter profile' },
        { id: 'lut', title: 'Letter of Undertaking', authority: 'GSTN', why: 'Ships without paying IGST first and claiming it back.', owner: 'exporter', state: 'done', evidence: 'Valid for FY 2026-27' },
        { id: 'screen', title: 'Denied-party and SCOMET check', authority: 'DGFT', why: 'Confirms neither the buyer nor the goods need an export licence.', owner: 'exporter', state: 'done', evidence: `Buyer screened, HS ${def.hsCode} not on the list` },
        ...(air
          ? [
              { id: 'coa', title: 'Certificate of analysis', authority: 'CDSCO, EU GDP', why: 'Shows the batch passed release testing.', owner: 'exporter' as const, ...doc('coa') },
              { id: 'temp', title: 'Temperature log', authority: 'EU GDP', why: 'Proves 2 to 8 °C was held from door to door.', owner: 'exporter' as const, ...doc('temp') },
            ]
          : [{ id: 'ewb', title: 'e-Way bill', authority: 'GSTN', why: 'Goods worth over ₹50,000 cannot move by road without it.', owner: 'transporter' as const, ...doc('ewb'), state: 'done' as const }]),
      ],
    },
    {
      id: 'customs',
      label: 'Customs, LEO',
      place: air ? 'Bengaluru air cargo' : flag ? 'JNPT' : 'Mundra',
      atH: at('leo', 'uld', 'loaded'),
      passed: leo.state === 'done',
      items: [
        {
          id: 'match',
          title: 'Invoice, packing list and bill agree',
          authority: 'Indian Customs',
          why: 'A weight or HS code that differs between papers triggers a hold.',
          owner: 'exporter',
          state: agreed ? 'done' : 'blocked',
          evidence: agreed ? 'All key fields reconcile' : 'Gross weight: 12,400 kg on the invoice, 12,850 kg on the packing list',
          fix: agreed ? undefined : 'xray',
          doc: 'ci',
        },
        { id: 'sb', title: 'Shipping bill and Let Export Order', authority: 'ICEGATE', why: 'Customs’ permission for the cargo to leave India.', owner: 'broker', ...leo },
        { id: 'rodtep', title: 'RoDTEP claim', authority: 'CBIC', why: 'Refunds embedded duties. It must be declared on the shipping bill itself.', owner: 'broker', state: 'done', evidence: 'Declared on the shipping bill' },
        ...(flag ? [{ id: 'coo', title: 'Certificate of origin', authority: 'Export promotion council', why: 'The buyer’s customs asks where the goods were made.', owner: 'exporter' as const, ...doc('coo') }] : []),
      ],
    },
    {
      id: 'loading',
      label: air ? 'Load the aircraft' : 'Load the vessel',
      place: air ? 'BLR' : flag ? 'JNPT' : 'Mundra',
      atH: at('loaded', 'atd'),
      passed: done('loaded') || done('atd'),
      items: [
        ...(air
          ? [{ id: 'screened', title: 'Security screening', authority: 'BCAS', why: 'Every piece is X-rayed before it is built onto a pallet.', owner: 'forwarder' as const, ...when(done('uld') || done('atd'), 'Two pallets screened and built', 'Screened when the pallets are built') }]
          : [
              { id: 'vgm', title: 'Verified gross mass', authority: 'SOLAS VI/2', why: 'The ship will not load a box without a weighed, signed mass.', owner: 'forwarder' as const, ...doc('vgm') },
              { id: 'eir', title: 'Gate pass and seal check', authority: 'Terminal', why: 'Records the box, the seal and its condition at handover.', owner: 'transporter' as const, ...doc('eir') },
            ]),
        ...(eu
          ? [
              {
                id: 'ens',
                title: 'ICS2 entry summary',
                authority: 'EU customs',
                why: air ? 'EU customs must see the cargo data before the flight is loaded.' : 'EU customs must have the cargo data 24 hours before a deep-sea box is loaded.',
                owner: 'forwarder' as const,
                ...when(agreed || air, 'House-level data filed, no query', 'Waits for the weight to agree', 'blocked'),
              },
            ]
          : []),
      ],
    },
    {
      id: 'arrival',
      label: 'Enter the country',
      place: air ? 'Frankfurt' : flag ? 'Rotterdam' : 'Jebel Ali',
      atH: at('ata', 'delivered'),
      passed: done('ata') || (!eu && done('delivered')),
      items: [
        { id: 'title', title: air ? 'House air waybill' : 'e-Bill of lading', authority: air ? 'IATA' : 'Carrier', why: air ? 'The contract of carriage the consignee collects against.' : 'The title document. Whoever holds it can claim the cargo.', owner: 'forwarder', ...doc(air ? 'awb' : 'ebl') },
        eu
          ? { id: 'eori', title: 'Importer’s EORI', authority: 'EU customs', why: 'Without it the import declaration is rejected.', owner: 'importer', state: 'done', evidence: 'Held by the consignee' }
          : { id: 'code', title: 'Importer’s customs code', authority: 'Dubai Customs', why: 'Identifies the importer of record in the UAE.', owner: 'importer', state: 'done', evidence: 'Held by the consignee' },
        { id: 'import', title: 'Import declaration, duty and VAT', authority: eu ? (air ? 'German customs' : 'Dutch customs') : 'Dubai Customs', why: 'Lodged by the buyer’s broker before release.', owner: 'importer', ...when(done('delivered') || done('release'), 'Released', 'Lodged on arrival') },
      ],
    },
    {
      id: 'proceeds',
      label: 'Bring the money home',
      place: 'AD bank',
      atH: at('lc', 'delivered'),
      passed: done('lc') || (!flag && done('delivered')),
      items: [
        { id: 'present', title: air ? 'Documents to the buyer’s bank' : 'LC presentation', authority: air ? 'Collecting bank' : 'Issuing bank, UCP 600', why: 'The bank pays only against papers that match the terms exactly.', owner: 'exporter', ...when(done('lc') || (!flag && done('delivered')), 'Accepted', flag && s.actuals.ebl === undefined ? 'Needs the e-bill of lading first' : 'Ready when title documents are in') },
        { id: 'ebrc', title: 'Realisation certificate, e-BRC', authority: 'RBI, DGFT', why: 'Closes the shipping bill at the bank once the money is in.', owner: 'bank', ...when(done('lc'), 'Issued against the remittance', 'Issued after payment arrives') },
      ],
    },
  ];
  return gates;
}

/** The first gate still closed: where attention belongs. */
export const currentGate = (gates: Gate[]): Gate => gates.find((g) => !g.passed) ?? gates[gates.length - 1];
