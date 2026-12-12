import { useLayoutEffect, useRef, useState } from 'react';

import { FLEET } from '@/data/fleet';
import { FLAGSHIP, T, type ShipmentId } from '@/data/shipment';
import { SURAT } from '@/lib/fleet';
import { showUsd, showUsdCompact, usdIn, type Currency } from '@/lib/money';
import { milestoneStatuses, type Schedule } from '@/lib/schedule';
import { useScheduleFor, useShipment } from '@/store/shipment';

/** Tariff for what a delay costs one shipment. Rates are illustrative. */
interface WhatIfParams {
  /** Delay the box can absorb before it misses its vessel; null once it has sailed or flown. */
  rollAfterH: number | null;
  /** Extra wait when it does miss: the next sailing. */
  rollShiftH: number;
  rollFee: number;
  storageFreeH: number;
  storagePerDay: number;
  detentionFreeH: number;
  detentionPerDay: number;
  slaFreeH: number;
  slaPerDay: number;
  carryPerH: number;
  where: string;
  /** What the terminal bills in. */
  currency: Currency;
}

function paramsFor(id: ShipmentId, schedule: Schedule, nowH: number, hold: boolean): WhatIfParams {
  const value = FLEET[id].valueUsd;
  const carryPerH = (value * 0.09) / 8760;
  const ms = milestoneStatuses(schedule, nowH, nowH);
  if (id === FLAGSHIP) {
    const cutoff = schedule.cutoffH ?? nowH + T.cutoff;
    return {
      rollAfterH: ms.loaded === 'done' ? null : Math.max(0, cutoff - Math.max(nowH, schedule.gateInH)),
      rollShiftH: T.nextSailingShiftH,
      rollFee: 1450,
      storageFreeH: 24,
      storagePerDay: 180,
      detentionFreeH: 48,
      detentionPerDay: 95,
      slaFreeH: 48,
      slaPerDay: value * 0.005,
      carryPerH,
      where: 'JNPT terminal',
      currency: 'INR',
    };
  }
  if (id === 'SHP-2611-0494') {
    return {
      rollAfterH: ms.loaded === 'done' ? null : Math.max(0, SURAT.cutoffH - nowH),
      rollShiftH: SURAT.nextSailingShiftH,
      rollFee: 980,
      storageFreeH: hold ? 0 : 24,
      storagePerDay: 260,
      detentionFreeH: 24,
      detentionPerDay: 85,
      slaFreeH: 72,
      slaPerDay: value * 0.004,
      carryPerH,
      where: 'Mundra MICT',
      currency: 'INR',
    };
  }
  return {
    rollAfterH: null,
    rollShiftH: 0,
    rollFee: 0,
    storageFreeH: 12,
    storagePerDay: 310,
    detentionFreeH: 24,
    detentionPerDay: 40,
    slaFreeH: 12,
    slaPerDay: value * 0.01,
    carryPerH,
    where: 'FRA cool room',
    currency: 'EUR',
  };
}

interface Breakdown {
  storage: number;
  detention: number;
  roll: number;
  sla: number;
  carry: number;
  total: number;
  effectiveH: number;
  rolled: boolean;
}

function costAt(p: WhatIfParams, h: number): Breakdown {
  const rolled = p.rollAfterH !== null && h > p.rollAfterH;
  const eff = h + (rolled ? p.rollShiftH : 0);
  const storage = (Math.max(0, eff - p.storageFreeH) / 24) * p.storagePerDay;
  const detention = (Math.max(0, eff - p.detentionFreeH) / 24) * p.detentionPerDay;
  const roll = rolled ? p.rollFee : 0;
  const sla = (Math.max(0, eff - p.slaFreeH) / 24) * p.slaPerDay;
  const carry = eff * p.carryPerH;
  return { storage, detention, roll, sla, carry, total: storage + detention + roll + sla + carry, effectiveH: eff, rolled };
}

const H = 280;
const PAD = { l: 62, r: 16, t: 22, b: 30 };
const MAX_H = 72;

const SERIES: { label: string; hex: string; of: (b: Breakdown) => number }[] = [
  { label: 'Stock tied up', hex: '#2747B8', of: (b) => b.carry },
  { label: 'Storage and container detention', hex: '#B8690B', of: (b) => b.storage + b.detention },
  { label: 'Buyer’s late penalty', hex: '#1E8A63', of: (b) => b.sla },
  { label: 'Missed-vessel fee', hex: '#8E4FB0', of: (b) => b.roll },
];

/**
 * Drag a hypothetical delay and see what it costs, and what the cost is made of. The
 * stack steps up where the box would miss its vessel's cutoff.
 */
