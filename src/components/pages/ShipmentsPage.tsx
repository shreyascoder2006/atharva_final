import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, FileCheck2, Globe2, MessageSquare, PackagePlus, Plane, Plus, Search, Ship, TrainFront, Truck, X } from 'lucide-react';

import { useAutopilot } from '@/autopilot/store';
import { T } from '@/autopilot/targets';
import { ConsignmentModal } from '@/components/autopilot/ConsignmentModal';
import { TargetButton } from '@/components/autopilot/fields';
import { DashPage } from '@/components/dash/kit';
import { NewShipmentModal } from '@/components/dash/NewShipmentModal';
import { usePortfolio, type PortfolioRow } from '@/components/dash/usePortfolio';
import { LampDot, type LampState } from '@/components/panel/RoutePanel';
import { ROLES, type Mode } from '@/data/shipment';
import { formatDelta, formatDuration, formatKg, formatStamp, formatUsd, hourToDate } from '@/lib/format';
import { showUsdCompact } from '@/lib/money';
import { useShipment } from '@/store/shipment';

type Filter = 'all' | 'attention' | 'moving' | 'week' | 'delivered';

const ICON: Record<Mode, typeof Ship> = { road: Truck, rail: TrainFront, sea: Ship, air: Plane };
const MODE: Record<Mode, string> = { road: 'Road', rail: 'Rail', sea: 'Sea', air: 'Air' };

const needsYou = (r: PortfolioRow) => r.status.tone === 'crimson' || r.status.tone === 'amber';
const lampOf = (r: PortfolioRow): LampState => (r.status.tone === 'crimson' ? 'red' : r.status.tone === 'amber' ? 'amber' : r.status.label === 'Delivered' ? 'off' : 'green');

/** Bar colour for the part still to run: neutral unless something is wrong. */
const AHEAD: Record<LampState, string> = { red: '#e2968f', amber: '#e9c26b', green: '#b3bab3', off: '#b3bab3', white: '#b3bab3', lever: '#b3bab3' };
const LATE = '#8a5a00';

