/**
 * The journey's time axis, drawn to the route instead of to the clock.
 *
 * On a plain hour scale twenty-odd days at sea would squeeze the busy first two days into a
 * few pixels. This axis pins each station at the same place it has on the scale model and
 * runs time linearly between the pins, so a point on the scrubber sits under the box.
 */
import { BOARD, STATIONS, type StationId } from '@/components/stage/layout';
import type { Schedule } from '@/lib/schedule';

export interface TimeAxis {
  startH: number;
  endH: number;
  /** Hour → 0…1 across the panel. */
  toX: (h: number) => number;
  toH: (x: number) => number;
  station: Record<StationId, number>;
  /** When the box reaches each station. */
  arrivalH: Record<StationId, number>;
}

const at = (x: number) => (x + BOARD.x) / (BOARD.x * 2);

export function timeAxis(s: Schedule): TimeAxis {
  const station = Object.fromEntries(STATIONS.map((x) => [x.id, at(x.x)])) as Record<StationId, number>;
  const main = s.legs.find((l) => l.group === 'main')!;
  const dest = s.legs.find((l) => l.group === 'destination')!;
  const first = Math.min(...s.milestones.map((m) => m.actualH ?? m.plannedH), s.legs[0].startH);
  const raw: [number, number][] = [
    [first, 0.015],
    [s.legs[0].startH, station.chakan + 0.02],
    [s.gateInH, station.jnpt - 0.045],
    [main.startH, station.jnpt + 0.045],
    [s.byId.transit.plannedH, station.suez],
    [s.ataH, station.rotterdam - 0.02],
    [dest.startH, station.rotterdam + 0.025],
    [s.deliveredH, station.duisburg],
  ];
  // A disruption can fold pins together; keep the axis strictly increasing.
  const pins: [number, number][] = [];
  for (const p of raw) if (!pins.length || p[0] > pins[pins.length - 1][0] + 1e-3) pins.push(p);
  const lerp = (v: number, a: 0 | 1, b: 0 | 1) => {
    if (v <= pins[0][a]) return pins[0][b];
    for (let i = 1; i < pins.length; i++) {
      if (v <= pins[i][a]) {
        const f = (v - pins[i - 1][a]) / (pins[i][a] - pins[i - 1][a]);
        return pins[i - 1][b] + f * (pins[i][b] - pins[i - 1][b]);
      }
    }
    return pins[pins.length - 1][b];
  };
  return {
    startH: pins[0][0],
    endH: pins[pins.length - 1][0],
    toX: (h) => lerp(h, 0, 1),
    toH: (x) => lerp(x, 1, 0),
    station,
    arrivalH: { chakan: s.legs[0].startH, jnpt: s.gateInH, suez: s.byId.transit.plannedH, rotterdam: s.ataH, duisburg: s.deliveredH },
  };
}
