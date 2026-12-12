/**
 * What the box will meet on its way: named waters and crossings, with the hour it reaches
 * each and the conditions expected there. Crossing hours come from the same schedule as
 * everything else. Wind, swell and queue figures are synthetic, seeded from the place and
 * the day, so they are stable across reloads and drift from day to day.
 */
import { seeded } from '@/lib/command';
import { haversineKm, type LatLon } from '@/lib/geo';
import { formatDuration } from '@/lib/format';
import { cargoAt, type Schedule } from '@/lib/schedule';
import { subsolarPoint } from '@/lib/sun';

interface Water {
  id: string;
  name: string;
  at: LatLon;
  /** How near the route must pass to count, km. */
  within: number;
  /** Baseline exposure, 0–100. */
  base: number;
  note: string;
  queue?: boolean;
}

const WATERS: Water[] = [
  { id: 'jnpt', name: 'JNPT approach', at: [18.9, 72.6], within: 160, base: 30, note: 'Pilot boarding and tide window', queue: true },
  { id: 'mundra', name: 'Gulf of Kutch', at: [22.6, 69.3], within: 130, base: 26, note: 'Strong tidal streams', queue: true },
  { id: 'arabian', name: 'Arabian Sea', at: [14.8, 60.5], within: 700, base: 34, note: 'Open water, swell on the beam' },
  { id: 'hormuz', name: 'Strait of Hormuz', at: [26.5, 56.4], within: 160, base: 48, note: 'Traffic separation, tanker traffic', queue: true },
  { id: 'bab', name: 'Bab-el-Mandeb', at: [12.6, 43.4], within: 180, base: 66, note: 'Security advisory, transit in convoy' },
  { id: 'redsea', name: 'Red Sea', at: [20.5, 38.4], within: 350, base: 52, note: 'Advisory area, reporting every 6 h' },
  { id: 'suez', name: 'Suez Canal', at: [30.4, 32.35], within: 110, base: 44, note: 'Northbound convoy, 12 to 16 h transit', queue: true },
  { id: 'cape', name: 'Cape of Good Hope', at: [-35.2, 18.5], within: 600, base: 60, note: 'Long swell, reduced speed' },
  { id: 'gib', name: 'Strait of Gibraltar', at: [35.95, -5.6], within: 160, base: 28, note: 'Traffic separation scheme' },
  { id: 'biscay', name: 'Bay of Biscay', at: [45.4, -8.2], within: 420, base: 46, note: 'Winter lows, head seas' },
  { id: 'malacca', name: 'Strait of Malacca', at: [2.6, 101.3], within: 220, base: 38, note: 'Dense traffic, 16 m draught limit', queue: true },
  { id: 'channel', name: 'Dover Strait', at: [51.0, 1.4], within: 130, base: 32, note: 'Dense crossing traffic' },
  { id: 'rotterdam', name: 'Rotterdam approach', at: [51.98, 3.9], within: 110, base: 36, note: 'Berth window, pilot at Maas Center', queue: true },
];

export interface Crossing {
  id: string;
  name: string;
  note: string;
  lat: number;
  lon: number;
  /** When the box is nearest. */
  h: number;
  /** 0–100. */
  risk: number;
  windKn: number;
  swellM: number;
  waitH: number | null;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function crossings(s: Schedule, redSea = false): Crossing[] {
  const out: Crossing[] = [];
  for (const w of WATERS) {
    let best = Infinity;
    let at = 0;
    let pos: LatLon = w.at;
    for (const leg of s.legs) {
      if (leg.mode !== 'sea') continue;
      const step = Math.max(0.5, (leg.endH - leg.startH) / 260);
      for (let h = leg.startH; h <= leg.endH; h += step) {
        const c = cargoAt(s, h);
        const d = haversineKm(w.at, [c.lat, c.lon]);
        if (d < best) [best, at, pos] = [d, h, [c.lat, c.lon]];
      }
    }
    if (best > w.within) continue;
    const r = seeded(`${w.id}:${Math.floor(at / 24)}`);
    const windKn = Math.round(clamp(9 + w.base * 0.22 + (r() - 0.5) * 12, 4, 42));
    const swellM = Math.round(clamp(0.4 + windKn * 0.075 + (w.queue ? -0.9 : r() * 1.1), 0.2, 8) * 10) / 10;
    const waitH = w.queue ? Math.round(2 + r() * 12) : null;
    const hit = redSea && (w.id === 'bab' || w.id === 'redsea' || w.id === 'suez') ? 34 : 0;
    out.push({ id: w.id, name: w.name, note: w.note, lat: pos[0], lon: pos[1], h: at, risk: Math.round(clamp(w.base + hit + (r() - 0.5) * 14, 5, 97)), windKn, swellM, waitH });
  }
  return out.sort((a, b) => a.h - b.h);
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** Speed and course made good over the ground, read off the schedule itself. */
export function motionAt(s: Schedule, h: number): { kmh: number; course: number | null; compass: string } {
  const a = cargoAt(s, h - 0.25);
  const b = cargoAt(s, h + 0.25);
  const kmh = Math.max(0, (b.s - a.s) / 0.5);
  const rad = Math.PI / 180;
  const dLon = (b.lon - a.lon) * rad;
  const y = Math.sin(dLon) * Math.cos(b.lat * rad);
  const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos(dLon);
  if (kmh < 0.5 || (Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9)) return { kmh: 0, course: null, compass: '' };
  const course = (Math.atan2(y, x) / rad + 360) % 360;
  return { kmh, course, compass: COMPASS[Math.round(course / 45) % 8] };
}

/** The sky over a point: how high the sun stands, and the next sunrise or sunset there. */
export function skyAt(lat: number, lon: number, when: Date): { day: boolean; elevation: number; next: string } {
  const rad = Math.PI / 180;
  const elev = (d: Date) => {
    const [sl, so] = subsolarPoint(d);
    return Math.asin(Math.sin(lat * rad) * Math.sin(sl * rad) + Math.cos(lat * rad) * Math.cos(sl * rad) * Math.cos((lon - so) * rad)) / rad;
  };
  const now = elev(when);
  const day = now > -0.83;
  let next = day ? 'No sunset today' : 'No sunrise today';
  for (let m = 10; m <= 24 * 60; m += 10) {
    if (elev(new Date(when.getTime() + m * 60_000)) > -0.83 !== day) {
      next = `${day ? 'Sunset' : 'Sunrise'} in ${formatDuration(m / 60)}`;
      break;
    }
  }
  return { day, elevation: now, next };
}
