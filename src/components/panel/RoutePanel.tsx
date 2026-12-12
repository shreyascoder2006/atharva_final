import { useMemo, useState } from 'react';
import { motion } from 'motion/react';

import { MILESTONES, PLACES, ROLES, SHIPMENT, CONTAINER, type Role } from '@/data/shipment';
import { formatStamp } from '@/lib/format';
import { batonAt, cargoAt, milestoneStatuses, type MilestoneStatus, type Schedule } from '@/lib/schedule';
import { useSchedule, useShipment } from '@/store/shipment';

/**
 * The route panel: the flagship shipment drawn the way a signal box draws a line.
 *
 * Five stations on one track, the track lit green behind the box, red where a disruption
 * sits on it. Under each station a column of lamps, one per milestone that happens there:
 * green done, amber at risk, red blocked, lunar white pending, and a blinking cobalt lamp
 * on the one milestone the signed-in seat is meant to move. Everything is derived from
 * the same `Schedule` the globe uses, so the panel and the outside view cannot disagree.
 */

const W = 1200;
const TRACK_Y = 74;

type StationId = 'chakan' | 'jnpt' | 'suez' | 'rotterdam' | 'duisburg';
const STATIONS: { id: StationId; x: number; name: string; code: string; role: string }[] = [
  { id: 'chakan', x: 70, name: 'Chakan', code: 'INCKN', role: 'Factory' },
  { id: 'jnpt', x: 360, name: 'JNPT', code: 'INNSA', role: 'Port of loading' },
  { id: 'suez', x: 640, name: 'Suez', code: 'EGSUZ', role: 'Canal transit' },
  { id: 'rotterdam', x: 900, name: 'Rotterdam', code: 'NLRTM', role: 'Port of discharge' },
  { id: 'duisburg', x: 1130, name: 'Duisburg', code: 'DEDUI', role: 'Consignee DC' },
];
const SX = Object.fromEntries(STATIONS.map((s) => [s.id, s.x])) as Record<StationId, number>;

const SECTIONS = [
  { from: 'chakan' as const, to: 'jnpt' as const, label: 'ROAD · NE-4 EXPRESSWAY', km: '131 km' },
  { from: 'jnpt' as const, to: 'suez' as const, label: 'SEA · MV KONKAN MERIDIAN 047W', km: '4,690 km' },
  { from: 'suez' as const, to: 'rotterdam' as const, label: 'SEA · MEDITERRANEAN · GIBRALTAR', km: '6,180 km' },
  { from: 'rotterdam' as const, to: 'duisburg' as const, label: 'RAIL · BETUWEROUTE', km: '215 km' },
];

/** Milestones grouped under the station where they happen, in schedule order. */
const COLUMNS: Record<StationId, string[]> = (() => {
  const out = { chakan: [], jnpt: [], suez: [], rotterdam: [], duisburg: [] } as Record<StationId, string[]>;
  for (const m of MILESTONES) out[m.place as StationId]?.push(m.id);
  return out;
})();

/** Where the box sits on the schematic, from the schedule's leg and fraction. */
function trainX(schedule: Schedule, h: number): number {
  const c = cargoAt(schedule, h);
  if (c.phase === 'delivered') return SX.duisburg;
  const groupLegs = schedule.legs.filter((l) => l.group === c.leg.group);
  const total = groupLegs.reduce((a, l) => a + l.km, 0) || 1;
  let before = 0;
  for (const l of groupLegs) {
    if (l === c.leg) break;
    before += l.km;
  }
  const g = Math.max(0, Math.min(1, (before + c.f * c.leg.km) / total));
  if (c.leg.group === 'origin') return SX.chakan + g * (SX.jnpt - SX.chakan);
  if (c.leg.group === 'destination') return SX.rotterdam + g * (SX.duisburg - SX.rotterdam);
  // The main leg runs JNPT → Rotterdam; Suez sits where the canal falls on the voyage.
  const suezAt = 0.43;
  return g <= suezAt ? SX.jnpt + (g / suezAt) * (SX.suez - SX.jnpt) : SX.suez + ((g - suezAt) / (1 - suezAt)) * (SX.rotterdam - SX.suez);
}

export type LampState = 'green' | 'amber' | 'red' | 'white' | 'off' | 'lever';

export function lampFor(st: MilestoneStatus, mine: boolean): { lamp: LampState; blink: boolean } {
  if (st === 'done') return { lamp: 'green', blink: false };
  if (st === 'blocked') return { lamp: 'red', blink: true };
  if (st === 'risk') return { lamp: 'amber', blink: false };
  if (st === 'active') return mine ? { lamp: 'lever', blink: true } : { lamp: 'white', blink: true };
  if (st === 'forecast') return { lamp: 'green', blink: false };
  return { lamp: 'off', blink: false };
}

