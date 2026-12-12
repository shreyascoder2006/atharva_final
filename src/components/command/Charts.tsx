import { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';

import { BOARD, DIMENSIONS, riskHex, type BoardRow, type Dimension } from '@/lib/command';

/* --- Parallel coordinates with brushing -------------------------------------------------- */

export type Brushes = Partial<Record<Dimension['key'], [number, number]>>;

const PW = 900;
const PH = 300;
const PAD = { t: 34, b: 34, l: 40, r: 40 };

function extent(key: Dimension['key']): [number, number] {
  const vs = BOARD.map((r) => r[key]);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  return lo === hi ? [lo - 1, hi + 1] : [lo, hi];
}

export function passes(row: BoardRow, brushes: Brushes) {
  return Object.entries(brushes).every(([k, b]) => !b || (row[k as Dimension['key']] >= b[0] && row[k as Dimension['key']] <= b[1]));
}

/**
 * Six dimensions per shipment, one polyline each. Drag along any axis to keep only the
 * shipments inside that range; brushes combine. Click a line to select the shipment.
 */
export function ParallelCoords({ brushes, onBrush, selected, onSelect }: { brushes: Brushes; onBrush: (b: Brushes) => void; selected: string | null; onSelect: (id: string | null) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ key: Dimension['key']; y0: number; y1: number } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const ext = useMemo(() => Object.fromEntries(DIMENSIONS.map((d) => [d.key, extent(d.key)])) as Record<Dimension['key'], [number, number]>, []);
  const xs = DIMENSIONS.map((_, i) => PAD.l + (i * (PW - PAD.l - PAD.r)) / (DIMENSIONS.length - 1));
  const y = (k: Dimension['key'], v: number) => {
    const [lo, hi] = ext[k];
    return PAD.t + (1 - (v - lo) / (hi - lo)) * (PH - PAD.t - PAD.b);
  };
  const inv = (k: Dimension['key'], py: number) => {
    const [lo, hi] = ext[k];
    return lo + (1 - (py - PAD.t) / (PH - PAD.t - PAD.b)) * (hi - lo);
  };
  const toSvgY = (clientY: number) => {
    const r = svg.current!.getBoundingClientRect();
    return Math.max(PAD.t, Math.min(PH - PAD.b, ((clientY - r.top) / r.height) * PH));
  };

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${PW} ${PH}`}
      className="block w-full touch-none select-none"
      role="img"
      aria-label="Parallel coordinates of every shipment across six dimensions"
      onPointerMove={(e) => drag && setDrag({ ...drag, y1: toSvgY(e.clientY) })}
      onPointerUp={() => {
        if (!drag) return;
        const a = Math.min(drag.y0, drag.y1);
        const b = Math.max(drag.y0, drag.y1);
        if (b - a < 4) onBrush({ ...brushes, [drag.key]: undefined });
        else onBrush({ ...brushes, [drag.key]: [inv(drag.key, b), inv(drag.key, a)] });
        setDrag(null);
      }}
    >
      {/* Lines. */}
      {BOARD.map((row) => {
        const ok = passes(row, brushes);
        const sel = selected === row.id;
        const hov = hover === row.id;
        const d = DIMENSIONS.map((dim, i) => `${i ? 'L' : 'M'}${xs[i]},${y(dim.key, row[dim.key])}`).join(' ');
        return (
          <g key={row.id} onPointerEnter={() => setHover(row.id)} onPointerLeave={() => setHover(null)} onClick={() => onSelect(sel ? null : row.id)} style={{ cursor: 'pointer' }}>
            <path d={d} fill="none" stroke="transparent" strokeWidth={10} />
            <motion.path
              d={d}
              fill="none"
              stroke={sel ? '#2747b8' : ok ? riskHex(row.risk) : '#9aa19a'}
              initial={false}
              animate={{ strokeOpacity: sel || hov ? 1 : ok ? 0.75 : 0.14, strokeWidth: sel ? 3.2 : hov ? 2.4 : row.flagship ? 2 : 1.4 }}
              transition={{ duration: 0.25 }}
            />
          </g>
        );
      })}
      {/* Axes. */}
      {DIMENSIONS.map((dim, i) => {
        const b = brushes[dim.key];
        const [lo, hi] = ext[dim.key];
        return (
          <g key={dim.key}>
            <line x1={xs[i]} x2={xs[i]} y1={PAD.t} y2={PH - PAD.b} stroke="#1c2321" strokeWidth={1.5} />
            <text x={xs[i]} y={16} textAnchor="middle" fill="#1c2321" style={{ font: '650 11px var(--font-plate)', fontStretch: '78%', letterSpacing: '0.06em' }}>
              {dim.label.toUpperCase()}
            </text>
            <text x={xs[i]} y={PAD.t - 6} textAnchor="middle" fill="#6b736f" style={{ font: '500 10px var(--font-mono)' }}>
              {dim.fmt(hi)}
            </text>
            <text x={xs[i]} y={PH - PAD.b + 16} textAnchor="middle" fill="#6b736f" style={{ font: '500 10px var(--font-mono)' }}>
              {dim.fmt(lo)}
            </text>
            {b && <rect x={xs[i] - 9} width={18} y={y(dim.key, b[1])} height={Math.max(2, y(dim.key, b[0]) - y(dim.key, b[1]))} fill="#2747b8" fillOpacity={0.22} stroke="#2747b8" rx={2} />}
            {drag?.key === dim.key && <rect x={xs[i] - 9} width={18} y={Math.min(drag.y0, drag.y1)} height={Math.abs(drag.y1 - drag.y0)} fill="#2747b8" fillOpacity={0.3} rx={2} />}
            <rect
              x={xs[i] - 14}
              width={28}
              y={PAD.t}
              height={PH - PAD.t - PAD.b}
              fill="transparent"
              style={{ cursor: 'ns-resize' }}
              onPointerDown={(e) => {
                (e.target as Element).setPointerCapture?.(e.pointerId);
                const py = toSvgY(e.clientY);
                setDrag({ key: dim.key, y0: py, y1: py });
              }}
            >
              <title>Drag to filter {dim.label.toLowerCase()}; click to clear</title>
            </rect>
          </g>
        );
      })}
    </svg>
  );
}

/* --- Radar: partner scorecard ------------------------------------------------------------- */

export interface RadarSeries {
  name: string;
  color: string;
  values: number[];
}

export function Radar({ axes, series, size = 300 }: { axes: string[]; series: RadarSeries[]; size?: number }) {
  const [focus, setFocus] = useState<string | null>(null);
  const c = size / 2;
  const R = size / 2 - 46;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
    return [c + Math.cos(a) * R * v, c + Math.sin(a) * R * v] as const;
  };
  return (
    <div>
      <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto block w-full max-w-[340px]" role="img" aria-label="Partner scorecard radar">
        {[0.25, 0.5, 0.75, 1].map((k) => (
          <polygon key={k} points={axes.map((_, i) => pt(i, k).join(',')).join(' ')} fill="none" stroke="rgb(28 35 33 / 0.14)" />
        ))}
        {axes.map((a, i) => {
          const [x, y] = pt(i, 1);
          const [lx, ly] = pt(i, 1.2);
          return (
            <g key={a}>
              <line x1={c} y1={c} x2={x} y2={y} stroke="rgb(28 35 33 / 0.14)" />
              <text x={lx} y={ly + 3} textAnchor="middle" fill="#4b5450" style={{ font: '600 10px var(--font-plate)', fontStretch: '80%', letterSpacing: '0.05em' }}>
                {a.toUpperCase()}
              </text>
            </g>
          );
        })}
        {series.map((s) => {
          const on = !focus || focus === s.name;
          return (
            <motion.polygon
              key={s.name}
              points={s.values.map((v, i) => pt(i, v).join(',')).join(' ')}
              fill={s.color}
              stroke={s.color}
              strokeWidth={2}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1, fillOpacity: on ? 0.16 : 0.02, strokeOpacity: on ? 1 : 0.2 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              style={{ transformOrigin: `${c}px ${c}px` }}
            />
          );
        })}
      </svg>
      <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
        {series.map((s) => (
          <li key={s.name}>
            <button onMouseEnter={() => setFocus(s.name)} onMouseLeave={() => setFocus(null)} onFocus={() => setFocus(s.name)} onBlur={() => setFocus(null)} className="flex items-center gap-1.5 text-[12px] text-[var(--color-ink-2)]">
              <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: s.color }} /> {s.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --- Sankey: where the money waits ---------------------------------------------------------- */

export interface Flow {
  label: string;
  sub: string;
  usd: number;
  state: 'released' | 'locked' | 'blocked';
}

/**
 * The buyer's money on the left, the escrow in the middle, each party's payout on the right.
 * Band width is value; colour is state. Released bands flow; locked ones wait for proof.
 */
export function MoneySankey({ total, flows }: { total: number; flows: Flow[] }) {
  const W = 720;
  const H = 300;
  const sum = flows.reduce((a, f) => a + f.usd, 0) || 1;
  const scale = (H - 60) / sum;
  // Right side: every payout gets a readable slot; the rest of the height goes by value.
  const GAPR = 16;
  const minH = 30;
  const free = H - 60 - GAPR * (flows.length - 1) - minH * flows.length;
  const rightH = flows.map((f) => minH + Math.max(0, free) * (f.usd / sum));
  let yR = 30;
  let yM = 30 + 0;
  const tone = { released: '#2FA866', locked: '#2747B8', blocked: '#D63A2F' };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Money flow from buyer through escrow to each party">
      <rect x={20} y={30} width={18} height={H - 60} rx={2} fill="#1c2321" />
      <text x={20} y={20} fill="#1c2321" style={{ font: '650 11px var(--font-plate)', fontStretch: '78%', letterSpacing: '0.06em' }}>BUYER LC · ${Math.round(total / 1000)}K</text>
      <rect x={330} y={30} width={18} height={H - 60} rx={2} fill="#4b5450" />
      <text x={339} y={20} textAnchor="middle" fill="#1c2321" style={{ font: '650 11px var(--font-plate)', fontStretch: '78%', letterSpacing: '0.06em' }}>ESCROW</text>
      {flows.map((f, i) => {
        const h = rightH[i];
        const yl = yM;
        const yr = yR;
        yM += f.usd * scale;
        yR += h + GAPR;
        const ml = 38;
        const mr = 330;
        const rl = 348;
        const rr = 470;
        const band = (x0: number, y0: number, h0: number, x1: number, y1: number, h1: number) =>
          `M${x0},${y0} C${(x0 + x1) / 2},${y0} ${(x0 + x1) / 2},${y1} ${x1},${y1} L${x1},${y1 + h1} C${(x0 + x1) / 2},${y1 + h1} ${(x0 + x1) / 2},${y0 + h0} ${x0},${y0 + h0} Z`;
        const hm = Math.max(1.5, f.usd * scale);
        return (
          <g key={f.label}>
            <path d={band(ml, yl, hm, mr, yl, hm)} fill="#9aa19a" fillOpacity={0.28} />
            <motion.path
              d={band(rl, yl, hm, rr, yr, h)}
              fill={tone[f.state]}
              initial={{ fillOpacity: 0 }}
              animate={{ fillOpacity: f.state === 'released' ? [0.45, 0.7, 0.45] : 0.35 }}
              transition={f.state === 'released' ? { duration: 2.4, repeat: Infinity, delay: i * 0.3 } : { duration: 0.6 }}
            />
            <rect x={rr} y={yr} width={10} height={h} rx={2} fill={tone[f.state]} />
            <text x={rr + 18} y={yr + 13} fill="#1c2321" style={{ font: '600 13px var(--font-sans)' }}>
              {f.label}
            </text>
            <text x={rr + 18} y={yr + 28} fill="#6b736f" style={{ font: '500 11px var(--font-mono)' }}>
              {f.sub} · {f.state}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
