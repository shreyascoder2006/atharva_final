import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { Vector3 } from 'three';
import { Crosshair, FileCheck2, Minus, Pause, Play, Plus, Radio, Route, X } from 'lucide-react';

import { boxPosition, COLUMNS, runStateAt, STATION_BY_ID, STATIONS, type RunState, type StationId } from '@/components/stage/layout';
import type { StageView, Tag } from '@/components/stage/RouteStage';
import type { WorldLamp } from '@/components/stage/RouteWorld';
import { MODE_LABEL } from '@/data/fleet';
import { CONTAINER, ESCROW, PLACES, ROLES, SHIPMENT, type MilestoneId, type Role } from '@/data/shipment';
import { formatDuration, formatKg, formatLatLonShort, formatOffset, formatStamp } from '@/lib/format';
import { formatMoney, parseMoney, type Currency } from '@/lib/money';
import { batonAt, cargoAt, escrowStatus, milestoneStatuses, type MilestoneStatus } from '@/lib/schedule';
import { timeAxis } from '@/lib/timeAxis';
import { useSchedule, useShipment } from '@/store/shipment';
import { RouteStrip } from './RouteStrip';

/**
 * The route panel: the flagship shipment on a scale model of its own route.
 *
 * The truck, the ship and the train stand where the schedule puts the box, and a lamp on
 * the console burns for every milestone: green done, amber at risk, red blocked, white
 * next, and a blinking blue one on the step this seat must move. The scrubber below moves
 * the whole model through the journey. Everything reads the same `Schedule` as the globe,
 * so the panel and the outside view cannot disagree.
 */

const RouteStage = lazy(() => import('@/components/stage/RouteStage'));

export type LampState = 'green' | 'amber' | 'red' | 'white' | 'off' | 'lever';

// eslint-disable-next-line react-refresh/only-export-components
export function lampFor(st: MilestoneStatus, mine: boolean): { lamp: LampState; blink: boolean } {
  if (st === 'done') return { lamp: 'green', blink: false };
  if (st === 'blocked') return { lamp: 'red', blink: true };
  if (st === 'risk') return { lamp: 'amber', blink: false };
  if (st === 'active') return mine ? { lamp: 'lever', blink: true } : { lamp: 'white', blink: true };
  if (st === 'forecast') return { lamp: 'green', blink: false };
  return { lamp: 'off', blink: false };
}

const LAMP_HEX: Record<LampState, string> = { green: '#2fd07c', amber: '#ffb31f', red: '#ff3d2c', white: '#fff6df', off: '#59625e', lever: '#5f86ff' };

const STATUS_WORD: Record<MilestoneStatus, string> = { done: 'Done', forecast: 'Forecast', active: 'Next', blocked: 'Blocked', risk: 'At risk', pending: 'Not yet' };

/** What proves each milestone on the record. */
const PROOF: Partial<Record<MilestoneId, string>> = {
  invoice: 'Commercial invoice, hashed on the record',
  booking: 'Carrier booking note',
  stuffing: 'e-Seal number and stuffing photo',
  ewaybill: 'e-Way Bill, NIC portal',
  shippingBill: 'Shipping bill number, ICEGATE',
  departFactory: 'FASTag read, Talegaon plaza',
  gateIn: 'Geo-tagged gate photo',
  leo: 'Let Export Order, ICEGATE',
  vgm: 'VGM certificate, weighbridge WB-03',
  loaded: 'Terminal load list',
  atd: 'AIS position and port log',
  ebl: 'Electronic bill of lading',
  lc: 'Bank presentation receipt',
  transit: 'Canal convoy report, AIS',
  ata: 'AIS position and terminal discharge list',
  delivered: 'Signed delivery note',
};

export function RoutePanel({ role, compact = false }: { role: Role; compact?: boolean }) {
  if (compact) return <RouteStrip />;
  return <FullPanel role={role} />;
}

class StageBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function FullPanel({ role }: { role: Role }) {
  const schedule = useSchedule();
  const nowH = useShipment((s) => s.nowH);
  const viewH = useShipment((s) => s.viewH);
  const scrub = useShipment((s) => s.scrub);
  const disruption = useShipment((s) => s.disruption);
  const h = viewH ?? nowH;
  const statuses = useMemo(() => milestoneStatuses(schedule, h, nowH), [schedule, h, nowH]);
  const axis = useMemo(() => timeAxis(schedule), [schedule]);
  const state = useMemo(() => runStateAt(schedule, h), [schedule, h]);

  const run = useRef<RunState>(state);
  useEffect(() => {
    run.current = state;
  }, [state]);

  const [view, setView] = useState<StageView>('route');
  const [nudge, setNudge] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const still = useMemo(() => reduced(), []);
  const narrow = typeof window !== 'undefined' && window.innerWidth < 768;
  const [touched, setTouched] = useState(false);
  const shown: StageView = narrow && !touched ? 'box' : view;
  const go = useCallback((v: StageView) => {
    setTouched(true);
    setView(v);
  }, []);

  // Leaving the desk for another page puts the panel back on the live hour; the globe keeps it.
  useEffect(
    () => () => {
      const s = useShipment.getState();
      if (s.view !== 'tower' && s.viewH !== null) s.scrub(null);
    },
    [],
  );

  // Run the shipment: walk the axis, not the clock, so the sea leg does not take all day.
  const pos = useRef(0);
  useEffect(() => {
    if (!playing) return;
    pos.current = axis.toX(useShipment.getState().viewH ?? useShipment.getState().nowH);
    if (pos.current > axis.station.duisburg - 0.01) pos.current = axis.station.chakan;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      acc += dt;
      pos.current += dt * 0.034;
      if (acc > 0.045) {
        acc = 0;
        scrub(axis.toH(pos.current));
      }
      if (pos.current >= axis.station.duisburg) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, axis, scrub]);

  const lamps = useMemo<WorldLamp[]>(
    () =>
      STATIONS.flatMap((s) =>
        COLUMNS[s.id].map((id) => {
          const { lamp, blink } = lampFor(statuses[id], schedule.byId[id].meta.owner === role);
          return { station: s.id, color: LAMP_HEX[lamp], on: lamp !== 'off', blink: blink && !still };
        }),
      ),
    [statuses, schedule, role, still],
  );

  const tags = useRef<Record<string, Tag>>({});
  const tagRef = useCallback(
    (key: string, at: () => Vector3) => (el: HTMLElement | null) => {
      tags.current[key] = { el, at };
    },
    [],
  );

  const alert = disruption ? ({ highway_delay: 'road', customs_hold: 'port', red_sea: 'sea' } as const)[disruption.kind] : null;
  const baton = batonAt(schedule, h, nowH);
  const station = shown !== 'route' && shown !== 'box' ? shown : null;
  const c = cargoAt(schedule, h);