export function RoutePanel({ role, compact = false }: { role: Role; compact?: boolean }) {
  const schedule = useSchedule();
  const nowH = useShipment((s) => s.nowH);
  const viewH = useShipment((s) => s.viewH);
  const disruption = useShipment((s) => s.disruption);
  const h = viewH ?? nowH;
  const statuses = useMemo(() => milestoneStatuses(schedule, h, nowH), [schedule, h, nowH]);
  const baton = batonAt(schedule, h, nowH);
  const x = trainX(schedule, h);
  const [hover, setHover] = useState<string | null>(null);
  const alertX = disruption?.kind === 'red_sea' ? [SX.jnpt + 120, SX.suez - 20] : disruption?.kind === 'highway_delay' ? [SX.chakan + 70, SX.jnpt - 60] : disruption?.kind === 'customs_hold' ? [SX.jnpt - 10, SX.jnpt + 10] : null;
  const rows = Math.max(...Object.values(COLUMNS).map((c) => c.length));
  const colTop = TRACK_Y + 62;
  const rowH = 22;
  const H = compact ? TRACK_Y + 70 : colTop + rows * rowH + 14;
  const hovered = hover ? schedule.byId[hover] : null;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`Route of ${SHIPMENT.id}: the box is ${baton.task.toLowerCase()}, baton with the ${ROLES[baton.role].label}`}>
        <defs>
          <pattern id="rp-sleepers" width="9" height="10" patternUnits="userSpaceOnUse">
            <rect x="0" y="0" width="1.4" height="10" fill="rgb(28 35 33 / 0.28)" />
          </pattern>
          <filter id="rp-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3.5" />
          </filter>
        </defs>

        {/* Section labels, engraved above the line. */}
        {SECTIONS.map((sec) => {
          const a = SX[sec.from];
          const b = SX[sec.to];
          return (
            <g key={sec.label}>
              <text x={(a + b) / 2} y={TRACK_Y - 30} textAnchor="middle" className="fill-[var(--color-subtle)]" style={{ font: '650 10.5px var(--font-plate)', fontStretch: '72%', letterSpacing: '0.09em' }}>
                {sec.label}
              </text>
              <text x={(a + b) / 2} y={TRACK_Y - 16} textAnchor="middle" className="fill-[var(--color-subtle)]" style={{ font: '500 10.5px var(--font-mono)' }}>
                {sec.km}
              </text>
            </g>
          );
        })}

        {/* The track: sleepers, a graphite rail, insulated joints at every station. */}
        <rect x={SX.chakan} y={TRACK_Y - 5} width={SX.duisburg - SX.chakan} height={10} fill="url(#rp-sleepers)" />
        {SECTIONS.map((sec) => (
          <line key={sec.from} x1={SX[sec.from] + 9} x2={SX[sec.to] - 9} y1={TRACK_Y} y2={TRACK_Y} stroke="#1c2321" strokeWidth={5} strokeLinecap="butt" />
        ))}
        {/* Track behind the box: occupied and cleared, lit green. */}
        <motion.line x1={SX.chakan + 9} y1={TRACK_Y} y2={TRACK_Y} stroke="#2fa866" strokeWidth={3} initial={false} animate={{ x2: Math.max(SX.chakan + 9, x) }} transition={{ type: 'spring', stiffness: 60, damping: 18 }} />
        {alertX && (
          <g>
            <line x1={alertX[0]} x2={alertX[1]} y1={TRACK_Y} y2={TRACK_Y} stroke="#d63a2f" strokeWidth={9} strokeOpacity={0.35} filter="url(#rp-glow)" />
            <line x1={alertX[0]} x2={alertX[1]} y1={TRACK_Y} y2={TRACK_Y} stroke="#d63a2f" strokeWidth={3} strokeDasharray="6 4" />
          </g>
        )}

        {/* Stations. */}
        {STATIONS.map((st) => {
          const reached = x >= st.x - 1;
          return (
            <g key={st.id}>
              <rect x={st.x - 9} y={TRACK_Y - 9} width={18} height={18} rx={2} fill={reached ? '#1c2321' : '#eff0ea'} stroke="#1c2321" strokeWidth={2} />
              <text x={st.x} y={TRACK_Y + 32} textAnchor="middle" fill="#1c2321" style={{ font: '700 15px var(--font-plate)', fontStretch: '80%' }}>
                {st.name.toUpperCase()}
              </text>
              <text x={st.x} y={TRACK_Y + 47} textAnchor="middle" fill="var(--color-subtle)" style={{ font: '500 10.5px var(--font-mono)' }}>
                {st.code} · {st.role}
              </text>
            </g>
          );
        })}

        {/* The box itself, with the baton holder riding on it. */}
        <motion.g initial={false} animate={{ x }} transition={{ type: 'spring', stiffness: 60, damping: 18 }}>
          <circle cx={0} cy={TRACK_Y} r={16} fill="#2747b8" opacity={0.18} filter="url(#rp-glow)" />
          <rect x={-15} y={TRACK_Y - 10} width={30} height={20} rx={2} fill="#2747b8" stroke="#13235e" strokeWidth={1.5} />
          {[-9, -4, 1, 6, 11].map((dx) => (
            <line key={dx} x1={dx} x2={dx} y1={TRACK_Y - 7} y2={TRACK_Y + 7} stroke="#fff" strokeOpacity={0.35} strokeWidth={1} />
          ))}
          <g transform={`translate(0 ${TRACK_Y - 52})`}>
            <rect x={-74} y={-12} width={148} height={22} rx={3} fill="#1c2321" />
            <text x={0} y={3.5} textAnchor="middle" fill="#fff" style={{ font: '600 11px var(--font-mono)' }}>
              {CONTAINER}
            </text>
            <path d="M -5 10 L 5 10 L 0 16 Z" fill="#1c2321" />
          </g>
        </motion.g>

        {/* Lamp columns. */}
        {!compact &&
          STATIONS.map((st) =>
            COLUMNS[st.id].map((mid, i) => {
              const m = schedule.byId[mid];
              if (!m) return null;
              const mine = m.meta.owner === role;
              const { lamp, blink } = lampFor(statuses[mid], mine);
              const y = colTop + i * rowH;
              const left = st.id === 'duisburg';
              const lx = left ? st.x + 6 : st.x - 6;
              return (
                <g
                  key={mid}
                  onMouseEnter={() => setHover(mid)}
                  onMouseLeave={() => setHover((v) => (v === mid ? null : v))}
                  style={{ cursor: 'default' }}
                  aria-label={`${m.label}: ${statuses[mid]}`}
                >
                  <rect x={left ? lx - 130 : lx - 8} y={y - 9} width={138} height={18} fill="transparent" />
                  <Lamp cx={lx} cy={y} state={lamp} blink={blink} />
                  <text
                    x={left ? lx - 12 : lx + 12}
                    y={y + 4}
                    textAnchor={left ? 'end' : 'start'}
                    fill={statuses[mid] === 'blocked' ? '#a8231b' : mine && statuses[mid] === 'active' ? '#2747b8' : '#2c3431'}
                    style={{ font: `${mine ? 650 : 500} 11.5px var(--font-sans)` }}
                  >
                    {m.label.replace(' · 047W', '')}
                  </text>
                </g>
              );
            }),
          )}
        {!compact && STATIONS.map((st) => <line key={`stem-${st.id}`} x1={st.id === 'duisburg' ? st.x + 6 : st.x - 6} x2={st.id === 'duisburg' ? st.x + 6 : st.x - 6} y1={TRACK_Y + 54} y2={colTop - 9} stroke="rgb(28 35 33 / 0.25)" strokeWidth={1} />)}
      </svg>

      {hovered && (
        <div className="pointer-events-none absolute top-2 right-3 rounded-[5px] bg-[#1c2321] px-3 py-2 text-[12px] text-white shadow-lg">
          <div className="font-semibold">{hovered.label}</div>
          <div className="num mt-0.5 text-[11px] text-white/70">
            {ROLES[hovered.meta.owner].label} · {hovered.actualH !== undefined ? `done ${formatStamp(hovered.actualH).slice(0, 16)}` : `planned ${formatStamp(hovered.plannedH).slice(0, 16)}`}
          </div>
          {hovered.blocked && <div className="mt-0.5 text-[11px] text-[#ffb4ac]">{hovered.blocked}</div>}
        </div>
      )}
    </div>
  );
}

