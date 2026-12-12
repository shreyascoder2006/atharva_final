import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react';
import { Crosshair, X } from 'lucide-react';

import { DashPage } from '@/components/dash/kit';
import { Plate } from '@/components/panel/kit';
import { LampDot } from '@/components/panel/RoutePanel';
import { Feed } from '@/components/hud/WorkspacePanel';
import { MoneySankey, ParallelCoords, passes, Radar, type Brushes, type Flow } from '@/components/command/Charts';
import { moneyToUsd } from '@/data/finance';
import { PROVIDERS } from '@/data/providers';
import { ESCROW, SHIPMENT } from '@/data/shipment';
import { BOARD, DIMENSIONS, riskHex } from '@/lib/command';
import { escrowStatus, milestoneStatuses } from '@/lib/schedule';
import { useSchedule, useShipment } from '@/store/shipment';

const LaneTerrain = lazy(() => import('@/components/command/LaneTerrain').then((m) => ({ default: m.LaneTerrain })));

function Count({ value, fmt }: { value: number; fmt: (v: number) => string }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, fmt);
  useEffect(() => {
    const c = animate(mv, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [mv, value]);
  return <motion.span className="num">{text}</motion.span>;
}

export default function CommandPage() {
  const [selected, setSelected] = useState<string | null>(null);
  const [brushes, setBrushes] = useState<Brushes>({});
  const visible = useMemo(() => new Set(BOARD.filter((r) => passes(r, brushes)).map((r) => r.id)), [brushes]);
  const rows = BOARD.filter((r) => visible.has(r.id));
  const sel = BOARD.find((r) => r.id === selected) ?? null;
  const nowH = useShipment((s) => s.nowH);
  const schedule = useSchedule();
  const st = milestoneStatuses(schedule, nowH, nowH);
  const brushed = Object.values(brushes).filter(Boolean).length;

  const kpis = [
    { label: 'Cargo value in view', value: rows.reduce((a, r) => a + r.valueUsd, 0), fmt: (v: number) => `$${(v / 1e6).toFixed(2)}M` },
    { label: 'Shipments at high risk', value: rows.filter((r) => r.risk >= 66).length, fmt: (v: number) => `${Math.round(v)} of ${rows.length}` },
    { label: 'Demurrage exposure', value: rows.reduce((a, r) => a + r.exposureUsd, 0), fmt: (v: number) => `$${Math.round(v).toLocaleString('en-US')}/day` },
    { label: 'CO2e in transit', value: rows.reduce((a, r) => a + r.co2T, 0), fmt: (v: number) => `${v.toFixed(1)} t` },
  ];

  const flows: Flow[] = ESCROW.map((e) => ({
    label: e.party,
    sub: `${e.amount} ${e.triggerLabel}`,
    usd: moneyToUsd(e.amount),
    state: (() => {
      const s = escrowStatus(st[e.trigger]);
      return s === 'released' ? 'released' : s === 'blocked' ? 'blocked' : 'locked';
    })(),
  }));

  const forwarders = PROVIDERS.filter((p) => p.category === 'forwarder').slice(0, 3);
  const maxResp = Math.max(...forwarders.map((p) => p.responseHrs));
  const series = forwarders.map((p, i) => ({
    name: p.name,
    color: ['#2747B8', '#1F7A47', '#9A6206'][i],
    values: [p.onTimePct / 100, p.rating / 5, 1 - p.responseHrs / (maxResp * 1.3), Math.min(1, p.serves.length / 8), 1 - (p.price.low - 1500) / 3000, p.badges.length / 3].map((v) => Math.max(0.12, Math.min(1, v))),
  }));

  return (
    <DashPage view="command" subtitle="Every shipment on one board. Orbit the 14-day risk terrain, brush the six dimensions to find the ones that need you, and follow the money as proofs release it.">
      <div className="grid grid-cols-4 gap-px overflow-hidden rounded-[8px] bg-[var(--color-hairline)] shadow-[0_0_0_1px_var(--color-hairline)] max-lg:grid-cols-2">
        {kpis.map((k) => (
          <div key={k.label} className="bg-[var(--plate)] px-5 py-4">
            <div className="engraved !text-[10px]">{k.label}</div>
            <div className="plate-title mt-1.5 text-[28px] text-ink max-md:text-[22px]">
              <Count value={k.value} fmt={k.fmt} />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-5 max-xl:grid-cols-1">
        <Plate title="Risk terrain · next 14 days" meta={`${BOARD.length} shipments × 14 days. Height and colour are the chance of missing the promised date.`} pad={false}>
          <div className="p-3">
            <Suspense fallback={<div className="grid h-[440px] place-items-center rounded-[6px] bg-[#161c1a] text-[12px] text-white/50">Loading the terrain…</div>}>
              <LaneTerrain selected={selected} onSelect={setSelected} visible={visible} />
            </Suspense>
          </div>
        </Plate>

        <Plate title={sel ? 'Selected shipment' : 'Board'} meta={sel ? sel.lane : 'Sorted by today’s risk. Click a row, a bar or a line.'} action={sel && <button onClick={() => setSelected(null)} aria-label="Clear selection" className="text-muted hover:text-ink"><X size={16} /></button>} pad={false}>
          <AnimatePresence mode="wait" initial={false}>
            {sel ? (
              <motion.div key={sel.id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} className="p-5">
                <div className="flex items-center justify-between">
                  <span className="num text-[15px] font-semibold text-ink">{sel.id}</span>
                  <span className="stamp" data-tone={sel.risk >= 66 ? 'red' : sel.risk >= 40 ? 'amber' : 'green'}>{sel.risk >= 66 ? 'At risk' : sel.risk >= 40 ? 'Watch' : 'On plan'}</span>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-[6px] bg-[var(--color-hairline)]">
                  {DIMENSIONS.map((d) => (
                    <div key={d.key} className="bg-[var(--hud-raised)] px-3 py-2.5">
                      <dt className="engraved !text-[9.5px]">{d.label}</dt>
                      <dd className="num mt-0.5 text-[14px] font-semibold text-ink">{d.fmt(sel[d.key])}</dd>
                    </div>
                  ))}
                </dl>
                <div className="engraved mt-5 mb-2 !text-[10px]">Risk outlook</div>
                <div className="flex h-[70px] items-end gap-1">
                  {sel.outlook.map((v, i) => (
                    <motion.div key={i} className="flex-1 rounded-t-[2px]" style={{ background: riskHex(v) }} initial={{ height: 0 }} animate={{ height: `${v}%` }} transition={{ delay: i * 0.03, duration: 0.5 }} title={`Day +${i}: ${v}%`} />
                  ))}
                </div>
                <div className="num mt-1 flex justify-between text-[10.5px] text-subtle"><span>today</span><span>+13 d</span></div>
                {sel.flagship && <p className="mt-4 text-[12.5px] text-muted">The flagship: {SHIPMENT.cargo.toLowerCase()}, {SHIPMENT.vessel}.</p>}
              </motion.div>
            ) : (
              <motion.ol key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="scroll-quiet max-h-[470px] divide-y divide-[var(--color-hairline)] overflow-y-auto">
                {[...rows].sort((a, b) => b.risk - a.risk).map((r) => (
                  <li key={r.id}>
                    <button onClick={() => setSelected(r.id)} className="flex w-full items-center gap-3 px-5 py-2.5 text-left hover:bg-white/50">
                      <LampDot state={r.risk >= 66 ? 'red' : r.risk >= 40 ? 'amber' : 'green'} blink={r.risk >= 66} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold text-ink">{r.lane}</span>
                        <span className="num block text-[11px] text-subtle">{r.id} · {r.mode}</span>
                      </span>
                      <span className="num w-10 text-right text-[13px] font-semibold" style={{ color: riskHex(r.risk) === '#2FA866' ? 'var(--color-emerald)' : riskHex(r.risk) === '#E7A51C' ? 'var(--color-amber)' : 'var(--color-crimson)' }}>{r.risk}%</span>
                    </button>
                  </li>
                ))}
                {rows.length === 0 && <li className="px-5 py-8 text-center text-[13px] text-muted">No shipment matches the brushes.</li>}
              </motion.ol>
            )}
          </AnimatePresence>
        </Plate>
      </div>

      <Plate
        className="mt-5"
        title="Six dimensions, every shipment"
        meta="Drag along an axis to keep a range; combine brushes across axes. Click an axis without dragging to clear it."
        action={
          brushed > 0 && (
            <button onClick={() => setBrushes({})} className="key-btn !h-8 !text-[12px]">
              <Crosshair size={13} /> Clear {brushed} brush{brushed === 1 ? '' : 'es'} · {rows.length} shown
            </button>
          )
        }
      >
        <div className="overflow-x-auto">
          <div className="min-w-[720px]">
            <ParallelCoords brushes={brushes} onBrush={setBrushes} selected={selected} onSelect={setSelected} />
          </div>
        </div>
      </Plate>

      <div className="mt-5 grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-5 max-lg:grid-cols-1">
        <Plate title="Where the money waits" meta="Buyer’s LC through escrow to each party. Proof releases each band.">
          <MoneySankey total={SHIPMENT.invoiceValueUsd} flows={flows} />
        </Plate>
        <Plate title="Forwarder scorecard" meta="Hover a name to isolate it. Demo network figures.">
          <Radar axes={['On time', 'Rating', 'Reply speed', 'Coverage', 'Price', 'Credentials']} series={series} />
        </Plate>
        <Plate title="Live log" meta="Every connector and party, newest first." className={clsx('col-span-2 max-lg:col-span-1')}>
          <div className="[&_h3]:hidden [&_ol]:!rounded-[6px] [&_ol]:!bg-[var(--hud-raised)]">
            <Feed />
          </div>
        </Plate>
      </div>
    </DashPage>
  );
}
