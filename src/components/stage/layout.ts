import { CatmullRomCurve3, Vector3 } from 'three';

import { MILESTONES } from '@/data/shipment';
import { cargoAt, type Schedule } from '@/lib/schedule';

/** The scale model's plan: one board, 34 units long, with the five stations along X. */
export type StationId = 'chakan' | 'jnpt' | 'suez' | 'rotterdam' | 'duisburg';

export interface Station {
  id: StationId;
  x: number;
  name: string;
  code: string;
  role: string;
}

export const STATIONS: Station[] = [
  { id: 'chakan', x: -13.7, name: 'Chakan', code: 'INCKN', role: 'Factory' },
  { id: 'jnpt', x: -6.2, name: 'JNPT', code: 'INNSA', role: 'Port of loading' },
  { id: 'suez', x: 0.7, name: 'Suez', code: 'EGSUZ', role: 'Canal transit' },
  { id: 'rotterdam', x: 7.9, name: 'Rotterdam', code: 'NLRTM', role: 'Port of discharge' },
  { id: 'duisburg', x: 14.3, name: 'Duisburg', code: 'DEDUI', role: 'Consignee DC' },
];
export const STATION_BY_ID = Object.fromEntries(STATIONS.map((s) => [s.id, s])) as Record<StationId, Station>;

export const BOARD = { x: 17.1, z: 3.5 };
export const BERTH = { from: -6, to: 7.9, z: 0.62 };

/** Milestones grouped under the station where they happen, in schedule order. */
export const COLUMNS: Record<StationId, string[]> = (() => {
  const out = { chakan: [], jnpt: [], suez: [], rotterdam: [], duisburg: [] } as Record<StationId, string[]>;
  for (const m of MILESTONES) out[m.place as StationId]?.push(m.id);
  return out;
})();

const v = (x: number, z: number) => new Vector3(x, 0, z);
export const ROAD = new CatmullRomCurve3([v(-15.6, 0.3), v(-13.8, 0.28), v(-12.2, 0.2), v(-10.9, -0.5), v(-9.6, -1.45), v(-8, -1.62), v(-5.2, -1.62)], false, 'centripetal');
export const RAIL = new CatmullRomCurve3([v(5.1, -1.62), v(8, -1.62), v(10.2, -1.5), v(11.6, -0.6), v(13, 0.42), v(14.6, 0.6), v(16.7, 0.6)], false, 'centripetal');

/** Where each carrier is, 0…1 along its own section, and which one holds the box. */
export interface RunState {
  origin: number;
  main: number;
  dest: number;
  on: 'truck' | 'ship' | 'train';
}

/** The whole run as one number, 0 at the factory and 4 at the consignee. Suez is 2. */
export const SUEZ_AT = 0.43;

export function runStateAt(schedule: Schedule, h: number): RunState {
  const c = cargoAt(schedule, h);
  if (c.phase === 'delivered') return { origin: 1, main: 1, dest: 1, on: 'train' };
  const group = schedule.legs.filter((l) => l.group === c.leg.group);
  const total = group.reduce((a, l) => a + l.km, 0) || 1;
  let before = 0;
  for (const l of group) {
    if (l === c.leg) break;
    before += l.km;
  }
  const g = Math.max(0, Math.min(1, (before + c.f * c.leg.km) / total));
  if (c.leg.group === 'origin') return { origin: g, main: 0, dest: 0, on: 'truck' };
  if (c.leg.group === 'destination') return { origin: 1, main: 1, dest: g, on: 'train' };
  return { origin: 1, main: g, dest: 0, on: 'ship' };
}

/** Voyage fraction to position between berths: Suez sits where the canal falls on the voyage. */
export function seaX(g: number): number {
  const sx = STATION_BY_ID.suez.x;
  return g <= SUEZ_AT ? BERTH.from + (g / SUEZ_AT) * (sx - BERTH.from) : sx + ((g - SUEZ_AT) / (1 - SUEZ_AT)) * (BERTH.to - sx);
}

export const TRUCK_SPAN: [number, number] = [0.14, 0.93];
export const TRAIN_SPAN: [number, number] = [0.33, 0.965];

/** The box on the board, for labels and the follow camera. */
export function boxPosition(s: RunState, out = new Vector3()): Vector3 {
  if (s.on === 'truck') return ROAD.getPointAt(TRUCK_SPAN[0] + s.origin * (TRUCK_SPAN[1] - TRUCK_SPAN[0]), out).setY(0.2);
  if (s.on === 'ship') return out.set(seaX(s.main) + 0.4, 0.55, BERTH.z);
  return RAIL.getPointAt(TRAIN_SPAN[0] + s.dest * (TRAIN_SPAN[1] - TRAIN_SPAN[0]) - 0.13, out).setY(0.25);
}
