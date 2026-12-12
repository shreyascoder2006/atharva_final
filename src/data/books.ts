/**
 * Each seat's own book of business. The shared shipment SHP-2611-0482 is one line in
 * every book; the rest is that company's other work, which only that seat sees.
 *
 * All companies, people, vessels, numbers and amounts are synthetic. Document formats
 * (shipping bill, e-Way bill, booking and B/L numbers) follow the real shapes.
 */
import { SHIPMENT } from '@/data/shipment';

export const FLAGSHIP_REF = SHIPMENT.id;
const H = 3_600_000;

/* --- Freight forwarder: sailings and bookings ---------------------------------------- */

export interface Sailing {
  id: string;
  vessel: string;
  voyage: string;
  line: string;
  pod: string;
  podCode: string;
  /** Hours from now. */
  etdH: number;
  siCutoffH: number;
  cargoCutoffH: number;
  allocationTeu: number;
}

export type BookingStage = 'requested' | 'confirmed' | 'si_received' | 'vgm_filed' | 'on_board' | 'bl_issued';
export const BOOKING_STAGES: { id: BookingStage; label: string }[] = [
  { id: 'requested', label: 'Requested' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'si_received', label: 'SI received' },
  { id: 'vgm_filed', label: 'VGM filed' },
  { id: 'on_board', label: 'On board' },
  { id: 'bl_issued', label: 'B/L issued' },
];

export interface Booking {
  id: string;
  client: string;
  shipmentRef: string;
  sailingId: string;
  equipment: string;
  teu: number;
  commodity: string;
  weightKg: number;
  rateUsd: number;
  stage: BookingStage;
  blNo?: string;
  vgmKg?: number;
  /** Linked to the live shared shipment: its stage comes from the milestone engine. */
  linked?: boolean;
}

export const SAILINGS: Sailing[] = [
  { id: 'kmol-047w', vessel: SHIPMENT.vessel, voyage: SHIPMENT.voyage, line: 'Konkan Ocean Lines', pod: 'Rotterdam', podCode: 'NLRTM', etdH: 52, siCutoffH: 14, cargoCutoffH: 30, allocationTeu: 24 },
  { id: 'sbr-118e', vessel: 'MV Sahyadri Breeze', voyage: '118E', line: 'Western Ghats Shipping', pod: 'Jebel Ali', podCode: 'AEJEA', etdH: 30, siCutoffH: 4, cargoCutoffH: 12, allocationTeu: 16 },
  { id: 'ard-221w', vessel: 'MV Arabian Dawn', voyage: '221W', line: 'Konkan Ocean Lines', pod: 'Hamburg', podCode: 'DEHAM', etdH: 124, siCutoffH: 80, cargoCutoffH: 100, allocationTeu: 20 },
];

export const BOOKINGS: Booking[] = [
  { id: SHIPMENT.bookingRef, client: 'Deccan Precision Components', shipmentRef: FLAGSHIP_REF, sailingId: 'kmol-047w', equipment: "1 × 40' HC", teu: 2, commodity: 'Gearbox housings, HS 8708.40', weightKg: 12850, rateUsd: 2140, stage: 'si_received', linked: true },
  { id: 'AGL-047W-0491', client: 'Kolhapur Castings', shipmentRef: 'SHP-2611-0491', sailingId: 'kmol-047w', equipment: "2 × 20' GP", teu: 2, commodity: 'Grey iron castings, HS 7325.10', weightKg: 38200, rateUsd: 2980, stage: 'confirmed' },
  { id: 'AGL-047W-0497', client: 'Nashik Agro Exports', shipmentRef: 'SHP-2611-0497', sailingId: 'kmol-047w', equipment: "1 × 40' RF", teu: 2, commodity: 'Fresh grapes, HS 0806.10', weightKg: 21400, rateUsd: 4150, stage: 'vgm_filed', vgmKg: 24310 },
  { id: 'AGL-047W-0503', client: 'Pune Polymers', shipmentRef: 'SHP-2611-0503', sailingId: 'kmol-047w', equipment: "1 × 40' HC", teu: 2, commodity: 'PVC compound, HS 3904.10', weightKg: 18700, rateUsd: 2140, stage: 'requested' },
  { id: 'AGL-118E-0476', client: 'Surat Silk Mills', shipmentRef: 'SHP-2611-0476', sailingId: 'sbr-118e', equipment: "1 × 20' GP", teu: 1, commodity: 'Woven silk fabric, HS 5007.20', weightKg: 9100, rateUsd: 690, stage: 'si_received' },
  { id: 'AGL-118E-0480', client: 'Aurangabad Auto Parts', shipmentRef: 'SHP-2611-0480', sailingId: 'sbr-118e', equipment: "2 × 40' HC", teu: 4, commodity: 'Brake assemblies, HS 8708.30', weightKg: 27400, rateUsd: 1520, stage: 'confirmed' },
  { id: 'AGL-221W-0512', client: 'Deccan Precision Components', shipmentRef: 'SHP-2611-0512', sailingId: 'ard-221w', equipment: "1 × 40' HC", teu: 2, commodity: 'Gear shafts, HS 8483.10', weightKg: 14300, rateUsd: 2260, stage: 'requested' },
];

