import { useEffect, useId, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'motion/react';
import { Lock, ShieldAlert, ShieldCheck } from 'lucide-react';

import { BOARD, DIMENSIONS, riskHex, type BoardRow, type Dimension } from '@/lib/command';
import { formatMoney, type Currency } from '@/lib/money';

/**
 * The command center's charts. They are drawn for a dark instrument face: hairline grids one
 * step off the ground, two-pixel lines, labels in text ink, and every value reachable by
 * hover or keyboard as well as by colour.
 */
const INK = '#eef0e9';
const INK2 = '#aab4af';
const INK3 = '#7f8b86';
const HAIR = 'rgb(255 255 255 / 0.1)';

/** Categorical slots for this surface, checked for colour-vision separation. */
// eslint-disable-next-line react-refresh/only-export-components
export const SERIES_DARK = ['#6A8BF5', '#C77A1F', '#21A07A'];

function useWidth<T extends HTMLElement>(initial = 900) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/* --- Parallel coordinates with brushing -------------------------------------------------- */

export type Brushes = Partial<Record<Dimension['key'], [number, number]>>;

const PAD = { t: 58, b: 34, l: 62, r: 62 };

function extent(key: Dimension['key']): [number, number] {
  const vs = BOARD.map((r) => r[key]);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  return lo === hi ? [lo - 1, hi + 1] : [lo, hi];
}

// eslint-disable-next-line react-refresh/only-export-components
export function passes(row: BoardRow, brushes: Brushes) {
  return Object.entries(brushes).every(([k, b]) => !b || (row[k as Dimension['key']] >= b[0] && row[k as Dimension['key']] <= b[1]));
}

/** Gaussian density of one dimension over the board, 0…1, sampled top to bottom. */
function density(key: Dimension['key'], rows: BoardRow[], [lo, hi]: [number, number], n = 40) {
  const bw = 0.085;
  const out = Array.from({ length: n + 1 }, (_, i) => {
    const t = 1 - i / n;
    return rows.reduce((a, r) => a + Math.exp(-0.5 * (((r[key] - lo) / (hi - lo) - t) / bw) ** 2), 0);
  });
  const max = Math.max(...out, 1e-6);
  return out.map((v) => v / max);
}

/**
 * Six dimensions per shipment, one curve each, with the board's distribution standing on
 * every axis. Drag along an axis to keep a range; brushes combine. Click a curve to select.
 */
export function ParallelCoords({ brushes, onBrush, selected, onSelect, height = 380 }: { brushes: Brushes; onBrush: (b: Brushes) => void; selected: string | null; onSelect: (id: string | null) => void; height?: number }) {
  const [box, W] = useWidth<HTMLDivElement>();
  const H = height;
  const svg = useRef<SVGSVGElement>(null);
  const uid = useId().replace(/:/g, '');
  const [drag, setDrag] = useState<{ key: Dimension['key']; y0: number; y1: number } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const ext = useMemo(() => Object.fromEntries(DIMENSIONS.map((d) => [d.key, extent(d.key)])) as Record<Dimension['key'], [number, number]>, []);
  const kept = useMemo(() => BOARD.filter((r) => passes(r, brushes)), [brushes]);
  const dens = useMemo(() => Object.fromEntries(DIMENSIONS.map((d) => [d.key, { all: density(d.key, BOARD, ext[d.key]), kept: density(d.key, kept, ext[d.key]) }])), [ext, kept]);
  const xs = DIMENSIONS.map((_, i) => PAD.l + (i * (W - PAD.l - PAD.r)) / (DIMENSIONS.length - 1));
  const gap = xs[1] - xs[0];
  const plot = H - PAD.t - PAD.b;
  const y = (k: Dimension['key'], v: number) => PAD.t + (1 - (v - ext[k][0]) / (ext[k][1] - ext[k][0])) * plot;
  const inv = (k: Dimension['key'], py: number) => ext[k][0] + (1 - (py - PAD.t) / plot) * (ext[k][1] - ext[k][0]);
  const toY = (clientY: number) => Math.max(PAD.t, Math.min(H - PAD.b, clientY - svg.current!.getBoundingClientRect().top));
  const path = (row: BoardRow) =>
    DIMENSIONS.map((dim, i) => {
      const py = y(dim.key, row[dim.key]);
      if (!i) return `M${xs[0]},${py}`;
      const p0 = y(DIMENSIONS[i - 1].key, row[DIMENSIONS[i - 1].key]);
      return `C${xs[i - 1] + gap * 0.42},${p0} ${xs[i] - gap * 0.42},${py} ${xs[i]},${py}`;
    }).join('');
  const focus = BOARD.find((r) => r.id === (hover ?? selected)) ?? null;
  const ridge = (vals: number[], x: number) => {
    const w = Math.min(34, gap * 0.22);
    return `M${x},${PAD.t}${vals.map((v, i) => `L${(x + v * w).toFixed(1)},${(PAD.t + (i / (vals.length - 1)) * plot).toFixed(1)}`).join('')}L${x},${H - PAD.b}Z`;
  };
  // Draw the quiet curves first so the focused one is never crossed by them.
  const order = [...BOARD].sort((a, b) => Number(a.id === focus?.id) - Number(b.id === focus?.id) || Number(passes(a, brushes)) - Number(passes(b, brushes)));

  return (
    <div ref={box} className="relative">
      <svg
        ref={svg}
        width={W}
        height={H}
        className="block touch-none select-none"
        role="img"
        aria-label={`Parallel coordinates: ${kept.length} of ${BOARD.length} shipments inside the brushed ranges, across value, weight, transit, emissions, demurrage and risk.`}
        onPointerMove={(e) => drag && setDrag({ ...drag, y1: toY(e.clientY) })}
        onPointerUp={() => {
          if (!drag) return;
          const a = Math.min(drag.y0, drag.y1);
          const b = Math.max(drag.y0, drag.y1);
          if (b - a < 4) onBrush({ ...brushes, [drag.key]: undefined });
          else onBrush({ ...brushes, [drag.key]: [inv(drag.key, b), inv(drag.key, a)] });
          setDrag(null);
        }}
      >
        <defs>
          <filter id={`${uid}g`} x="-5%" y="-20%" width="110%" height="140%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <linearGradient id={`${uid}r`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#cfd8d3" stopOpacity="0.05" />
            <stop offset="1" stopColor="#cfd8d3" stopOpacity="0.34" />
          </linearGradient>
        </defs>

        {/* Distributions: the whole board, and what the brushes keep. */}
        {DIMENSIONS.map((d, i) => (
          <g key={d.key}>
            <path d={ridge(dens[d.key].all, xs[i])} fill="rgb(255 255 255 / 0.05)" />
            {kept.length > 1 && <motion.path initial={false} animate={{ d: ridge(dens[d.key].kept, xs[i]) }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} fill={`url(#${uid}r)`} />}
            {[0.25, 0.5, 0.75].map((t) => (
              <line key={t} x1={xs[i] - 4} x2={xs[i]} y1={PAD.t + t * plot} y2={PAD.t + t * plot} stroke={HAIR} />
            ))}
          </g>
        ))}

        {order.map((row) => {
          const ok = passes(row, brushes);
          const on = focus?.id === row.id;
          const d = path(row);
          const c = riskHex(row.risk);
          return (
            <g key={row.id} onPointerEnter={() => setHover(row.id)} onPointerLeave={() => setHover(null)} onClick={() => onSelect(selected === row.id ? null : row.id)} style={{ cursor: 'pointer' }}>
              {on && <path d={d} fill="none" stroke={c} strokeWidth={7} strokeOpacity={0.5} filter={`url(#${uid}g)`} />}
              <motion.path d={d} fill="none" stroke={ok ? c : '#56615c'} strokeWidth={on ? 3 : 2} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1, strokeOpacity: on ? 1 : ok ? (focus ? 0.22 : 0.72) : 0.16 }} transition={{ pathLength: { duration: 1.1, ease: [0.16, 1, 0.3, 1] }, strokeOpacity: { duration: 0.2 } }} />
              <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
            </g>
          );
        })}

        {DIMENSIONS.map((dim, i) => {
          const b = brushes[dim.key];
          return (
            <g key={dim.key}>
              <line x1={xs[i]} x2={xs[i]} y1={PAD.t} y2={H - PAD.b} stroke="rgb(255 255 255 / 0.42)" />
              <text x={xs[i]} y={20} textAnchor="middle" fill={INK} style={{ font: '600 13px var(--font-sans)' }}>
                {dim.label}
              </text>
              <text x={xs[i]} y={PAD.t - 12} textAnchor="middle" fill={INK3} style={{ font: '500 11px var(--font-mono)' }}>
                {dim.fmt(ext[dim.key][1])}
              </text>
              <text x={xs[i]} y={H - 12} textAnchor="middle" fill={INK3} style={{ font: '500 11px var(--font-mono)' }}>
                {dim.fmt(ext[dim.key][0])}
              </text>
              {b && (
                <g>
                  <rect x={xs[i] - 8} width={16} y={y(dim.key, b[1])} height={Math.max(3, y(dim.key, b[0]) - y(dim.key, b[1]))} fill="rgb(255 255 255 / 0.2)" stroke="#fff" strokeWidth={1.2} rx={3} />
                  <text x={xs[i] - 14} y={y(dim.key, b[1]) + 4} textAnchor="end" fill={INK} style={{ font: '600 11px var(--font-mono)' }}>{dim.fmt(b[1])}</text>
                  <text x={xs[i] - 14} y={y(dim.key, b[0]) + 4} textAnchor="end" fill={INK} style={{ font: '600 11px var(--font-mono)' }}>{dim.fmt(b[0])}</text>
                </g>
              )}
              {drag?.key === dim.key && <rect x={xs[i] - 8} width={16} y={Math.min(drag.y0, drag.y1)} height={Math.abs(drag.y1 - drag.y0)} fill="rgb(255 255 255 / 0.3)" rx={3} />}
              <rect
                x={xs[i] - 15}
                width={30}
                y={PAD.t - 4}
                height={plot + 8}
                fill="transparent"
                style={{ cursor: 'ns-resize' }}
                onPointerDown={(e) => {
                  (e.target as Element).setPointerCapture?.(e.pointerId);
                  const py = toY(e.clientY);
                  setDrag({ key: dim.key, y0: py, y1: py });
                }}
              >
                <title>Drag to filter {dim.label.toLowerCase()}; click to clear</title>
              </rect>
            </g>
          );
        })}

        {/* The focused shipment's figures, read off at every axis. */}
        {focus && (
          <g pointerEvents="none">
            {DIMENSIONS.map((dim, i) => {
              const py = y(dim.key, focus[dim.key]);
              const t = dim.fmt(focus[dim.key]);
              const w = t.length * 7.1 + 14;
              const left = i === DIMENSIONS.length - 1;
              return (
                <g key={dim.key}>
                  <circle cx={xs[i]} cy={py} r={5.5} fill={riskHex(focus.risk)} stroke="#101513" strokeWidth={2} />
                  <g transform={`translate(${left ? xs[i] - w - 11 : xs[i] + 11},${py - 11})`}>
                    <rect width={w} height={22} rx={4} fill="#f3f4ee" />
                    <text x={w / 2} y={15} textAnchor="middle" fill="#1c2321" style={{ font: '600 11.5px var(--font-mono)' }}>
                      {t}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        )}
      </svg>
      <div className="flex min-h-[26px] flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[12px]" style={{ color: INK2 }}>
        <span>
          {focus ? (
            <>
              <span className="font-semibold text-white">{focus.lane}</span> <span className="num">{focus.id}</span>
            </>
          ) : (
            'Point at a curve to read its figures.'
          )}
        </span>
        <RiskKey />
      </div>
    </div>
  );
}

export function RiskKey() {
  return (
    <span className="flex items-center gap-4">
      {[
        ['#2FA866', 'On plan, under 40%'],
        ['#E7A51C', 'Watch, 40 to 65%'],
        ['#D63A2F', 'At risk, 66% and over'],
      ].map(([c, l]) => (
        <span key={l} className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="h-2 w-2 rounded-full" style={{ background: c }} /> {l}
        </span>
      ))}
    </span>
  );
}

/* --- Scorecard: one scale per measure, in its own units ------------------------------------- */

export interface ScoreMeasure {
  label: string;
  /** Shown under the label: which way is better. */
  better: string;
  min: number;
  max: number;
  /** True when a smaller number is better; the scale is then reversed so right is always good. */
  lowIsGood?: boolean;
  fmt: (v: number) => string;
  values: number[];
}

/**
 * Candidates compared measure by measure. Each row has its own scale in real units, and
 * the right-hand end is always the better end, so a strong candidate reads as a line down
 * the right side.
 */
export function Scorecard({ names, measures }: { names: string[]; measures: ScoreMeasure[] }) {
  const [focus, setFocus] = useState<number | null>(null);
  const shapes = [
    (c: string) => <circle r={6} fill={c} />,
    (c: string) => <rect x={-5.5} y={-5.5} width={11} height={11} rx={1.5} fill={c} />,
    (c: string) => <path d="M0,-7.5 L7,5.5 L-7,5.5 Z" fill={c} />,
  ];
  const pos = (m: ScoreMeasure, v: number) => {
    const t = (v - m.min) / (m.max - m.min);
    return Math.max(0, Math.min(1, m.lowIsGood ? 1 - t : t));
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Isolate a forwarder">
        {names.map((n, i) => (
          <button
            key={n}
            onMouseEnter={() => setFocus(i)}
            onMouseLeave={() => setFocus(null)}
            onFocus={() => setFocus(i)}
            onBlur={() => setFocus(null)}
            className={clsx('flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-[12px] font-medium transition-colors', focus === i ? 'bg-white text-[#1c2321]' : 'bg-white/[0.07] text-[#dfe4de]')}
          >
            <svg width={14} height={14} viewBox="-8 -8 16 16" aria-hidden>
              {shapes[i](SERIES_DARK[i])}
            </svg>
            {n}
          </button>
        ))}
      </div>
      <ul className="mt-4 space-y-[18px]">
        {measures.map((m) => {
          const ps = m.values.map((v) => pos(m, v));
          const lo = Math.min(...ps);
          const hi = Math.max(...ps);
          const order = m.values.map((_, i) => i).sort((a, b) => Number(a === focus) - Number(b === focus));
          const best = ps.indexOf(hi);
          const read = focus ?? best;
          return (
            <li key={m.label} className="grid grid-cols-[118px_minmax(0,1fr)_84px] items-center gap-3">
              <div className="leading-tight">
                <div className="text-[12.5px] font-semibold text-white">{m.label}</div>
                <div className="text-[11px]" style={{ color: INK3 }}>{m.better}</div>
              </div>
              <div className="relative h-5">
                <div className="absolute inset-x-0 top-1/2 h-px bg-white/16" />
                {[0, 0.5, 1].map((t) => (
                  <div key={t} className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-white/22" style={{ left: `${t * 100}%` }} />
                ))}
                <div className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-white/28" style={{ left: `${lo * 100}%`, width: `${(hi - lo) * 100}%` }} />
                {order.map((i) => (
                  <motion.svg
                    key={i}
                    width={20}
                    height={20}
                    viewBox="-10 -10 20 20"
                    className="absolute top-0 overflow-visible"
                    initial={{ left: '0%', opacity: 0 }}
                    animate={{ left: `${ps[i] * 100}%`, opacity: focus === null || focus === i ? 1 : 0.28 }}
                    transition={{ left: { duration: 0.8, ease: [0.16, 1, 0.3, 1] }, opacity: { duration: 0.15 } }}
                    style={{ x: -10 }}
                  >
                    <g stroke="#101513" strokeWidth={2} style={{ paintOrder: 'stroke' }}>{shapes[i](SERIES_DARK[i])}</g>
                    <title>{`${names[i]}: ${m.fmt(m.values[i])}`}</title>
                  </motion.svg>
                ))}
              </div>
              <div className="num text-right text-[13px] font-semibold text-white">
                {m.fmt(m.values[read])}
                {focus === null && <div className="truncate font-sans text-[10.5px] font-normal" style={{ color: INK3 }}>{names[best].split(' ')[0]}</div>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* --- Money through proof ----------------------------------------------------------------------- */

export interface Flow {
  label: string;
  /** The payout, in the currency it is paid in. */
  amount: number;
  currency: Currency;
  usd: number;
  /** The milestone that opens the gate. */
  proof: string;
  state: 'released' | 'locked' | 'blocked';
}

const FLOW_TONE = { released: '#2fb873', locked: '#8d9a95', blocked: '#e2493d' };
const FLOW_WORD = { released: 'Released', locked: 'Waiting for proof', blocked: 'Blocked' };

/**
 * Every payout on the shipment, from escrow, through the proof that releases it, to the
 * party. Money moves through an open gate and stands still behind a shut one.
 */
export function MoneySankey({ flows }: { flows: Flow[] }) {
  const [box, W] = useWidth<HTMLDivElement>(760);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const narrow = W < 560;
  const ROW = 78;
  const H = flows.length * ROW + 8;
  const left = narrow ? 14 : 112;
  const gate = narrow ? W * 0.4 : W * 0.47;
  const right = narrow ? W * 0.56 : W - 236;
  // Width follows value on a log scale: the LC is a hundred times the haulage bill.
  const lg = flows.map((f) => Math.log10(Math.max(10, f.usd)));
  const thick = lg.map((v) => 8 + ((v - 2) / 3.4) * 34);
  const srcTotal = thick.reduce((a, b) => a + b, 0);
  const rows = useMemo(() => {
    const tops = thick.map((_, i) => H / 2 - srcTotal / 2 + thick.slice(0, i).reduce((a, b) => a + b, 0));
    return flows.map((_, i) => ({ y0: tops[i] + thick[i] / 2, y1: 8 + i * ROW + ROW / 2 - 4 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flows.length, W]);
  const bez = (a: number, b: number, t: number) => {
    const u = 1 - t;
    return u * u * u * a + 3 * u * u * t * a + 3 * u * t * t * b + t * t * t * b;
  };

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr;
    cv.height = H * dpr;
    const ctx = cv.getContext('2d')!;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const ps = flows.flatMap((f, i) => Array.from({ length: Math.round(26 + thick[i] * 1.5) }, (_, k) => ({ i, off: ((k * 0.61803) % 1 + 1) % 1, lane: ((k * 0.7549) % 1) - 0.5, v: 0.07 + ((k * 0.3247) % 1) * 0.05, f })));
    let raf = 0;
    let vis = true;
    const io = new IntersectionObserver(([e]) => {
      vis = e.isIntersecting;
      if (vis && !still) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(draw);
      }
    });
    const draw = (now: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      for (const p of ps) {
        const r = rows[p.i];
        const open = p.f.state === 'released';
        // Behind a shut gate the money queues: it fills the first half and drifts in place.
        const t = open ? (p.off + (still ? 0 : (now / 1000) * p.v)) % 1 : p.off * 0.94 + (still ? 0 : Math.sin(now / 900 + p.off * 40) * 0.006);
        const x = open ? left + t * (right - left) : left + t * (gate - 14 - left);
        const tx = Math.min(1, (x - left) / (gate - left));
        const y = bez(r.y0, r.y1, tx) + p.lane * (thick[p.i] - 5);
        const a = open ? Math.sin(Math.min(1, t * 8) * (Math.PI / 2)) * Math.min(1, (1 - t) * 8) : 0.5;
        ctx.globalAlpha = a * (hover === null || hover === p.i ? 1 : 0.2);
        ctx.fillStyle = open ? '#b9ffd9' : FLOW_TONE[p.f.state];
        ctx.beginPath();
        ctx.arc(x, y, open ? 1.5 : 1.3, 0, 7);
        ctx.fill();
      }
      if (!still && vis) raf = requestAnimationFrame(draw);
    };
    io.observe(cv);
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, H, flows, rows, hover, left, gate, right]);

  return (
    <div ref={box} className="relative" style={{ height: H }}>
      <svg width={W} height={H} className="absolute inset-0" role="img" aria-label={flows.map((f) => `${f.label}: ${formatMoney(f.amount, f.currency)}, ${FLOW_WORD[f.state].toLowerCase()}, on ${f.proof}`).join('. ')}>
        <defs>
          {flows.map((f, i) => (
            <linearGradient key={i} id={`mf${i}`} x1="0" x2="1">
              <stop offset="0" stopColor="#cfd8d3" stopOpacity="0.1" />
              <stop offset="1" stopColor={FLOW_TONE[f.state]} stopOpacity="0.38" />
            </linearGradient>
          ))}
        </defs>
        {!narrow && (
          <>
            <rect x={left - 12} y={H / 2 - srcTotal / 2 - 4} width={8} height={srcTotal + 8} rx={2} fill="#dfe4de" />
            <text x={left - 22} y={H / 2 - 2} textAnchor="end" fill={INK} style={{ font: '600 13px var(--font-sans)' }}>Escrow</text>
            <text x={left - 22} y={H / 2 + 14} textAnchor="end" fill={INK3} style={{ font: '400 11px var(--font-sans)' }}>and buyer’s LC</text>
          </>
        )}
        {flows.map((f, i) => {
          const { y0, y1 } = rows[i];
          const t = thick[i] / 2;
          const mx = left + (gate - left) / 2;
          const dim = hover !== null && hover !== i;
          return (
            <g key={f.label} opacity={dim ? 0.35 : 1} style={{ transition: 'opacity 160ms' }}>
              <path d={`M${left},${y0 - t} C${mx},${y0 - t} ${mx},${y1 - t} ${gate},${y1 - t} L${gate},${y1 + t} C${mx},${y1 + t} ${mx},${y0 + t} ${left},${y0 + t} Z`} fill={`url(#mf${i})`} />
              {f.state === 'released' ? (
                <rect x={gate} y={y1 - t} width={right - gate} height={t * 2} fill={FLOW_TONE.released} fillOpacity={0.38} />
              ) : (
                <path d={`M${gate + 6},${y1} L${right - 4},${y1}`} stroke="rgb(255 255 255 / 0.2)" strokeWidth={1.5} strokeDasharray="5 5" />
              )}
              <rect x={right - 4} y={y1 - t - 2} width={5} height={t * 2 + 4} rx={2} fill={FLOW_TONE[f.state]} />
            </g>
          );
        })}
      </svg>
      <canvas ref={canvas} className="pointer-events-none absolute inset-0" style={{ width: W, height: H }} aria-hidden />
      {flows.map((f, i) => {
        const Icon = f.state === 'released' ? ShieldCheck : f.state === 'blocked' ? ShieldAlert : Lock;
        return (
          <div key={f.label} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} className="absolute inset-x-0" style={{ top: 8 + i * ROW - 4, height: ROW }}>
            <div className="absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-[5px] bg-[#f3f4ee] px-2.5 py-1.5 text-[11.5px] font-semibold whitespace-nowrap text-[#1c2321] shadow-[0_6px_18px_-6px_rgb(0_0_0/0.8)]" style={{ left: gate }}>
              <Icon size={13} style={{ color: f.state === 'released' ? '#1f7a47' : f.state === 'blocked' ? '#b4261b' : '#4b5450' }} /> {f.proof}
            </div>
            <div className="absolute top-1/2 -translate-y-1/2 pl-3 leading-tight" style={{ left: right }}>
              <div className="num text-[15px] font-semibold text-white">{formatMoney(f.amount, f.currency)}</div>
              <div className="mt-0.5 text-[12px]" style={{ color: INK2 }}>{f.label}</div>
              <div className="text-[11px]" style={{ color: INK3 }}>{FLOW_WORD[f.state]}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
