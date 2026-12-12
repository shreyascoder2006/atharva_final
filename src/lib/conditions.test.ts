import { describe, expect, it } from 'vitest';

import { SEED_ACTUALS } from '@/data/shipment';
import { crossings, motionAt, skyAt } from './conditions';
import { buildSchedule, DEFAULT_INPUTS } from './schedule';

const build = (over = {}) => buildSchedule({ ...DEFAULT_INPUTS, nowH: 0, actuals: SEED_ACTUALS, ...over });

describe('corridor conditions', () => {
  it('lists the waters on the Suez route in the order the ship meets them', () => {
    const names = crossings(build()).map((c) => c.id);
    for (const id of ['jnpt', 'bab', 'suez', 'gib', 'rotterdam']) expect(names).toContain(id);
    expect(names.indexOf('bab')).toBeLessThan(names.indexOf('suez'));
    expect(names.indexOf('suez')).toBeLessThan(names.indexOf('gib'));
    expect(names).not.toContain('cape');
  });
  it('follows the ship round the Cape', () => {
    const names = crossings(build({ redSea: 'cape', redSeaAtH: 0 })).map((c) => c.id);
    expect(names).toContain('cape');
    expect(names).not.toContain('suez');
  });
  it('reads a plausible ship speed at sea', () => {
    const s = build();
    const sea = s.legs.find((l) => l.group === 'main')!;
    const m = motionAt(s, (sea.startH + sea.endH) / 2);
    expect(m.kmh).toBeGreaterThan(10);
    expect(m.kmh).toBeLessThan(60);
  });
  it('knows day from night', () => {
    expect(skyAt(0, 0, new Date('2026-03-21T12:00:00Z')).day).toBe(true);
    const night = skyAt(0, 0, new Date('2026-03-21T00:00:00Z'));
    expect(night.day).toBe(false);
    expect(night.next).toMatch(/^Sunrise in/);
  });
});
