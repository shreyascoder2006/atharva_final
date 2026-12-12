import { motion } from 'motion/react';

import { STATIONS } from '@/components/stage/layout';
import { CONTAINER, ROLES, SHIPMENT } from '@/data/shipment';
import { lowerFirst } from '@/lib/format';
import { batonAt } from '@/lib/schedule';
import { timeAxis } from '@/lib/timeAxis';
import { useSchedule, useShipment } from '@/store/shipment';

/**
 * The route as one line: five stations, lit green behind the box. Used where the full
 * panel would be too much (the driver's link, the sign-in page) and wherever 3D cannot run.
 */
const W = 1200;
const Y = 58;

export function RouteStrip() {
  const schedule = useSchedule();
  const h = useShipment((s) => s.viewH ?? s.nowH);
  const nowH = useShipment((s) => s.nowH);
  const disruption = useShipment((s) => s.disruption);
  const axis = timeAxis(schedule);
  const x = axis.toX(h) * W;
  const baton = batonAt(schedule, h, nowH);
  const alert = disruption ? { highway_delay: [0.17, 0.26], customs_hold: [0.295, 0.35], red_sea: [0.4, 0.5] }[disruption.kind] : null;
  const a = axis.station.chakan * W;
  const b = axis.station.duisburg * W;
  return (
    <svg viewBox={`0 0 ${W} 112`} className="block w-full" role="img" aria-label={`Route of ${SHIPMENT.id}. Baton with the ${ROLES[baton.role].label}: ${lowerFirst(baton.task)}.`}>
      <line x1={a} x2={b} y1={Y} y2={Y} stroke="#c3c7be" strokeWidth={7} strokeLinecap="round" />
      <line x1={a} x2={b} y1={Y} y2={Y} stroke="#1c2321" strokeWidth={2.5} strokeLinecap="round" />
      <motion.line x1={a} y1={Y} y2={Y} stroke="#2fa866" strokeWidth={4} strokeLinecap="round" initial={false} animate={{ x2: Math.max(a, x) }} transition={{ type: 'spring', stiffness: 60, damping: 18 }} />
      {alert && <line x1={alert[0] * W} x2={alert[1] * W} y1={Y} y2={Y} stroke="#d63a2f" strokeWidth={5} strokeDasharray="7 4" />}
      {STATIONS.map((s) => {
        const sx = axis.station[s.id] * W;
        const done = x >= sx - 1;
        return (
          <g key={s.id}>
            <circle cx={sx} cy={Y} r={10} fill="#eff0ea" stroke="#1c2321" strokeWidth={2} />
            <circle cx={sx} cy={Y} r={5} fill={done ? '#2fa866' : '#9aa19a'} />
            <text x={sx} y={Y + 31} textAnchor="middle" fill="#1c2321" style={{ font: '700 16px var(--font-plate)', fontStretch: '80%' }}>
              {s.name}
            </text>
            <text x={sx} y={Y + 48} textAnchor="middle" fill="var(--color-subtle)" style={{ font: '500 11.5px var(--font-sans)' }}>
              {s.role}
            </text>
          </g>
        );
      })}
      <motion.g initial={false} animate={{ x }} transition={{ type: 'spring', stiffness: 60, damping: 18 }}>
        <rect x={-17} y={Y - 10} width={34} height={20} rx={2.5} fill="#2747b8" />
        {[-11, -6, -1, 4, 9].map((d) => (
          <rect key={d} x={d} y={Y - 7} width={1.6} height={14} fill="#fff" opacity={0.35} />
        ))}
        <rect x={-64} y={Y - 45} width={128} height={23} rx={4} fill="#1c2321" />
        <path d={`M-5 ${Y - 22}L5 ${Y - 22}L0 ${Y - 15}Z`} fill="#1c2321" />
        <text y={Y - 29.5} textAnchor="middle" fill="#fff" style={{ font: '600 12px var(--font-mono)' }}>
          {CONTAINER}
        </text>
      </motion.g>
    </svg>
  );
}
