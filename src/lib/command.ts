/**
 * The command center's dataset: every shipment on the board as a row with the same
 * dimensions, so one chart can compare them all. Built from the fleet and watchlist
 * records; where a record has no figure (risk by day, CO2) it is derived deterministically
 * from the id, so the picture is stable across reloads. All of it is synthetic demo data.
 */
import { FLEET } from '@/data/fleet';
import { WATCHLIST } from '@/data/portfolio';
import { SHIPMENT_IDS } from '@/data/shipment';
import { showUsdCompact } from '@/lib/money';

export interface BoardRow {
  id: string;
  lane: string;
  mode: 'sea' | 'air' | 'rail' | 'road';
  valueUsd: number;
  weightT: number;
  transitD: number;
  /** 0–100: likelihood of missing the promised date. */
  risk: number;
  co2T: number;
  /** Demurrage and detention exposure, USD per day at the current position. */
  exposureUsd: number;
  /** Risk per day over the next 14 days, 0–100. */
  outlook: number[];
  flagship: boolean;
}

/** Small deterministic PRNG (mulberry32) seeded from a string. */
export function seeded(key: string) {
  let h = 1779033703 ^ key.length;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 3432918353);
  let a = (h << 13) | (h >>> 19);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CO2_G_PER_TKM = { sea: 10, air: 600, rail: 22, road: 62 };

function outlook(key: string, base: number) {
  const r = seeded(key + ':outlook');
  let v = base;
  return Array.from({ length: 14 }, () => {
    v = Math.max(4, Math.min(95, v + (r() - 0.55) * 14 + (v > 70 ? -4 : 0)));
    return Math.round(v);
  });
}

export const BOARD: BoardRow[] = (() => {
  const rows: BoardRow[] = [];
  for (const id of SHIPMENT_IDS) {
    const f = FLEET[id];
    const r = seeded(id);
    const mode = f.modes.includes('air') ? 'air' : f.modes.includes('sea') ? 'sea' : f.modes.includes('rail') ? 'rail' : 'road';
    const km = mode === 'air' ? 6900 : 11200;
    const weightT = f.grossKg / 1000;
    const base = id === 'SHP-2611-0494' ? 78 : id === 'SHP-2611-0482' ? 46 : 22;
    rows.push({
      id,
      lane: `${f.origin.split(',')[0]} → ${f.destination.split(',')[0]}`,
      mode,
      valueUsd: f.valueUsd,
      weightT,
      transitD: mode === 'air' ? 3 + Math.round(r() * 2) : 26 + Math.round(r() * 6),
      risk: base,
      co2T: Math.round(((weightT * km * CO2_G_PER_TKM[mode]) / 1e6) * 10) / 10,
      exposureUsd: Math.round(120 + r() * 380),
      outlook: outlook(id, base),
      flagship: id === 'SHP-2611-0482',
    });
  }
  for (const w of WATCHLIST) {
    const r = seeded(w.id);
    const km = w.legs.reduce((a, l) => a + l.km, 0);
    const main = [...w.legs].sort((a, b) => b.km - a.km)[0]?.mode ?? 'sea';
    const mode = (['sea', 'air', 'rail', 'road'].includes(main) ? main : 'sea') as BoardRow['mode'];
    const weightT = w.grossKg / 1000;
    const late = Math.max(0, w.plannedEndH ? w.endH - w.plannedEndH : 0);
    const base = Math.min(92, Math.round(14 + late * 0.9 + r() * 30 + (w.issue ? 25 : 0)));
    rows.push({
      id: w.id,
      lane: `${w.origin.split(',')[0]} → ${w.destination.split(',')[0]}`,
      mode,
      valueUsd: w.valueUsd,
      weightT,
      transitD: Math.max(1, Math.round((w.endH - w.startH) / 24)),
      risk: base,
      co2T: Math.round(((weightT * km * CO2_G_PER_TKM[mode]) / 1e6) * 10) / 10,
      exposureUsd: Math.round(80 + r() * 420),
      outlook: outlook(w.id, base),
      flagship: false,
    });
  }
  return rows;
})();

export interface Dimension {
  key: keyof Pick<BoardRow, 'valueUsd' | 'weightT' | 'transitD' | 'risk' | 'co2T' | 'exposureUsd'>;
  label: string;
  unit: string;
  fmt: (v: number) => string;
}

export const DIMENSIONS: Dimension[] = [
  { key: 'valueUsd', label: 'Cargo value', unit: 'INR', fmt: (v) => showUsdCompact(v) },
  { key: 'weightT', label: 'Gross weight', unit: 't', fmt: (v) => `${v.toFixed(1)} t` },
  { key: 'transitD', label: 'Transit', unit: 'days', fmt: (v) => `${Math.round(v)} d` },
  { key: 'co2T', label: 'CO2e', unit: 't', fmt: (v) => `${v.toFixed(1)} t` },
  { key: 'exposureUsd', label: 'Demurrage exposure', unit: 'INR per day', fmt: (v) => `${showUsdCompact(v)}/d` },
  { key: 'risk', label: 'Delay risk', unit: '%', fmt: (v) => `${Math.round(v)}%` },
];

/** Lamp colour for a 0–100 risk. */
export function riskHex(risk: number) {
  return risk >= 66 ? '#D63A2F' : risk >= 40 ? '#E7A51C' : '#2FA866';
}