export default function ShipmentsPage() {
  const rows = usePortfolio();
  const nowH = useShipment((s) => s.nowH);
  const flagship = useShipment((s) => s.selected);
  const select = useShipment((s) => s.selectShipment);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [booking, setBooking] = useState(false);
  const [openId, setOpenId] = useState<string | null>(flagship);

  const tests: Record<Filter, (r: PortfolioRow) => boolean> = {
    all: () => true,
    attention: needsYou,
    moving: (r) => r.progress > 0 && r.progress < 1,
    week: (r) => r.etaH > nowH && r.etaH < nowH + 168,
    delivered: (r) => r.progress >= 1,
  };
  const filters: [Filter, string][] = [
    ['all', 'All'],
    ['attention', 'Needs attention'],
    ['moving', 'Moving'],
    ['week', 'Arriving in 7 days'],
    ['delivered', 'Delivered'],
  ];

  const q = query.trim().toLowerCase();
  const shown = rows
    .filter((r) => tests[filter](r) && (!q || [r.id, r.origin, r.destination, r.cargo, r.carrier, r.forwarder].some((x) => x.toLowerCase().includes(q))))
    .sort((a, b) => Number(needsYou(b)) - Number(needsYou(a)) || Number(a.progress >= 1) - Number(b.progress >= 1) || a.etaH - b.etaH);
  const open = rows.find((r) => r.id === openId) ?? null;

  return (
    <DashPage
      view="shipments"
      subtitle="Every shipment on one time board. Problems sort to the top."
      actions={
        <>
          <TargetButton target={T.shipments.newConsignment} onPress={() => useAutopilot.getState().setWs({ consignmentOpen: true })} className="key-btn !h-10">
            <PackagePlus size={15} /> New consignment
          </TargetButton>
          <button onClick={() => setBooking(true)} className="lever-btn !h-10">
            <Plus size={15} /> New shipment
          </button>
        </>
      }
    >
      <NewShipmentModal open={booking} onClose={() => setBooking(false)} />
      <ConsignmentModal />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none]" role="radiogroup" aria-label="Filter shipments">
          {filters.map(([id, label]) => {
            const n = rows.filter(tests[id]).length;
            const on = filter === id;
            return (
              <button key={id} role="radio" aria-checked={on} onClick={() => setFilter(id)} className={clsx('flex h-9 shrink-0 items-center gap-2 rounded-[6px] px-3 text-[13px] font-semibold whitespace-nowrap transition-colors', on ? 'bg-[var(--graphite)] text-white' : 'text-[var(--color-ink-2)] hover:bg-black/5')}>
                {label} <span className={clsx('num text-[12px] font-medium', on ? 'text-white/70' : id === 'attention' && n ? 'text-[var(--color-crimson)]' : 'text-subtle')}>{n}</span>
              </button>
            );
          })}
        </div>
        <label className="field flex !h-9 !w-[240px] items-center gap-2 max-sm:!w-full">
          <Search size={14} className="shrink-0 text-subtle" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ID, port, cargo, carrier" aria-label="Search shipments" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-subtle" />
          {query && (
            <button onClick={() => setQuery('')} aria-label="Clear search" className="text-subtle hover:text-ink">
              <X size={14} />
            </button>
          )}
        </label>
      </div>

      <div className={clsx('mt-4 grid items-start gap-5', open ? 'grid-cols-[minmax(0,1fr)_348px] max-xl:grid-cols-1' : 'grid-cols-1')}>
        <TimeBoard
          rows={shown}
          nowH={nowH}
          openId={openId}
          wide={!open}
          onOpen={(r) => {
            setOpenId(r.id === openId ? null : r.id);
            if (r.live) select(r.live);
          }}
          empty={
            <div className="px-6 py-14 text-center">
              <p className="text-[14px] font-semibold text-ink">{query ? `Nothing matches “${query}”` : 'Nothing here right now'}</p>
              <button
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
                className="key-btn mt-3"
              >
                Show all {rows.length}
              </button>
            </div>
          }
        />
        <AnimatePresence mode="wait">{open && <Detail key={open.id} r={open} nowH={nowH} onClose={() => setOpenId(null)} />}</AnimatePresence>
      </div>
      <p className="mt-3 text-[12px] text-subtle">
        <span className="num">{showUsdCompact(shown.reduce((a, r) => a + r.valueUsd, 0))}</span> of cargo and <span className="num">{formatKg(shown.reduce((a, r) => a + r.co2Kg, 0))}</span> CO₂e on this board. Three shipments carry the full four-party record; the rest come from carrier feeds.
      </p>
    </DashPage>
  );
}

/* --- Time board ------------------------------------------------------------------------------- */