  return (
    <section aria-label={`Route of ${SHIPMENT.id}`} className="overflow-hidden rounded-[inherit]">
      <div className="relative h-[clamp(300px,25vw,430px)] bg-[#cfd3cb] max-md:h-[340px]">
        <StageBoundary
          fallback={
            <div className="grid h-full place-items-center bg-[var(--plate)] px-6">
              <div className="w-full">
                <RouteStrip />
                <p className="mt-4 text-center text-[12.5px] text-muted">This device cannot draw the 3D model. The schedule and the scrubber below work as usual.</p>
              </div>
            </div>
          }
        >
          <Suspense fallback={null}>
            <RouteStage run={run} signal={state.origin + state.main * 2 + state.dest * 4} view={shown} nudge={nudge} lamps={lamps} alert={alert} tags={tags} still={still} live={playing} onPick={go} onReady={() => setReady(true)} />
          </Suspense>
        </StageBoundary>
        <AnimatePresence>
          {!ready && (
            <motion.div exit={{ opacity: 0 }} transition={{ duration: 0.5 }} className="pointer-events-none absolute inset-0 grid place-items-center bg-[#cfd3cb] text-[13px] text-[#3b4440]">
              Setting up the route model…
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tags pinned to the model. */}
        <div className={clsx('pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500', ready ? 'opacity-100' : 'opacity-0')}>
          {STATIONS.map((s) => {
            const ids = COLUMNS[s.id];
            const done = ids.filter((i) => statuses[i] === 'done' || statuses[i] === 'forecast').length;
            const worst = ids.some((i) => statuses[i] === 'blocked') ? 'red' : ids.some((i) => statuses[i] === 'risk') ? 'amber' : done === ids.length ? 'green' : ids.some((i) => statuses[i] === 'active') ? (schedule.byId[ids.find((i) => statuses[i] === 'active')!].meta.owner === role ? 'lever' : 'white') : 'off';
            return (
              <button
                key={s.id}
                ref={tagRef(s.id, () => TAG_AT[s.id])}
                onClick={() => go(station === s.id ? 'route' : s.id)}
                aria-pressed={station === s.id}
                className={clsx(
                  'pointer-events-auto absolute top-0 left-0 flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-[12px] whitespace-nowrap shadow-[0_6px_16px_-6px_rgb(28_35_33/0.55)] transition-colors',
                  station === s.id ? 'bg-[#1c2321] text-white' : 'bg-white/92 text-ink hover:bg-white',
                )}
              >
                <LampDot state={worst as LampState} blink={worst === 'lever' || worst === 'red'} />
                <span className="font-semibold">{s.name}</span>
                <span className={clsx('num text-[11px]', station === s.id ? 'text-white/65' : 'text-muted')}>
                  {done}/{ids.length}
                </span>
              </button>
            );
          })}
          <div ref={(el) => void (tags.current.box = { el, at: () => boxPosition(run.current, BOX_AT).add(LIFT[run.current.on]) })} className="absolute top-0 left-0">
            <div className="rounded-[5px] bg-[var(--lever)] px-2.5 py-1 text-[11.5px] font-semibold whitespace-nowrap text-white shadow-[0_8px_18px_-6px_rgb(39_71_184/0.8)]">
              <span className="num">{CONTAINER}</span>
              <span className="font-normal text-white/80"> · {c.phase === 'delivered' ? 'delivered' : c.moving ? MOVING[c.leg.mode] : 'standing'}</span>
            </div>
            <div className="mx-auto h-2.5 w-px bg-[var(--lever)]" />
          </div>
        </div>

        {/* Camera controls. */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <div className="flex overflow-hidden rounded-[6px] bg-white/92 shadow-[0_4px_14px_-6px_rgb(28_35_33/0.5)]" role="group" aria-label="Camera">
            <StageButton active={shown === 'route'} onClick={() => go('route')} icon={<Route size={14} />} label="Whole route" />
            <StageButton active={shown === 'box'} onClick={() => go('box')} icon={<Crosshair size={14} />} label="Follow the box" />
          </div>
          <div className="flex overflow-hidden rounded-[6px] bg-white/92 shadow-[0_4px_14px_-6px_rgb(28_35_33/0.5)] max-sm:hidden">
            <button onClick={() => setNudge((n) => (n <= 0 ? n - 1 : -1))} className="grid h-9 w-9 place-items-center text-ink hover:bg-black/5" aria-label="Zoom out">
              <Minus size={14} />
            </button>
            <button onClick={() => setNudge((n) => (n >= 0 ? n + 1 : 1))} className="grid h-9 w-9 place-items-center text-ink hover:bg-black/5" aria-label="Zoom in">
              <Plus size={14} />
            </button>
          </div>
        </div>
        {disruption && (
          <div className="absolute top-3 right-3 flex items-center gap-2 rounded-[6px] bg-[var(--color-crimson)] px-3 py-2 text-[12.5px] font-semibold text-white shadow-lg">
            <Radio size={14} /> Disruption on this route
          </div>
        )}
        <AnimatePresence>{station && <StationSheet key={station} id={station} role={role} onClose={() => go('route')} onJump={(x) => (setPlaying(false), scrub(x))} h={h} />}</AnimatePresence>
      </div>

      <Scrubber axis={axis} h={h} live={viewH === null} statuses={statuses} role={role} playing={playing} onPlay={() => setPlaying((p) => !p)} onScrub={(x) => (setPlaying(false), scrub(x))} />
      <Readouts h={h} holder={`${ROLES[baton.role].label}`} projected={baton.projected} />
    </section>
  );
}

const BOX_AT = new Vector3();
const LIFT: Record<RunState['on'], Vector3> = { truck: new Vector3(0, 0.45, 0), ship: new Vector3(0, 0.6, 0), train: new Vector3(0, 0.45, 0) };
const TAG_AT: Record<StationId, Vector3> = {
  chakan: new Vector3(-13.9, 1.35, -1.2),
  jnpt: new Vector3(-6.1, 2.75, -0.2),
  suez: new Vector3(0.8, 0.95, -1.6),
  rotterdam: new Vector3(7.6, 2.75, -0.2),
  duisburg: new Vector3(14.3, 1.35, -1),
};
const MOVING = { road: 'on the road', rail: 'on the train', sea: 'at sea', air: 'in the air' } as const;

function StageButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={clsx('flex h-9 items-center gap-1.5 px-3 text-[12px] font-semibold', active ? 'bg-[#1c2321] text-white' : 'text-ink hover:bg-black/5')}>
      {icon}
      <span className="max-sm:hidden">{label}</span>
    </button>
  );
}