/* --- Customs broker: shipping bill filings ------------------------------------------ */

export type FilingStage = 'docs_pending' | 'checklist' | 'filed' | 'query' | 'assessed' | 'examination' | 'leo';
export const FILING_STAGES: { id: FilingStage; label: string }[] = [
  { id: 'docs_pending', label: 'Docs pending' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'filed', label: 'Filed' },
  { id: 'query', label: 'Query' },
  { id: 'assessed', label: 'Assessed' },
  { id: 'examination', label: 'Examination' },
  { id: 'leo', label: 'LEO' },
];

export interface IcegateMsg {
  at: number;
  text: string;
  tone: 'info' | 'ok' | 'warn';
}

export interface Filing {
  id: string;
  sbNo?: string;
  client: string;
  shipmentRef: string;
  port: string;
  hs: string;
  description: string;
  fobInr: number;
  stage: FilingStage;
  /** Customs query text, when stage is query. */
  query?: string;
  /** Export incentives the broker claims for the client. */
  rodtepInr: number;
  drawbackInr: number;
  checklistApproved: boolean;
  msgs: IcegateMsg[];
  linked?: boolean;
}

export function seedFilings(now: number): Filing[] {
  return [
    {
      id: 'fl-0482',
      sbNo: SHIPMENT.shippingBill,
      client: 'Deccan Precision Components',
      shipmentRef: FLAGSHIP_REF,
      port: 'INNSA1 · JNPT',
      hs: '8708.40',
      description: 'Gearbox housings, aluminium die-cast, 36 pallets',
      fobInr: 15_210_000,
      stage: 'checklist',
      rodtepInr: 167_300,
      drawbackInr: 228_150,
      checklistApproved: false,
      linked: true,
      msgs: [{ at: now - 6 * H, text: 'Checklist drafted from invoice and packing list', tone: 'info' }],
    },
    {
      id: 'fl-0491',
      sbNo: 'SB 4471902',
      client: 'Kolhapur Castings',
      shipmentRef: 'SHP-2611-0491',
      port: 'INNSA1 · JNPT',
      hs: '7325.10',
      description: 'Grey iron castings, machined, 2 × 20′',
      fobInr: 6_840_000,
      stage: 'query',
      query: 'Provide the end-use declaration and the chartered engineer certificate for the declared value.',
      rodtepInr: 41_000,
      drawbackInr: 109_400,
      checklistApproved: true,
      msgs: [
        { at: now - 20 * H, text: 'SB 4471902 filed', tone: 'info' },
        { at: now - 9 * H, text: 'Query raised by the appraising officer', tone: 'warn' },
      ],
    },
    {
      id: 'fl-0497',
      sbNo: 'SB 4471877',
      client: 'Nashik Agro Exports',
      shipmentRef: 'SHP-2611-0497',
      port: 'INNSA1 · JNPT',
      hs: '0806.10',
      description: 'Fresh grapes, reefer, phytosanitary certificate attached',
      fobInr: 4_920_000,
      stage: 'examination',
      rodtepInr: 0,
      drawbackInr: 0,
      checklistApproved: true,
      msgs: [
        { at: now - 16 * H, text: 'SB 4471877 filed', tone: 'info' },
        { at: now - 5 * H, text: 'Risk management system: marked for examination at CFS', tone: 'warn' },
      ],
    },
    {
      id: 'fl-0476',
      sbNo: 'SB 4471755',
      client: 'Surat Silk Mills',
      shipmentRef: 'SHP-2611-0476',
      port: 'INMUN1 · Mundra',
      hs: '5007.20',
      description: 'Woven silk fabric, 48 rolls',
      fobInr: 3_310_000,
      stage: 'assessed',
      rodtepInr: 52_900,
      drawbackInr: 33_100,
      checklistApproved: true,
      msgs: [
        { at: now - 30 * H, text: 'SB 4471755 filed', tone: 'info' },
        { at: now - 3 * H, text: 'Assessed, facilitated without examination', tone: 'ok' },
      ],
    },
    {
      id: 'fl-0503',
      client: 'Pune Polymers',
      shipmentRef: 'SHP-2611-0503',
      port: 'INNSA1 · JNPT',
      hs: '3904.10',
      description: 'PVC compound, 20 tonnes',
      fobInr: 2_780_000,
      stage: 'docs_pending',
      rodtepInr: 19_500,
      drawbackInr: 27_800,
      checklistApproved: false,
      msgs: [],
    },
  ];
}