const DAY = 24;
const LO = -12 * DAY;
const HI = 32 * DAY;
const pct = (h: number) => Math.max(0, Math.min(100, ((h - LO) / (HI - LO)) * 100));
const dateOf = (h: number) => hourToDate(h).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function TimeBoard({ rows, nowH, openId, onOpen, empty, wide }: { rows: PortfolioRow[]; nowH: number; openId: string | null; onOpen: (r: PortfolioRow) => void; empty: ReactNode; wide: boolean }) {
  const axis = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  // Monday midnights, so the gridlines mean something.
  const weeks = useMemo(() => {
    const out: number[] = [];
    const first = hourToDate(LO);
    for (let h = LO + ((8 - first.getDay()) % 7) * DAY - first.getHours(); h < HI; h += 7 * DAY) if (h > LO) out.push(h);
    return out;
  }, []);
  const move = (e: PointerEvent) => {
    const r = axis.current!.getBoundingClientRect();
    const t = (e.clientX - r.left) / r.width;
    setCursor(t < 0 || t > 1 ? null : LO + t * (HI - LO));
  };
  const cols = wide ? 'grid-cols-[218px_minmax(260px,1fr)_118px_108px_88px]' : 'grid-cols-[200px_minmax(220px,1fr)_112px_98px]';

  return (
    <section className="glass min-w-0 overflow-hidden rounded-[8px]" aria-label="Shipments on a time board">
      <div className="scroll-quiet overflow-x-auto" onPointerMove={move} onPointerLeave={() => setCursor(null)}>
        <div className={wide ? 'min-w-[840px]' : 'min-w-[690px]'}>
          <div className={clsx('grid items-end gap-4 border-b border-[var(--color-hairline)] px-4 pt-3 pb-2 text-[12px] text-muted', cols)}>
            <span>Lane</span>
            <div ref={axis} className="relative h-9">
              {weeks.map((w) => (
                <span key={w} className="num absolute bottom-0 -translate-x-1/2 text-[11px] whitespace-nowrap text-subtle transition-opacity" style={{ left: `${pct(w)}%`, opacity: cursor !== null && Math.abs(pct(w) - pct(cursor)) < 11 ? 0 : 1 }}>
                  {dateOf(w)}
                </span>
              ))}
              <span className="absolute top-0 -translate-x-1/2 rounded-[4px] bg-[var(--graphite)] px-1.5 py-px text-[10.5px] font-semibold text-white" style={{ left: `${pct(nowH)}%` }}>
                Today
              </span>
              {cursor !== null && (
                <span className="num absolute bottom-0 -translate-x-1/2 text-[11px] font-semibold whitespace-nowrap text-ink" style={{ left: `${pct(cursor)}%` }}>
                  {dateOf(cursor)}
                </span>
              )}
            </div>
            <span>Status</span>
            <span className="text-right">Arrives</span>
            {wide && <span className="text-right">Invoice</span>}
          </div>
          {rows.length === 0 && empty}
          <ol>
            <AnimatePresence initial={false}>
              {rows.map((r) => {
                const lamp = lampOf(r);
                const on = r.id === openId;
                const late = r.etaDeltaH > 1;
                const planned = r.etaH - r.etaDeltaH;
                return (
                  <motion.li key={r.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} className="border-b border-[var(--color-hairline)] last:border-0">
                    <button onClick={() => onOpen(r)} aria-expanded={on} className={clsx('grid w-full items-center gap-4 px-4 py-2.5 text-left transition-colors', cols, on ? 'bg-white' : 'hover:bg-white/60')}>
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-semibold text-ink">
                          {r.origin} to {r.destination}
                        </span>
                        <span className="num mt-0.5 block truncate text-[11.5px] text-subtle">
                          {r.id.replace('SHP-', '')} <span className="font-sans">{r.cargo}</span>
                        </span>
                      </span>
                      <span className="relative block h-9">
                        {weeks.map((w) => (
                          <span key={w} className="absolute inset-y-[-10px] w-px bg-[rgb(28_35_33/0.07)]" style={{ left: `${pct(w)}%` }} />
                        ))}
                        <span className="absolute inset-y-[-10px] w-px bg-[rgb(28_35_33/0.5)]" style={{ left: `${pct(nowH)}%` }} />
                        {cursor !== null && <span className="absolute inset-y-[-10px] w-px bg-[rgb(28_35_33/0.25)]" style={{ left: `${pct(cursor)}%` }} />}
                        {r.spans.map(([a, b], i) => {
                          const x0 = pct(a);
                          const w = pct(b) - x0;
                          if (pct(b) <= 0 || x0 >= 100) return null;
                          const Icon = ICON[r.legs[i].mode];
                          return (
                            <span
                              key={i}
                              className="absolute top-1/2 h-[14px] -translate-y-1/2 overflow-hidden rounded-[3px]"
                              style={{ left: `calc(${x0}% + 1px)`, width: `max(3px, calc(${w}% - 2px))`, background: r.progress >= 1 ? '#c6cbc4' : AHEAD[lamp] }}
                              title={`${MODE[r.legs[i].mode]}, ${Math.round(r.legs[i].km).toLocaleString('en-IN')} km`}
                            >
                              <span className="absolute inset-y-0 left-0 bg-[#3b4743]" style={{ width: `${r.legs[i].progress * 100}%`, opacity: r.progress >= 1 ? 0.55 : 1 }} />
                              {w > 6 && <Icon size={11} className="absolute top-1/2 left-1.5 -translate-y-1/2" style={{ color: r.legs[i].progress > 0.15 ? '#fff' : '#2c3431' }} />}
                            </span>
                          );
                        })}
                        {late && (
                          <span className="absolute top-1/2 h-[22px] -translate-y-1/2 border-x border-dashed" style={{ left: `${pct(planned)}%`, width: `${Math.max(0.4, pct(r.etaH) - pct(planned))}%`, borderColor: LATE }} title={`Planned ${formatStamp(planned, r.destTz)}`} />
                        )}
                      </span>
                      <span className="flex min-w-0 items-center gap-2 text-[12.5px] text-ink">
                        <LampDot state={lamp} blink={r.status.alert} />
                        <span className="truncate">{r.status.label}</span>
                      </span>
                      <span className="text-right leading-tight">
                        <span className="num block text-[12.5px] font-semibold whitespace-nowrap text-ink">{formatStamp(r.etaH, r.destTz).slice(4, 16)}</span>
                        <span className="num text-[11px]" style={{ color: late ? LATE : 'var(--color-subtle)' }}>
                          {r.progress >= 1 ? 'delivered' : Math.abs(r.etaDeltaH) < 0.25 ? 'on plan' : formatDelta(r.etaDeltaH)}
                        </span>
                      </span>
                      {wide && <span className="num text-right text-[12.5px] text-ink">{formatUsd(r.valueUsd)}</span>}
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ol>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-[var(--color-hairline)] px-4 py-2.5 text-[11.5px] text-muted">
        <Key c="#3b4743">Run</Key>
        <Key c={AHEAD.green}>To run</Key>
        <Key c={AHEAD.amber}>To run, at risk</Key>
        <Key c={AHEAD.red}>To run, held</Key>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3.5 border-x border-dashed" style={{ borderColor: LATE }} /> Planned arrival to forecast
        </span>
      </div>
    </section>
  );
}

function Key({ c, children }: { c: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-4 rounded-[2px]" style={{ background: c }} /> {children}
    </span>
  );
}

/* --- Detail ------------------------------------------------------------------------------------ */

function Detail({ r, nowH, onClose }: { r: PortfolioRow; nowH: number; onClose: () => void }) {
  const track = useShipment((s) => s.trackShipment);
  const goTo = useShipment((s) => s.setView);
  const [all, setAll] = useState(false);
  const lamp = lampOf(r);
  const role = ROLES[r.baton.role];
  const done = r.steps.filter((s) => s.status === 'done').length;
  const at = r.steps.findIndex((s) => s.status !== 'done');
  const from = Math.max(0, (at < 0 ? r.steps.length : at) - 1);
  const steps = all ? r.steps : r.steps.slice(from, from + 4);
  const cur = r.legs.findIndex((l) => l.progress < 1);
  return (
    <motion.aside initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }} aria-label={`${r.id} detail`} className="glass overflow-hidden rounded-[8px]">
      <header className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <h2 className="plate-title text-[24px] leading-[1.05] text-ink">
            {r.origin} to {r.destination}
          </h2>
          <p className="num mt-1.5 text-[12px] text-muted">{r.id}</p>
        </div>
        <button onClick={onClose} aria-label="Close detail" className="grid h-8 w-8 shrink-0 place-items-center rounded-[5px] text-muted hover:bg-black/5 hover:text-ink">
          <X size={16} />
        </button>
      </header>

      <div className="mx-5 mt-4 rounded-[6px] bg-[var(--graphite)] px-4 py-3.5 text-white">
        <div className="flex items-center gap-2 text-[13px] font-semibold">
          <LampDot state={lamp} blink={r.status.alert} /> {r.status.label}
        </div>
        <div className="mt-2 flex items-end justify-between">
          <span className="num text-[24px] leading-none font-semibold">{r.progress >= 1 ? 'Arrived' : formatDuration(Math.max(0, r.etaH - nowH))}</span>
          <span className="text-right text-[12px] text-white/70">
            {r.progress >= 1 ? '' : 'to delivery'}
            <span className="num block text-white">{formatStamp(r.etaH, r.destTz).slice(0, 16)}</span>
          </span>
        </div>
      </div>

      <ol className="px-5 pt-5" aria-label="Legs">
        {r.legs.map((l, i) => {
          const Icon = ICON[l.mode];
          const here = i === cur && l.progress > 0;
          return (
            <li key={i} className="relative grid grid-cols-[22px_1fr] gap-x-3 pb-4">
              <span className="relative flex justify-center">
                <span className={clsx('relative z-10 mt-[3px] h-[11px] w-[11px] rounded-full border-2', l.progress > 0 ? 'border-[var(--graphite)] bg-[var(--graphite)]' : 'border-[#9aa19a] bg-[var(--plate)]')} />
                <span className="absolute top-[14px] bottom-[-20px] w-[3px] rounded-full bg-[#cfd3cb]">
                  <span className="block w-full rounded-full bg-[var(--graphite)]" style={{ height: `${l.progress * 100}%` }} />
                </span>
                {here && (
                  <span className="absolute z-10 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-[5px] bg-[var(--lever)] text-white shadow-[0_3px_8px_-2px_rgb(39_71_184/0.7)]" style={{ top: `calc(26px + ${l.progress} * (100% - 28px))` }}>
                    <Icon size={13} />
                  </span>
                )}
              </span>
              <div className="pb-1">
                <div className="text-[13.5px] font-semibold text-ink">{r.nodes[i] ?? r.origin}</div>
                <div className="mt-2 flex items-center gap-2 text-[12.5px] text-muted">
                  <Icon size={14} /> {MODE[l.mode]}
                  <span className="num">{Math.round(l.km).toLocaleString('en-IN')} km</span>
                  <span className="num ml-auto">{formatKg(l.co2Kg)} CO₂e</span>
                </div>
              </div>
            </li>
          );
        })}
        <li className="grid grid-cols-[22px_1fr] gap-x-3">
          <span className="flex justify-center">
            <span className={clsx('relative z-10 mt-[3px] h-[11px] w-[11px] rounded-full border-2', r.progress >= 1 ? 'border-[var(--graphite)] bg-[var(--graphite)]' : 'border-[#9aa19a] bg-[var(--plate)]')} />
          </span>
          <div className="text-[13.5px] font-semibold text-ink">{r.nodes[r.legs.length] ?? r.destination}</div>
        </li>
      </ol>

      <div className="mt-5 border-t border-[var(--color-hairline)] px-5 py-4">
        <p className="text-[13px] font-semibold text-ink">{r.baton.task}</p>
        <p className="mt-0.5 text-[12.5px] text-muted">
          Next move, with {r.baton.person}, {role.label.toLowerCase()}
        </p>
        <button onClick={() => track(r.id)} className="lever-btn mt-3 w-full">
          <Globe2 size={15} /> Follow on the globe <ArrowRight size={15} />
        </button>
        {r.live && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button onClick={() => goTo('documents')} className="key-btn">
              <FileCheck2 size={14} /> Documents
            </button>
            <button onClick={() => goTo('comms')} className="key-btn">
              <MessageSquare size={14} /> Messages
            </button>
          </div>
        )}
      </div>

      <div className="border-t border-[var(--color-hairline)] px-5 py-4">
        <div className="flex items-baseline justify-between">
          <h3 className="text-[13.5px] font-semibold text-ink">
            Milestones{' '}
            <span className="num font-normal text-subtle">
              {done} of {r.steps.length}
            </span>
          </h3>
          <button onClick={() => setAll((v) => !v)} className="text-[12px] font-semibold text-[var(--lever)] hover:underline">
            {all ? 'Show fewer' : 'Show all'}
          </button>
        </div>
        <ul className="mt-2">
          {steps.map((s) => (
            <li key={s.label} className="flex items-center gap-2.5 py-1.5 text-[12.5px]">
              <LampDot state={s.status === 'done' ? 'green' : s.status === 'blocked' ? 'red' : s.status === 'risk' ? 'amber' : s.status === 'active' ? 'white' : 'off'} blink={s.status === 'active'} />
              <span className={clsx('min-w-0 flex-1 truncate', s.status === 'done' ? 'text-muted' : 'text-ink')}>{s.label}</span>
              <span className="num text-[11.5px] text-subtle">{formatStamp(s.atH).slice(4, 16)}</span>
            </li>
          ))}
        </ul>
      </div>

      <dl className="grid grid-cols-2 gap-x-5 gap-y-3 border-t border-[var(--color-hairline)] px-5 py-4 text-[12.5px]">
        {[
          ['Cargo', r.cargo],
          ['Carrier', r.carrier],
          ['Invoice', formatUsd(r.valueUsd)],
          ['Gross weight', `${r.grossKg.toLocaleString('en-IN')} kg`],
          ['HS code', r.hsCode],
          ['Forwarder', r.forwarder],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-subtle">{k}</dt>
            <dd className="mt-0.5 leading-snug text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </motion.aside>
  );
}
