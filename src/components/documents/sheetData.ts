import { FLEET } from '@/data/fleet';
import { FLAGSHIP, SHIPMENT, XRAY_FIX, type ShipmentId } from '@/data/shipment';
import { XRAY_SETS } from '@/data/xray';

export interface SheetField {
  label: string;
  value: string;
  pricing?: boolean;
  wide?: boolean;
}

const HAUL: Record<ShipmentId, { vehicle: string; from: string; to: string; port: string }> = {
  'SHP-2611-0482': { vehicle: SHIPMENT.truck, from: 'Chakan MIDC, Pune 410501', to: 'JNPT, Nhava Sheva 400707', port: 'INNSA1' },
  'SHP-2611-0494': { vehicle: 'GJ 05 DEMO 2216', from: 'Sachin GIDC, Surat 394230', to: 'Mundra Port, Kutch 370421', port: 'INMUN1' },
  'SHP-2611-0519': { vehicle: 'KA 01 DEMO 7740', from: 'Electronic City, Bengaluru 560100', to: 'BLR Air Cargo, Devanahalli 560300', port: 'INBLR4' },
};

/** What is printed on each document. The X-Ray set supplies the three reconciled papers. */
export function sheetFields(id: ShipmentId, docId: string, docsVerified: boolean): SheetField[] {
  const def = FLEET[id];
  const set = XRAY_SETS[id];
  const x = set.docs.find((d) => d.id === docId);
  const haul = HAUL[id];
  const consignee = set.docs[0].values.consignee;
  const box = def.unit;
  if (x)
    return [
      ...x.order.map((k): SheetField => ({ label: set.fieldLabels[k], value: id === FLAGSHIP && docsVerified && docId === XRAY_FIX.doc && k === XRAY_FIX.field ? XRAY_FIX.to : x.values[k], wide: k === 'consignee' })),
      { label: 'Description of goods', value: def.cargo, wide: true },
      ...x.extras,
    ];
  switch (docId) {
    case 'sb':
      return [
        { label: 'Exporter', value: def.parties.exporter.org, wide: true },
        { label: 'Consignee', value: consignee, wide: true },
        { label: 'Port of export', value: haul.port },
        { label: 'Customs broker', value: def.parties.broker.org },
        { label: 'HS code', value: def.hsCode },
        { label: 'Gross weight', value: `${def.grossKg.toLocaleString('en-IN')} kg` },
        { label: 'FOB value', value: `USD ${def.valueUsd.toLocaleString('en-US')}`, pricing: true },
        { label: 'Scheme', value: 'RoDTEP claimed' },
      ];
    case 'ewb':
      return [
        { label: 'From', value: haul.from, wide: true },
        { label: 'To', value: haul.to, wide: true },
        { label: 'Vehicle', value: haul.vehicle },
        { label: 'Supply type', value: 'Outward, export' },
        { label: box.label, value: box.ref },
        { label: 'HS code', value: def.hsCode },
      ];
    case 'vgm':
      return [
        { label: 'Container', value: box.ref },
        { label: 'Equipment', value: box.equipment },
        { label: 'Verified gross mass', value: id === FLAGSHIP ? '12,846 kg cargo, plus tare' : `${def.grossKg.toLocaleString('en-IN')} kg cargo, plus tare` },
        { label: 'Method', value: 'Method 1, weighed loaded' },
        { label: 'Weighbridge', value: id === FLAGSHIP ? 'JNPT WB-03' : 'Mundra WB-07' },
        { label: 'Rule', value: 'SOLAS VI/2' },
      ];
    case 'eir':
      return [
        { label: 'Container', value: box.ref },
        { label: 'Seal', value: set.docs[2].extras.find((e) => e.label === 'Seal')?.value ?? '' },
        { label: 'Haulier', value: def.parties.transporter.org },
        { label: 'Vehicle', value: haul.vehicle },
        { label: 'Terminal', value: haul.to, wide: true },
        { label: 'Condition', value: 'Sound, no damage noted' },
        { label: 'Equipment', value: box.equipment },
      ];
    case 'coo':
      return [
        { label: 'Exporter', value: def.parties.exporter.org, wide: true },
        { label: 'Consignee', value: consignee, wide: true },
        { label: 'Country of origin', value: 'India' },
        { label: 'Type', value: 'Non-preferential' },
        { label: 'HS code', value: def.hsCode },
        { label: 'Criterion', value: 'Manufactured in India' },
      ];
    case 'temp':
      return [
        { label: 'Logger', value: 'TL-0519' },
        { label: 'Required range', value: '2 to 8 °C' },
        { label: 'Lowest', value: '3.9 °C' },
        { label: 'Highest', value: '5.4 °C' },
        { label: 'Latest', value: '4.6 °C' },
        { label: 'Reading every', value: '5 min' },
      ];
    default:
      return [
        { label: 'Product', value: def.cargo, wide: true },
        { label: 'Batch', value: 'KB-2611' },
        { label: 'Result', value: 'Complies' },
        { label: 'Storage', value: '2 to 8 °C' },
        { label: 'Released by', value: 'Quality assurance' },
      ];
  }
}