/* --- Station sheet ------------------------------------------------------------------------------ */

function StationSheet({ id, role, h, onClose, onJump }: { id: StationId; role: Role; h: number; onClose: () => void; onJump: (h: number) => void }) {
  const schedule = useSchedule();
  const nowH = useShipment((s) => s.nowH);
  const statuses = milestoneStatuses(schedule, h, nowH);
  const s = STATION_BY_ID[id];
  const ids = COLUMNS[id];
  const [open, setOpen] = useState<string>(() => ids.find((i) => statuses[i] !== 'done') ?? ids[ids.length - 1]);
  const tz = id === 'rotterdam' || id === 'duisburg' ? 'Europe/Berlin' : 'Asia/Kolkata';
  return (
    <motion.aside
      initial={{ x: 24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 16, opacity: 0 }}
      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
      aria-label={`${s.name} milestones`}
      className="scroll-quiet absolute top-3 right-3 bottom-3 w-[330px] overflow-y-auto rounded-[8px] bg-[var(--plate-hi)] shadow-[0_24px_60px_-20px_rgb(28_35_33/0.6)] max-md:top-auto max-md:left-3 max-md:max-h-[62%] max-md:w-auto"
    >
      <header className="sticky top-0 z-10 flex items-start justify-between gap-3 bg-[var(--plate-hi)] px-4 pt-3.5 pb-3">
        <div>
          <h3 className="plate-title text-[20px] leading-none text-ink">{s.name}</h3>
          <p className="mt-1 text-[12px] text-muted">
            {s.role} · <span className="num">{s.code}</span>
          </p>
        </div>
        <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-[5px] text-muted hover:bg-black/5 hover:text-ink" aria-label="Close station">
          <X size={15} />
        </button>
      </header>
      <ol className="border-t border-[var(--color-hairline)]">
        {ids.map((mid) => {
          const m = schedule.byId[mid];
          const mine = m.meta.owner === role;
          const { lamp, blink } = lampFor(statuses[mid], mine);
          const at = m.actualH ?? m.plannedH;
          const on = open === mid;
          return (
            <li key={mid} className="border-b border-[var(--color-hairline)] last:border-0">
              <button onClick={() => setOpen(on ? '' : mid)} aria-expanded={on} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-black/[0.03]">
                <LampDot state={lamp} blink={blink} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{m.label.replace(' · 047W', '')}</span>
                <span className="num shrink-0 text-[11.5px] text-muted">{formatStamp(at, tz).slice(4, 16)}</span>
              </button>
              <AnimatePresence initial={false}>
                {on && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                    <dl className="grid grid-cols-[84px_1fr] gap-x-3 gap-y-1.5 px-4 pt-0.5 pb-3 pl-[42px] text-[12.5px]">
                      <dt className="text-subtle">Status</dt>
                      <dd className="text-ink">{STATUS_WORD[statuses[mid]]}{m.blocked ? `: ${m.blocked}` : m.atRisk ? `: ${m.atRisk}` : ''}</dd>
                      <dt className="text-subtle">Moved by</dt>
                      <dd className="text-ink">{mine ? 'You' : ROLES[m.meta.owner].label}</dd>
                      <dt className="text-subtle">{m.actualH !== undefined ? 'Done' : 'Planned'}</dt>
                      <dd className="num text-ink">{formatStamp(at, tz)}</dd>
                      <dt className="text-subtle">Proof</dt>
                      <dd className="flex gap-1.5 text-ink">
                        {m.actualH !== undefined && <FileCheck2 size={14} className="mt-px shrink-0 text-[var(--color-emerald)]" />}
                        {PROOF[mid as MilestoneId]}
                      </dd>
                      <dd className="col-span-2 pt-1.5">
                        <button onClick={() => onJump(at)} className="key-btn !h-8 !text-[12px]">
                          See the route at this moment
                        </button>
                      </dd>
                    </dl>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ol>
    </motion.aside>
  );
}

/* --- Scrubber ------------------------------------------------------------------------------------- */

function Scrubber({
  axis,
  h,
  live,
  statuses,
  role,
  playing,
  onPlay,
  onScrub,
}: {
  axis: ReturnType<typeof timeAxis>;
  h: number;
  live: boolean;
  statuses: Record<string, MilestoneStatus>;
  role: Role;
  playing: boolean;
  onPlay: () => void;
  onScrub: (h: number | null) => void;
}) {
  const schedule = useSchedule();
  const nowH = useShipment((s) => s.nowH);
  const rail = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const x = axis.toX(h);
  const at = (clientX: number) => {
    const r = rail.current!.getBoundingClientRect();
    return Math.max(axis.startH, Math.min(axis.endH, axis.toH((clientX - r.left) / r.width)));
  };
  const marks = schedule.milestones.map((m) => ({ m, x: axis.toX(m.actualH ?? m.plannedH), ...lampFor(statuses[m.id], m.meta.owner === role) }));
  const hm = hover ? marks.find((k) => k.m.id === hover) : null;
  const step = (d: number) => onScrub(Math.max(axis.startH, Math.min(axis.endH, axis.toH(Math.max(0.015, Math.min(axis.station.duisburg, x + d))))));
  return (
    <div className="bg-[#1c2321] text-white">
      <div className="relative mx-0 h-[58px]">
        <div
          ref={rail}
          role="slider"
          tabIndex={0}
          aria-label="Journey time"
          aria-valuemin={Math.round(axis.startH)}
          aria-valuemax={Math.round(axis.endH)}
          aria-valuenow={Math.round(h)}
          aria-valuetext={live ? `Live, ${formatStamp(h)}` : `${formatStamp(h)}, ${formatOffset(h - nowH)}`}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') step(0.01);
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') step(-0.01);
            else if (e.key === 'Home') onScrub(axis.startH);
            else if (e.key === 'End') onScrub(axis.endH);
            else if (e.key === 'Escape') onScrub(null);
            else return;
            e.preventDefault();
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            onScrub(at(e.clientX));
          }}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && onScrub(at(e.clientX))}
          className="absolute inset-x-0 top-0 h-full cursor-ew-resize touch-none outline-none focus-visible:shadow-[inset_0_0_0_2px_#7f9bff]"
        >
          <div className="absolute top-[34px] h-[3px] rounded-full bg-white/16" style={{ left: '1.5%', right: `${(1 - axis.station.duisburg) * 100}%` }} />
          <div className="absolute top-[34px] h-[3px] rounded-full bg-[#2fa866]" style={{ left: '1.5%', width: `${Math.max(0, x - 0.015) * 100}%` }} />
          {!live && <div className="absolute top-[24px] h-[23px] w-px bg-white/45" style={{ left: `${axis.toX(nowH) * 100}%` }} aria-hidden />}
          {marks.map((k) => (
            <span
              key={k.m.id}
              onPointerEnter={() => setHover(k.m.id)}
              onPointerLeave={() => setHover((v) => (v === k.m.id ? null : v))}
              className="absolute top-[35px] grid h-5 w-3.5 -translate-x-1/2 -translate-y-1/2 place-items-center"
              style={{ left: `${k.x * 100}%` }}
            >
              <span className={clsx('h-[9px] w-[9px] rounded-full shadow-[0_0_0_2px_#1c2321]', k.blink && 'animate-[lamp-blink_1.1s_steps(2,jump-none)_infinite]')} style={{ background: LAMP_HEX[k.lamp] }} />
            </span>
          ))}
          <div className="pointer-events-none absolute top-[35px] -translate-x-1/2 -translate-y-1/2" style={{ left: `${x * 100}%` }}>
            <div className="h-[26px] w-[12px] rounded-[3px] bg-white shadow-[0_2px_8px_rgb(0_0_0/0.5),inset_0_0_0_1px_rgb(28_35_33/0.2)]">
              <div className="mx-auto h-full w-[2px] bg-[var(--lever)]" />
            </div>
          </div>
          <div className="pointer-events-none absolute top-[5px] text-[11.5px] whitespace-nowrap" style={{ left: `${Math.min(88, Math.max(6, (hm?.x ?? x) * 100))}%`, transform: 'translateX(-50%)' }}>
            {hm ? (
              <span className="text-white">
                {hm.m.label} <span className="num text-white/65">{formatStamp(hm.m.actualH ?? hm.m.plannedH).slice(4, 16)}</span>
              </span>
            ) : (
              <span className="num text-white/85">{formatStamp(h)}</span>
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-white/10 px-4 py-2.5">
        <button onClick={onPlay} className="flex h-9 items-center gap-2 rounded-[5px] bg-white/10 px-3 text-[12.5px] font-semibold hover:bg-white/16">
          {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? 'Pause' : 'Run the journey'}
        </button>
        {live ? (
          <span className="flex items-center gap-2 px-2 text-[12.5px] text-white/75">
            <LampDot state="green" /> Live
          </span>
        ) : (
          <>
            <button onClick={() => onScrub(null)} className="flex h-9 items-center gap-2 rounded-[5px] bg-white px-3 text-[12.5px] font-semibold text-[#1c2321] hover:bg-white/90">
              Back to live
            </button>
            <span className="num text-[12.5px] text-white/75">
              {h > nowH ? 'Forecast' : 'Past'} · {formatOffset(h - nowH)}
            </span>
          </>
        )}
        <ul className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-white/70" aria-label="Lamp key">
          {(
            [
              ['green', 'Done'],
              ['lever', 'Yours to move'],
              ['white', 'Next, someone else'],
              ['amber', 'At risk'],
              ['red', 'Blocked'],
            ] as [LampState, string][]
          ).map(([s, l]) => (
            <li key={s} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: LAMP_HEX[s] }} /> {l}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* --- Readouts --------------------------------------------------------------------------------------- */

function Readouts({ h, holder, projected }: { h: number; holder: string; projected: boolean }) {
  const schedule = useSchedule();
  const nowH = useShipment((s) => s.nowH);
  const c = cargoAt(schedule, h);
  const axis = timeAxis(schedule);
  const next = STATIONS.find((s) => axis.arrivalH[s.id] > h + 1e-3 && s.id !== 'chakan');
  const co2 = schedule.legs.reduce((a, l, i) => a + (i < c.legIndex ? l.co2Kg : i === c.legIndex ? l.co2Kg * c.f : 0), 0);
  const left = Math.max(0, schedule.totalKm - c.s);
  const st = milestoneStatuses(schedule, h, nowH);
  const paid: Partial<Record<Currency, number>> = {};
  for (const e of ESCROW) {
    const x = escrowStatus(st[e.trigger]);
    if (x !== 'released' && x !== 'scheduled') continue;
    const m = parseMoney(e.amount);
    paid[m.currency] = (paid[m.currency] ?? 0) + m.amount;
  }
  const paidText = (Object.entries(paid) as [Currency, number][]).map(([k, v]) => formatMoney(v, k));
  const slack = schedule.cutoffH === null ? null : schedule.cutoffH - Math.max(h, Math.min(schedule.gateInH, schedule.cutoffH));
  const loaded = st.loaded === 'done' || st.loaded === 'forecast';
  const tz = next && (next.id === 'rotterdam' || next.id === 'duisburg') ? 'Europe/Berlin' : 'Asia/Kolkata';
  const items: { k: string; v: ReactNode; s: ReactNode }[] = [
    { k: 'Position', v: formatLatLonShort(c.lat, c.lon), s: `${MODE_LABEL[c.leg.mode]} leg${c.moving ? ', moving' : ', standing'}` },
    { k: 'Next stop', v: next ? next.name : 'Delivered', s: next ? `${formatStamp(axis.arrivalH[next.id], tz).slice(4, 16)}, in ${formatDuration(axis.arrivalH[next.id] - h)}` : 'Journey complete' },
    { k: 'Distance left', v: `${Math.round(left).toLocaleString('en-IN')} km`, s: `of ${Math.round(schedule.totalKm).toLocaleString('en-IN')} km, ${Math.round((c.s / schedule.totalKm) * 100)}% run` },
    { k: 'Cut-off slack', v: loaded ? 'Loaded' : schedule.rolled ? 'Missed' : formatDuration(Math.max(0, slack ?? 0)), s: loaded ? 'Made the sailing' : schedule.rolled ? 'Rolls to the next sailing' : 'Between gate-in and the 047W cut-off' },
    { k: 'CO₂e so far', v: formatKg(co2), s: `${formatKg(schedule.co2Kg)} planned for the journey` },
    { k: 'Paid on proof', v: paidText.length ? paidText.join(' + ') : 'Nothing yet', s: `Baton ${projected ? 'will be ' : ''}with the ${holder.toLowerCase()}` },
  ];
  return (
    <dl className="grid grid-cols-6 gap-px bg-[var(--color-hairline)] max-xl:grid-cols-3 max-sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.k} className="min-w-0 bg-[var(--plate-hi)] px-4 py-3">
          <dt className="text-[12px] text-muted">{i.k}</dt>
          <dd className="num mt-0.5 truncate text-[15px] font-semibold text-ink">{i.v}</dd>
          <dd className="mt-0.5 text-[11.5px] leading-snug text-subtle">{i.s}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A lamp for DOM rows (lists, stamps, headers). */
export function LampDot({ state, blink, className }: { state: LampState; blink?: boolean; className?: string }) {
  return <span className={`lamp ${className ?? ''}`} data-lamp={state === 'white' ? undefined : state} data-blink={blink ? '1' : undefined} aria-hidden />;
}

export { PLACES };
