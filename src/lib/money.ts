/**
 * Money on the shipment record.
 *
 * Every amount is shown in the currency the transaction is actually made in: export
 * invoices, letters of credit and ocean or air freight in US dollars; trucking, customs
 * clearance and Indian terminal charges in rupees; work done in the EU in euros. An amount
 * with no transaction behind it (a total, a budget, a cost per kilo) is shown in rupees.
 *
 * Shipment data is priced in a US dollar base, so most callers hold a `usd` number and use
 * `showUsd(usd, currency)`. Rates are fixed and fictional.
 */
export type Currency = 'INR' | 'USD' | 'EUR' | 'GBP';

/** Rupees per unit. Fixed demo rates. */
export const INR_PER: Record<Currency, number> = { INR: 1, USD: 88, EUR: 102, GBP: 117 };

export const CURRENCY_NAME: Record<Currency, string> = { INR: 'Indian rupees', USD: 'US dollars', EUR: 'euros', GBP: 'pounds sterling' };

export const CURRENCY_SYMBOL: Record<Currency, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };

const LOCALE: Record<Currency, string> = { INR: 'en-IN', USD: 'en-US', EUR: 'en-IE', GBP: 'en-GB' };

/** "₹1,27,600", "$2,140", "€640". */
export function formatMoney(amount: number, currency: Currency = 'INR', decimals = 0): string {
  return amount.toLocaleString(LOCALE[currency], { style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** "₹1.28 L", "₹16.4 Cr", "$186k". Rupees use lakh and crore. */
export function formatCompact(amount: number, currency: Currency = 'INR'): string {
  const a = Math.abs(amount);
  const sign = amount < 0 ? '−' : '';
  const s = CURRENCY_SYMBOL[currency];
  const n = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.0+$/, '');
  if (currency === 'INR') {
    if (a >= 1e7) return `${sign}${s}${n(a / 1e7)} Cr`;
    if (a >= 1e5) return `${sign}${s}${n(a / 1e5)} L`;
    if (a >= 1e3) return `${sign}${s}${n(a / 1e3)}k`;
    return `${sign}${s}${Math.round(a)}`;
  }
  if (a >= 1e6) return `${sign}${s}${n(a / 1e6)}M`;
  if (a >= 1e3) return `${sign}${s}${n(a / 1e3)}k`;
  return `${sign}${s}${Math.round(a)}`;
}

export const toInr = (amount: number, currency: Currency) => amount * INR_PER[currency];
export const toUsd = (amount: number, currency: Currency) => (amount * INR_PER[currency]) / INR_PER.USD;
export const usdIn = (usd: number, currency: Currency = 'INR') => (usd * INR_PER.USD) / INR_PER[currency];

/** A dollar-base amount, shown in the currency it is really paid in. Rupees unless told otherwise. */
export const showUsd = (usd: number, currency: Currency = 'INR', decimals = 0) => formatMoney(usdIn(usd, currency), currency, decimals);
export const showUsdCompact = (usd: number, currency: Currency = 'INR') => formatCompact(usdIn(usd, currency), currency);

/** "₹18,500" → { amount: 18500, currency: 'INR' }. */
export function parseMoney(text: string): { amount: number; currency: Currency } {
  const t = text.trim();
  const currency = (Object.keys(CURRENCY_SYMBOL) as Currency[]).find((c) => t.startsWith(CURRENCY_SYMBOL[c]) || t.startsWith(c)) ?? 'INR';
  return { amount: Number(t.replace(/[^0-9.]/g, '')), currency };
}