/* --- Transporter: fleet, drivers and trips ------------------------------------------ */

export interface Truck {
  id: string;
  type: string;
  driver: string;
  status: 'on_trip' | 'available' | 'maintenance';
  location: string;
  fastagInr: number;
  /** Days until each document expires. */
  permitDays: number;
  insuranceDays: number;
  pucDays: number;
}

export type TripStage = 'unassigned' | 'assigned' | 'ewb' | 'in_transit' | 'gated_in' | 'pod';
export const TRIP_STAGES: { id: TripStage; label: string }[] = [
  { id: 'unassigned', label: 'Unassigned' },
  { id: 'assigned', label: 'Truck assigned' },
  { id: 'ewb', label: 'e-Way bill' },
  { id: 'in_transit', label: 'In transit' },
  { id: 'gated_in', label: 'Gated in' },
  { id: 'pod', label: 'Delivered' },
];

export interface Trip {
  id: string;
  client: string;
  shipmentRef: string;
  from: string;
  to: string;
  km: number;
  container: string;
  /** Port gate appointment, hours from now. */
  slotH: number;
  rateInr: number;
  truckId?: string;
  ewb?: { no: string; validH: number };
  stage: TripStage;
  linked?: boolean;
}

export const TRUCKS: Truck[] = [
  { id: 'MH12 TX 4471', type: "40' trailer", driver: 'Ramesh Patil', status: 'on_trip', location: 'Expressway, Khalapur', fastagInr: 2_340, permitDays: 210, insuranceDays: 96, pucDays: 41 },
  { id: 'MH12 TX 3318', type: "40' trailer", driver: 'Vikas Shinde', status: 'available', location: 'Chakan yard', fastagInr: 860, permitDays: 144, insuranceDays: 12, pucDays: 77 },
  { id: 'MH14 KP 9052', type: "20' trailer", driver: 'Anil Gaikwad', status: 'available', location: 'Talegaon yard', fastagInr: 4_120, permitDays: 302, insuranceDays: 188, pucDays: 6 },
  { id: 'MH12 TX 5120', type: "40' trailer", driver: 'Santosh More', status: 'maintenance', location: 'Bhosari workshop', fastagInr: 1_480, permitDays: 61, insuranceDays: 230, pucDays: 120 },
  { id: 'MH14 KP 7716', type: "40' trailer", driver: 'Imran Shaikh', status: 'available', location: 'Chakan yard', fastagInr: 5_900, permitDays: 180, insuranceDays: 140, pucDays: 90 },
];

