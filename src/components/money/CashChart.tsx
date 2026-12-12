import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';

import type { LedgerRow } from '@/components/dash/ledger';
import { formatStamp, hourToDate } from '@/lib/format';
import { formatCompact, parseMoney, toInr } from '@/lib/money';

/** In and out are the two validated series hues on this dark surface. */
const IN = '#6A8BF5';
const OUT = '#C77A1F';

export interface CashEvent {
  row: LedgerRow;
  inr: number;
  into: boolean;
  /** Net position once this one has moved. */
  after: number;
}

// eslint-disable-next-line react-refresh/only-export-components
export function cashEvents(rows: LedgerRow[]): CashEvent[] {
  let net = 0;
  return [...rows]
    .sort((a, b) => a.dueH - b.dueH)
    .map((row) => {
      const p = parseMoney(row.original);
      const into = row.role === 'exporter';
      const inr = toInr(p.amount, p.currency);
      net += into ? inr : -inr;
      return { row, inr, into, after: net };
    });
}

const H = 320;
const PAD = { l: 66, r: 24, t: 18 };
const PLOT = 206;
const LANE = { in: 240, out: 270 };

/**
 * Net cash across the book: a step for every invoice on the hour it falls due. Two rows
 * under the curve show the individual payments, so small ones are not lost beside the
 * export proceeds. Select a payment to open its invoice.
 */