export function DemurrageWhatIf() {
  const id = useShipment((s) => s.selected);
  const nowH = useShipment((s) => s.nowH);
  const hold = useShipment((s) => s.hold0494 === 'active');
  const schedule = useScheduleFor(id);
  const p = paramsFor(id, schedule, nowH, hold);
  const [delay, setDelay] = useState(24);
  const [drag, setDrag] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(760);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, e.contentRect.width)));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const roll = p.rollAfterH;
  // Sample both sides of the cutoff so the step is drawn as a step.
  const hours = [...Array.from({ length: MAX_H * 2 + 1 }, (_, i) => i / 2), ...(roll !== null && roll < MAX_H ? [roll, roll + 0.001] : [])].sort((a, b) => a - b);
  const costs = hours.map((h) => costAt(p, h));
  const rate = usdIn(1, p.currency);
  const peak = Math.max(500, ...costs.map((c) => c.total)) * rate;
  const mag = 10 ** Math.floor(Math.log10(peak / 4));
  const step = ([1, 2, 2.5, 5, 10].find((k) => k * mag >= peak / 4) ?? 10) * mag;
  const ticks = Array.from({ length: Math.ceil(peak / step) + 1 }, (_, i) => (i * step) / rate);
  const yMax = ticks[ticks.length - 1];
  const x = (h: number) => PAD.l + (h / MAX_H) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - (v / yMax) * (H - PAD.t - PAD.b);
  const layers = SERIES.map((ser, k) => {
    const base = costs.map((c) => SERIES.slice(0, k).reduce((a, q) => a + q.of(c), 0));
    const top = hours.map((h, i) => `${i ? 'L' : 'M'}${x(h).toFixed(1)} ${y(base[i] + ser.of(costs[i])).toFixed(1)}`).join('');
    const back = hours.map((h, i) => `L${x(h).toFixed(1)} ${y(base[i]).toFixed(1)}`).reverse().join('');
    return { ...ser, d: `${top}${back}Z` };
  });
  const b = costAt(p, delay);
  const before = roll !== null && delay > roll ? costAt(p, Math.floor(roll)) : null;
  const money = (n: number) => showUsd(n, p.currency);
  const set = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setDelay(Math.round(Math.max(0, Math.min(MAX_H, ((px - PAD.l) / (W - PAD.l - PAD.r)) * MAX_H))));
  };

  return (
    <section className="glass mt-5 rounded-[8px] px-6 pt-5 pb-6" aria-label="Cost of a delay">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-semibold text-ink">What would a delay cost?</h2>
        <span className="text-[13px] text-muted">
          {roll !== null ? (
            <>
              <span className="num text-ink">{Math.round(roll)} h</span> of slack before this box misses its vessel
            </>
          ) : (
            'Already under way, so there is no vessel to miss'
          )}
        </span>
      </header>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_310px] gap-8 max-lg:grid-cols-1">
        <div ref={box} className="min-w-0">
          <svg
            width={W}
            height={H}
            className="block cursor-ew-resize touch-pan-y select-none"
            role="img"
            aria-label={`${delay} hours of delay costs ${money(b.total)}.`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag(true);
              set(e);
            }}
            onPointerMove={(e) => drag && set(e)}
            onPointerUp={() => setDrag(false)}
            onPointerCancel={() => setDrag(false)}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="rgb(28 35 33 / 0.1)" />
                <text x={PAD.l - 10} y={y(t) + 4} textAnchor="end" fontSize={11.5} fill="#56605b" className="num">
                  {showUsdCompact(t, p.currency)}
                </text>
              </g>
            ))}
            {[0, 12, 24, 36, 48, 60, 72].map((h) => (
              <text key={h} x={x(h)} y={H - 9} textAnchor={h === 72 ? 'end' : 'middle'} fontSize={11.5} fill="#56605b" className="num">
                {h} h
              </text>
            ))}
            {layers.map((l) => (
              <path key={l.label} d={l.d} fill={l.hex} stroke="var(--plate)" strokeWidth={1.5} />
            ))}
            <rect x={x(delay)} y={PAD.t - 4} width={Math.max(0, W - PAD.r - x(delay))} height={H - PAD.t - PAD.b + 4} fill="var(--plate)" opacity={0.62} />
            {roll !== null && roll < MAX_H && (
              <g>
                <line x1={x(roll)} x2={x(roll)} y1={PAD.t - 6} y2={H - PAD.b} stroke="#b3261c" strokeWidth={1.5} strokeDasharray="4 3" />
                <text x={x(roll) - 7} y={PAD.t + 6} textAnchor={x(roll) > 150 ? 'end' : 'start'} dx={x(roll) > 150 ? 0 : 14} fontSize={12} fontWeight={600} fill="#b3261c">
                  Misses the vessel
                </text>
              </g>
            )}
            <line x1={x(delay)} x2={x(delay)} y1={PAD.t - 6} y2={H - PAD.b} stroke="#1c2321" strokeWidth={2} />
            <circle cx={x(delay)} cy={y(b.total)} r={6.5} fill="#1c2321" stroke="#fff" strokeWidth={2} />
          </svg>
          <input type="range" min={0} max={MAX_H} value={delay} onChange={(e) => setDelay(Number(e.target.value))} aria-label="Delay in hours" className="mt-2 block" style={{ accentColor: '#1c2321', marginLeft: PAD.l - 8, width: `calc(100% - ${PAD.l + PAD.r - 16}px)` }} />
        </div>
        <div>
          <p className="text-[13px] text-muted">
            A delay of <span className="num font-semibold text-ink">{delay} h</span>
            {b.rolled && (
              <>
                {' '}
                becomes <span className="num font-semibold text-[var(--color-crimson)]">{Math.round(b.effectiveH)} h</span>
              </>
            )}
          </p>
          <div className="num mt-1.5 text-[34px] leading-none font-semibold tracking-[-0.03em] text-ink">{money(b.total)}</div>
          <dl className="mt-5">
            {[...SERIES].reverse().map((q) => (
              <div key={q.label} className="flex items-center gap-2.5 border-t border-[var(--color-hairline)] py-2.5 text-[13px]">
                <span className="h-3 w-3 rounded-[2px]" style={{ background: q.hex }} />
                <dt className="flex-1 text-[var(--color-ink-2)]">{q.label}</dt>
                <dd className="num text-ink">{money(q.of(b))}</dd>
              </div>
            ))}
          </dl>
          {before && (
            <p className="mt-2 rounded-[6px] bg-[var(--graphite)] px-3.5 py-3 text-[13px] leading-snug text-white">
              Acting inside the first <span className="num">{Math.floor(roll!)} h</span> saves <span className="num font-semibold">{money(b.total - before.total)}</span>.
            </p>
          )}
          <p className="mt-3 text-[12px] text-subtle">Illustrative tariff, {p.where}.</p>
        </div>
      </div>
    </section>
  );
}