function Lamp({ cx, cy, state, blink }: { cx: number; cy: number; state: LampState; blink: boolean }) {
  const fill = { green: '#2fa866', amber: '#e7a51c', red: '#d63a2f', white: '#f4f1e6', off: '#9aa19a', lever: '#4f6fe8' }[state];
  return (
    <g>
      {state !== 'off' && <circle cx={cx} cy={cy} r={8} fill={fill} opacity={0.45} filter="url(#rp-glow)" className={blink ? 'animate-[lamp-blink_1.1s_steps(2,jump-none)_infinite]' : undefined} />}
      <circle cx={cx} cy={cy} r={6.5} fill="#2a312e" />
      <circle cx={cx} cy={cy} r={5} fill={fill} className={blink ? 'animate-[lamp-blink_1.1s_steps(2,jump-none)_infinite]' : undefined} />
      <circle cx={cx - 1.6} cy={cy - 1.8} r={1.6} fill="#fff" opacity={state === 'off' ? 0.35 : 0.8} />
    </g>
  );
}

/** A lamp for DOM rows (lists, stamps, headers). */
export function LampDot({ state, blink, className }: { state: LampState; blink?: boolean; className?: string }) {
  return <span className={`lamp ${className ?? ''}`} data-lamp={state === 'white' ? undefined : state} data-blink={blink ? '1' : undefined} aria-hidden />;
}

export { PLACES };