export function CashChart({ events, nowH, onOpen }: { events: CashEvent[]; nowH: number; onOpen: (r: LedgerRow) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  const [on, setOn] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lo = Math.min(nowH, events[0]?.row.dueH ?? nowH) - 24;
  const hi = Math.max(nowH, events[events.length - 1]?.row.dueH ?? nowH) + 48;
  const min = Math.min(0, ...events.map((e) => e.after));
  const max = Math.max(1, ...events.map((e) => e.after));
  const step = niceStep((max - min) / 4);
  // A dip too small to see does not earn a whole tick of empty chart.
  const y0 = min > -0.25 * step ? 0 : Math.floor(min / step) * step;
  const y1 = Math.ceil(max / step) * step;
  const x = (h: number) => PAD.l + ((h - lo) / (hi - lo)) * (w - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - y0) / (y1 - y0)) * (PLOT - PAD.t);
  const ticks = Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step);
  const weeks = useMemo(() => {
    const out: number[] = [];
    const d = hourToDate(lo);
    for (let h = lo + ((8 - d.getDay()) % 7) * 24 - d.getHours(); h < hi; h += 168) if (h > lo) out.push(h);
    return out;
  }, [lo, hi]);

  const line = (from: number, to: number) => {
    let level = 0;
    let d = '';
    for (const e of events) {
      const h = e.row.dueH;
      if (h <= from) {
        level = e.after;
        continue;
      }
      if (!d) d = `M${x(from)} ${y(level)}`;
      if (h > to) break;
      d += `H${x(h)}V${y(e.after)}`;
      level = e.after;
    }
    return `${d || `M${x(from)} ${y(level)}`}H${x(to)}`;
  };
  const r = (v: number) => Math.max(5, Math.min(13, Math.sqrt(v) / 1500 + 4));
  const pick = on !== null ? events[on] : null;
  const tipX = pick ? Math.max(8, Math.min(w - 258, x(pick.row.dueH) - 125)) : 0;

  return (
    <div ref={box} className="relative" onPointerLeave={() => setOn(null)}>
      <svg
        width={w}
        height={H}
        role="img"
        aria-label={`Net cash by due date. ${events.length} payments, ending at ${formatCompact(events[events.length - 1]?.after ?? 0)}.`}
        onPointerMove={(e) => {
          const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
          const py = e.clientY - e.currentTarget.getBoundingClientRect().top;
          let best = -1;
          let d = 60;
          events.forEach((ev, i) => {
            // Pointing at a lane only picks from that lane.
            if (py > PLOT + 18 && ev.into !== py < (LANE.in + LANE.out) / 2) return;
            const k = Math.abs(x(ev.row.dueH) - px);
            if (k < d) [best, d] = [i, k];
          });
          setOn(best < 0 ? null : best);
        }}
        onClick={() => pick && onOpen(pick.row)}
        className={pick ? 'cursor-pointer' : undefined}
      >
        <defs>
          <linearGradient id="cash-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff" stopOpacity={0.16} />
            <stop offset="100%" stopColor="#fff" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} stroke="#fff" strokeOpacity={t === 0 ? 0.35 : 0.09} />
            <text x={PAD.l - 12} y={y(t) + 4} textAnchor="end" fontSize={11.5} fill="#fff" fillOpacity={0.66} className="num">
              {t === 0 ? '₹0' : formatCompact(t)}
            </text>
          </g>
        ))}
        {weeks.map((h) => (
          <text key={h} x={x(h)} y={H - 8} textAnchor="middle" fontSize={11.5} fill="#fff" fillOpacity={0.66} className="num">
            {hourToDate(h).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
          </text>
        ))}
        <path d={`${line(lo, hi)}V${y(0)}H${x(lo)}Z`} fill="url(#cash-fill)" />
        <path d={line(nowH, hi)} fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={2} strokeDasharray="2 4" />
        <motion.path d={line(lo, nowH)} fill="none" stroke="#fff" strokeWidth={2.5} strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
        <line x1={x(nowH)} x2={x(nowH)} y1={PAD.t} y2={LANE.out + 14} stroke="#fff" strokeOpacity={0.5} />
        <text x={x(nowH) + 7} y={PAD.t + 10} fontSize={12} fill="#fff" fontWeight={600}>
          Today
        </text>
        {pick && <line x1={x(pick.row.dueH)} x2={x(pick.row.dueH)} y1={y(pick.after)} y2={pick.into ? LANE.in : LANE.out} stroke={pick.into ? IN : OUT} strokeWidth={1.5} />}
        {(['in', 'out'] as const).map((k) => (
          <g key={k}>
            <line x1={PAD.l} x2={w - PAD.r} y1={LANE[k]} y2={LANE[k]} stroke="#fff" strokeOpacity={0.09} />
            <text x={PAD.l - 12} y={LANE[k] + 4} textAnchor="end" fontSize={11.5} fill="#fff" fillOpacity={0.8}>
              {k === 'in' ? 'Comes in' : 'Goes out'}
            </text>
          </g>
        ))}
        {events.map((e, i) => (
          <circle
            key={e.row.id}
            cx={x(e.row.dueH)}
            cy={e.into ? LANE.in : LANE.out}
            r={r(e.inr) + (on === i ? 2 : 0)}
            fill={e.row.status === 'Settled' ? (e.into ? IN : OUT) : '#1c2321'}
            stroke={e.into ? IN : OUT}
            strokeWidth={2}
            style={{ transition: 'r 150ms' }}
          />
        ))}
        {pick && <circle cx={x(pick.row.dueH)} cy={y(pick.after)} r={5} fill="#fff" stroke="#1c2321" strokeWidth={2} />}
      </svg>
      {pick && (
        <div className="pointer-events-none absolute z-10 w-[250px] rounded-[6px] bg-white px-3.5 py-3 text-[12.5px] text-ink shadow-[0_18px_40px_-14px_rgb(0_0_0/0.8)]" style={{ left: tipX, top: y(pick.after) > 120 ? 8 : PLOT - 84 }}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="num text-[15px] font-semibold">
              {pick.into ? '+' : '−'}
              {pick.row.original}
            </span>
            <span className="num text-muted">{formatStamp(pick.row.dueH).slice(4, 10)}</span>
          </div>
          <div className="mt-0.5 truncate">{pick.row.payee}</div>
          <div className="mt-1 flex justify-between text-muted">
            <span>{pick.row.status}</span>
            <span>
              net <span className="num text-ink">{formatCompact(pick.after)}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function niceStep(v: number) {
  const p = 10 ** Math.floor(Math.log10(Math.max(1, v)));
  const f = v / p;
  return (f > 5 ? 10 : f > 2 ? 5 : f > 1 ? 2 : 1) * p;
}
