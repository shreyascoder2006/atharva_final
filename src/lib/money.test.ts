import { describe, expect, it } from 'vitest';

import { formatCompact, formatMoney, parseMoney, showUsd, toInr, toUsd, usdIn } from './money';

describe('money', () => {
  it('groups each currency its own way', () => {
    expect(formatMoney(127600)).toBe('₹1,27,600');
    expect(formatMoney(186420, 'USD')).toBe('$186,420');
    expect(formatMoney(640, 'EUR')).toBe('€640');
  });
  it('uses lakh and crore for rupees', () => {
    expect(formatCompact(127600)).toBe('₹1.28 L');
    expect(formatCompact(164_000_000)).toBe('₹16.4 Cr');
    expect(formatCompact(186420, 'USD')).toBe('$186k');
  });
  it('shows an amount with no currency of its own in rupees', () => {
    expect(showUsd(100)).toBe('₹8,800');
    expect(showUsd(100, 'USD')).toBe('$100');
  });
  it('round-trips through the dollar base', () => {
    for (const c of ['INR', 'USD', 'EUR', 'GBP'] as const) expect(toUsd(usdIn(250, c), c)).toBeCloseTo(250, 6);
    expect(toInr(10, 'USD')).toBe(880);
  });
  it('reads escrow strings', () => {
    expect(parseMoney('₹18,500')).toEqual({ amount: 18500, currency: 'INR' });
    expect(parseMoney('$2,140')).toEqual({ amount: 2140, currency: 'USD' });
  });
});