export const TRIPS: Trip[] = [
  { id: 'TRP-0482', client: 'Deccan Precision Components', shipmentRef: FLAGSHIP_REF, from: 'Chakan MIDC', to: 'JNPT Gate 4', km: 132, container: SHIPMENT.container, slotH: 1, rateInr: 18_500, truckId: 'MH12 TX 4471', ewb: { no: 'EWB 3710 4482 1190', validH: 58 }, stage: 'in_transit', linked: true },
  { id: 'TRP-0491', client: 'Kolhapur Castings', shipmentRef: 'SHP-2611-0491', from: 'Kolhapur MIDC', to: 'JNPT Gate 2', km: 380, container: "2 × 20' GP", slotH: 20, rateInr: 41_000, stage: 'unassigned' },
  { id: 'TRP-0503', client: 'Pune Polymers', shipmentRef: 'SHP-2611-0503', from: 'Ranjangaon MIDC', to: 'JNPT Gate 4', km: 170, container: "1 × 40' HC", slotH: 36, rateInr: 21_000, stage: 'unassigned' },
  { id: 'TRP-0512', client: 'Deccan Precision Components', shipmentRef: 'SHP-2611-0512', from: 'Chakan MIDC', to: 'JNPT Gate 4', km: 132, container: "1 × 40' HC", slotH: 98, rateInr: 18_500, stage: 'unassigned' },
  { id: 'TRP-0469', client: 'Bharat Forge Ancillaries', shipmentRef: 'SHP-2611-0469', from: 'JNPT CFS', to: 'Chakan MIDC', km: 128, container: "1 × 20' GP", slotH: -30, rateInr: 16_000, truckId: 'MH14 KP 9052', ewb: { no: 'EWB 3710 4471 8820', validH: -6 }, stage: 'pod' },
];

/* --- Exporter: buyer orders and letters of credit ----------------------------------- */

export interface LetterOfCredit {
  id: string;
  buyer: string;
  bank: string;
  amountUsd: number;
  shipmentRef: string;
  /** Hours until the latest shipment date and expiry. */
  lsdH: number;
  expiryH: number;
  docs: { name: string; ok: boolean }[];
  status: 'open' | 'presented' | 'paid';
  linked?: boolean;
}

export const LCS: LetterOfCredit[] = [
  {
    id: 'LC DE-77314-26',
    buyer: 'Rhein-Ruhr Antriebstechnik GmbH',
    bank: 'Rheinland Handelsbank, Duisburg',
    amountUsd: 186_420,
    shipmentRef: FLAGSHIP_REF,
    lsdH: 96,
    expiryH: 21 * 24,
    docs: [
      { name: 'Commercial invoice', ok: true },
      { name: 'Packing list', ok: true },
      { name: 'Clean on-board e-BL', ok: false },
      { name: 'Certificate of origin', ok: false },
      { name: 'Insurance certificate (CIF)', ok: true },
    ],
    status: 'open',
    linked: true,
  },
  {
    id: 'LC NL-20981-26',
    buyer: 'Maasvlakte Drive Systems BV',
    bank: 'Zuid-Holland Bank, Rotterdam',
    amountUsd: 94_800,
    shipmentRef: 'SHP-2611-0512',
    lsdH: 18 * 24,
    expiryH: 40 * 24,
    docs: [
      { name: 'Commercial invoice', ok: false },
      { name: 'Packing list', ok: false },
      { name: 'Clean on-board B/L', ok: false },
    ],
    status: 'open',
  },
  {
    id: 'LC US-55102-26',
    buyer: 'Great Lakes Gear Co.',
    bank: 'Lakeshore Commercial Bank, Detroit',
    amountUsd: 128_300,
    shipmentRef: 'SHP-2611-0441',
    lsdH: -9 * 24,
    expiryH: 6 * 24,
    docs: [
      { name: 'Commercial invoice', ok: true },
      { name: 'Packing list', ok: true },
      { name: 'Clean on-board B/L', ok: true },
    ],
    status: 'paid',
  },
];

export const hoursFromNow = (h: number) => Date.now() + h * H;
