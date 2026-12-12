import { useState } from 'react';
import clsx from 'clsx';
import { motion } from 'motion/react';

import type { PortfolioRow } from '@/components/dash/usePortfolio';
import type { CostCategory } from '@/data/finance';
import { showUsd, showUsdCompact } from '@/lib/money';

const PARTS: { key: string; label: string; hex: string; of: (c: Record<CostCategory, number>) => number }[] = [
  { key: 'freight', label: 'Freight and insurance', hex: '#2747B8', of: (c) => c.freight + c.insurance },
  { key: 'customs', label: 'Customs', hex: '#B8690B', of: (c) => c.customs },
  { key: 'inland', label: 'Inland and port', hex: '#1E8A63', of: (c) => c.inland + c.port },
];
const sum = (c: Record<CostCategory, number>) => PARTS.reduce((a, p) => a + p.of(c), 0);

type By = 'total' | 'kg' | 'share';

/** What each shipment costs to move, split by what was bought. One scale per reading. */
export function CostBars({ items }: { items: { row: PortfolioRow; c: Record<CostCategory, number> }[] }) {
  const [by, setBy] = useState<By>('total');
  const [part, setPart] = useState<string | null>(null);
  const total = items.reduce((a, x) => a + sum(x.c), 0);
  const kg = items.reduce((a, x) => a + x.row.grossKg, 0);
  const measure = (x: (typeof items)[number]) => {
    const p = PARTS.find((q) => q.key === part);
    const v = p ? p.of(x.c) : sum(x.c);
    return by === 'kg' ? v / x.row.grossKg : by === 'share' ? v / x.row.valueUsd : v;
  };
  const sorted = [...items].sort((a, b) => measure(b) - measure(a));
  const max = Math.max(...items.map(measure));
  const show = (v: number) => (by === 'kg' ? showUsd(v, 'INR', v < 1 ? 1 : 0) : by === 'share' ? `${(v * 100).toFixed(1)}%` : showUsdCompact(v));
  return (
    <section className="glass min-w-0 rounded-[8px] px-6 pt-5 pb-5" aria-label="Cost by shipment">
      <h2 className="text-[17px] font-semibold text-ink">What it costs to move</h2>
      <p className="mt-1 text-[13px] text-muted">
        <span className="num text-ink">{showUsdCompact(total)}</span> across {items.length} shipments, <span className="num text-ink">{showUsd(total / kg, 'INR', 1)}</span> a kilo
      </p>
      <div className="well mt-4 flex w-fit gap-0.5 p-0.5" role="radiogroup" aria-label="Measure">
        {(
          [
            ['total', 'Total'],
            ['kg', 'Per kilo'],
            ['share', 'Share of value'],
          ] as [By, string][]
        ).map(([id, l]) => (
          <button key={id} role="radio" aria-checked={by === id} onClick={() => setBy(id)} className={clsx('h-8 rounded-[5px] px-3 text-[12.5px] font-semibold transition-colors', by === id ? 'bg-white text-ink shadow-[0_1px_2px_rgb(28_35_33/0.22)]' : 'text-muted hover:text-ink')}>
            {l}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-1 gap-y-1">
        {PARTS.map((p) => (
          <button key={p.key} aria-pressed={part === p.key} onClick={() => setPart(part === p.key ? null : p.key)} className={clsx('flex h-7 items-center gap-1.5 rounded-[4px] px-2 text-[12px] text-ink transition-colors', part === p.key ? 'bg-white shadow-[inset_0_0_0_1.5px_var(--graphite)]' : 'hover:bg-black/5')}>
            <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: p.hex }} /> {p.label}
          </button>
        ))}
      </div>
      <ol className="mt-3">
        {sorted.map((x) => (
          <motion.li key={x.row.id} layout="position" transition={{ type: 'spring', stiffness: 400, damping: 38 }} className="group grid grid-cols-[150px_1fr_62px] items-center gap-3 py-[5px]" title={PARTS.map((p) => `${p.label}: ${showUsd(p.of(x.c))}`).join('\n')}>
            <span className="truncate text-[12.5px] text-ink">
              {x.row.origin} to {x.row.destination}
            </span>
            <span className="flex h-[14px] gap-[2px]">
              {PARTS.filter((p) => !part || p.key === part).map((p) => {
                const v = by === 'kg' ? p.of(x.c) / x.row.grossKg : by === 'share' ? p.of(x.c) / x.row.valueUsd : p.of(x.c);
                return <motion.span key={p.key} className="h-full last:rounded-r-[4px]" style={{ background: p.hex }} initial={{ width: 0 }} animate={{ width: `${(v / max) * 100}%` }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }} />;
              })}
            </span>
            <span className="num text-right text-[12.5px] text-ink">{show(measure(x))}</span>
          </motion.li>
        ))}
      </ol>
    </section>
  );
}
