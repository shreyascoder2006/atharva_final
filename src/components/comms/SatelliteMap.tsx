import { useMemo } from 'react';

import { cargoAt, type Schedule } from '@/lib/schedule';

/** The shipment's own track over NASA satellite imagery, with the cargo where it is now. */
export function SatelliteMap({ schedule, nowH, label, aspect = 1.5 }: { schedule: Schedule; nowH: number; label: string; aspect?: number }) {
  const track = useMemo(() => {
    const a = schedule.legs[0].startH;
    const b = schedule.deliveredH;
    return Array.from({ length: 241 }, (_, i) => {
      const h = a + ((b - a) * i) / 240;
      const c = cargoAt(schedule, h);
      return { h, x: c.lon, y: -c.lat };
    });
  }, [schedule]);
  const here = cargoAt(schedule, nowH);
  const xs = track.map((p) => p.x);
  const ys = track.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const w = Math.max(26, (Math.max(...xs) - Math.min(...xs)) * 1.28, (Math.max(...ys) - Math.min(...ys)) * 1.4 * aspect);
  const h = w / aspect;
  const path = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('');
  const run = [...track.filter((p) => p.h <= nowH), { x: here.lon, y: -here.lat }];
  const u = w / 340; // one screen pixel, near enough
  return (
    <svg viewBox={`${cx - w / 2} ${cy - h / 2} ${w} ${h}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" role="img" aria-label={label}>
      <image href="/textures/earth/day_4k.webp" x={-180} y={-90} width={360} height={180} preserveAspectRatio="none" style={{ filter: 'saturate(0.85) contrast(1.06) brightness(1.12)' }} />
      <path d={path(track)} fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={1.4 * u} strokeDasharray={`${3 * u} ${3 * u}`} />
      <path d={path(run)} fill="none" stroke="#fff" strokeWidth={2.4 * u} strokeLinecap="round" strokeLinejoin="round" />
      {[track[0], track[track.length - 1]].map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={3.4 * u} fill="#171d1b" stroke="#fff" strokeWidth={1.6 * u} />
      ))}
      <circle cx={here.lon} cy={-here.lat} r={11 * u} fill="#2747b8" fillOpacity={0.35} />
      <circle cx={here.lon} cy={-here.lat} r={5 * u} fill="#2747b8" stroke="#fff" strokeWidth={2 * u} />
    </svg>
  );
}
