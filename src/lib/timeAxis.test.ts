import { describe, expect, it } from 'vitest';

import { SEED_ACTUALS } from '@/data/shipment';
import { buildSchedule, DEFAULT_INPUTS } from '@/lib/schedule';
import { timeAxis } from './timeAxis';

const schedule = (over = {}) => buildSchedule({ ...DEFAULT_INPUTS, nowH: 0, actuals: SEED_ACTUALS, ...over });

describe('time axis', () => {
  it('round-trips hours through positions', () => {
    const a = timeAxis(schedule());
    for (const h of [a.startH, -3, 0, 12, 100, 400, a.endH]) expect(a.toH(a.toX(h))).toBeCloseTo(h, 5);
  });
  it('runs left to right and stays on the panel', () => {
    const a = timeAxis(schedule());
    let last = -1;
    for (let h = a.startH; h <= a.endH; h += (a.endH - a.startH) / 200) {
      const x = a.toX(h);
      expect(x).toBeGreaterThanOrEqual(last);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1);
      last = x;
    }
  });
  it('still holds when a disruption moves the plan', () => {
    for (const over of [{ redSea: 'cape', redSeaAtH: 0 }, { customs: 'active', customsAtH: 0 }, { highway: 'rail', highwayAtH: 0 }, { redSea: 'seaair', redSeaAtH: 0 }]) {
      const a = timeAxis(schedule(over));
      expect(a.toX(a.endH)).toBeCloseTo(a.station.duisburg, 5);
      expect(a.toH(a.toX(50))).toBeCloseTo(50, 5);
    }
  });
});
