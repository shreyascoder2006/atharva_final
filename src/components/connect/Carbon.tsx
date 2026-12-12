import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'motion/react';
import { Download, Plane, Ship, TrainFront, Truck, type LucideIcon } from 'lucide-react';

import { usePortfolio } from '@/components/dash/usePortfolio';
import { Box, Sheet } from '@/components/documents/Sheet';
import { CO2_FACTOR, FLAGSHIP, ROUTES, type Mode, type ShipmentId } from '@/data/shipment';
import { FLEET } from '@/data/fleet';
import { formatKg } from '@/lib/format';
import { sha256Hex } from '@/lib/hash';
import { showUsd, type Currency } from '@/lib/money';
import type { Schedule } from '@/lib/schedule';
import { useScheduleFor, useShipment } from '@/store/shipment';

const ICON: Record<Mode, LucideIcon> = { road: Truck, rail: TrainFront, sea: Ship, air: Plane };
const LABEL: Record<Mode, string> = { road: 'Road', rail: 'Rail', sea: 'Sea', air: 'Air' };
const HUE: Record<Mode, string> = { sea: '#2747B8', road: '#B8690B', rail: '#1E8A63', air: '#8E4FB0' };

/**
 * The greener alternative for each mode, as an emission factor per tonne-km. Electric
 * rail uses an Indian grid-mix factor, not zero; LNG and SAF are well-to-wheel.
 */
const SHIFT: Record<Mode, { now: string; to: string; factor: number; kmMult: number; usd: number; currency: Currency; hours: number }> = {
  road: { now: 'Diesel truck', to: 'Electric rail', factor: 0.017, kmMult: 1.12, usd: 140, currency: 'INR', hours: 6 },
  rail: { now: 'Diesel traction', to: 'Electric traction', factor: 0.017, kmMult: 1, usd: 40, currency: 'EUR', hours: 0 },
  sea: { now: 'Fuel oil vessel', to: 'LNG vessel', factor: CO2_FACTOR.sea * 0.85, kmMult: 1, usd: 95, currency: 'USD', hours: 0 },
  air: { now: 'Jet fuel', to: '30% SAF blend', factor: CO2_FACTOR.air * 0.76, kmMult: 1, usd: 610, currency: 'USD', hours: 0 },
};

export type Shifts = Partial<Record<ShipmentId, Record<number, boolean>>>;

/** Each leg's CO2e with and without its shift applied. */
function shiftedLegs(schedule: Schedule, on: Record<number, boolean> = {}) {
  return schedule.legs.map((l, i) => {
    const tkm = l.co2Kg / CO2_FACTOR[l.mode];
    const green = tkm * SHIFT[l.mode].kmMult * SHIFT[l.mode].factor;
    return { leg: l, i, current: l.co2Kg, green, applied: !!on[i], kg: on[i] ? green : l.co2Kg };
  });
}

/* --- Leg by leg --------------------------------------------------------------------------- */

export function LegPlanner({ shifts, onChange }: { shifts: Shifts; onChange: (s: Shifts) => void }) {
  const id = useShipment((s) => s.selected);
  const schedule = useScheduleFor(id);
  const on = shifts[id] ?? {};
  const legs = shiftedLegs(schedule, on);
  const base = legs.reduce((a, l) => a + l.current, 0);
  const now = legs.reduce((a, l) => a + l.kg, 0);
  const max = Math.max(...legs.map((l) => l.current));
  const extra = legs.reduce((a, l) => a + (l.applied ? SHIFT[l.leg.mode].usd : 0), 0);
  const hours = legs.reduce((a, l) => a + (l.applied ? SHIFT[l.leg.mode].hours : 0), 0);
  const any = legs.some((l) => l.applied);
  const set = (next: Record<number, boolean>) => onChange({ ...shifts, [id]: next });
  return (
    <section className="glass min-w-0 rounded-[8px] px-6 pt-5 pb-6" aria-label="Carbon by leg">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-semibold text-ink">
            Carbon, {FLEET[id].origin} to {FLEET[id].destination}
          </h2>
          <p className="mt-1 text-[13px] text-muted">Choose how each leg runs. The certificate beside it updates with Chakan to Duisburg.</p>
        </div>
        <button onClick={() => set(any ? {} : Object.fromEntries(legs.map((l) => [l.i, true])))} className="key-btn !h-9">
          {any ? 'Back to as booked' : 'Greenest for every leg'}
        </button>
      </header>
      <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-3">
        <div className="num text-[38px] leading-none font-semibold tracking-[-0.03em] text-ink">{formatKg(now)}</div>
        {any ? (
          <p className="text-[13px] text-muted">
            <span className="num font-semibold text-[var(--color-emerald)]">{(((base - now) / base) * 100).toFixed(1)}% less</span> for {showUsd(extra)} more{hours ? ` and ${hours} h longer` : ', with no time added'}
          </p>
        ) : (
          <p className="text-[13px] text-muted">
            CO₂e as booked, over <span className="num text-ink">{Math.round(schedule.totalKm).toLocaleString('en-IN')} km</span>
          </p>
        )}
      </div>
      <ul className="mt-5">
        {legs.map((l) => {
          const s = SHIFT[l.leg.mode];
          const Icon = ICON[l.leg.mode];
          return (
            <li key={`${l.leg.id}-${l.i}`} className="border-t border-[var(--color-hairline)] py-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[6px] text-white" style={{ background: HUE[l.leg.mode] }}>
                  <Icon size={17} />
                </span>
                <div className="min-w-[170px] flex-1 leading-tight">
                  <div className="truncate text-[13.5px] font-semibold text-ink">{ROUTES[l.leg.routeId].label.replace(' · ', ', ')}</div>
                  <div className="num mt-0.5 text-[12px] text-muted">{Math.round(l.leg.km).toLocaleString('en-IN')} km</div>
                </div>
                <div className="well flex p-0.5" role="radiogroup" aria-label={`How ${ROUTES[l.leg.routeId].label} runs`}>
                  {[false, true].map((g) => (
                    <button
                      key={String(g)}
                      role="radio"
                      aria-checked={l.applied === g}
                      onClick={() => set({ ...on, [l.i]: g })}
                      title={g ? `${showUsd(s.usd, s.currency)} more${s.hours ? `, ${s.hours} h longer` : ''}` : undefined}
                      className={clsx('h-8 rounded-[5px] px-3 text-[12.5px] font-semibold whitespace-nowrap transition-colors', l.applied === g ? 'bg-white text-ink shadow-[0_1px_2px_rgb(28_35_33/0.22)]' : 'text-muted hover:text-ink')}
                    >
                      {g ? s.to : s.now}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex items-center gap-4">
                <div className="relative h-[14px] flex-1">
                  <div className="absolute inset-y-0 left-0 rounded-r-[4px] shadow-[inset_0_0_0_1.5px_rgb(28_35_33/0.3)]" style={{ width: `${Math.max(0.8, (l.current / max) * 100)}%` }} />
                  <motion.div className="absolute inset-y-0 left-0 rounded-r-[4px]" style={{ background: HUE[l.leg.mode] }} initial={false} animate={{ width: `${Math.max(0.8, (l.kg / max) * 100)}%` }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }} />
                </div>
                <span className="num w-[74px] text-right text-[13px] text-ink">{formatKg(l.kg)}</span>
              </div>
              <p className="mt-1.5 text-[12px] text-muted">{l.applied ? `Adds ${showUsd(s.usd, s.currency)}${s.hours ? ` and ${s.hours} h` : ''}, saves ${formatKg(l.current - l.green)}` : `Switching saves ${formatKg(l.current - l.green)} for ${showUsd(s.usd, s.currency)}`}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* --- Certificate ---------------------------------------------------------------------------- */

function useStatement(shifts: Record<number, boolean>) {
  const schedule = useScheduleFor(FLAGSHIP);
  return useMemo(() => {
    const legs = shiftedLegs(schedule, shifts);
    const net = 11.62;
    const direct = 1.42;
    const indirect = 0.61;
    return {
      statement: 'CBAM-IN-2611-0482',
      template: 'EU CBAM embedded emissions communication (voluntary)',
      period: 'Q4 2026',
      declarant: { name: 'Rhein-Ruhr Antriebstechnik GmbH', eori: 'DE447122098813', country: 'DE' },
      producer: { name: 'Deccan Precision Components Pvt Ltd', installation: 'Chakan MIDC Plant 2, Pune', country: 'IN' },
      goods: { description: 'Machined gearbox housings and transmission shafts', cn: '8708 40', netMassT: net },
      embedded: { directTPerT: direct, indirectTPerT: indirect, totalT: +(net * (direct + indirect)).toFixed(2), method: 'Actual values; precursor hot-rolled steel bar (CN 7214)' },
      transportScope3: { co2eT: +(legs.reduce((a, l) => a + l.kg, 0) / 1000).toFixed(3), baselineT: +(legs.reduce((a, l) => a + l.current, 0) / 1000).toFixed(3), method: 'GLEC v3 well-to-wheel', note: 'Informational; transport is not part of CBAM embedded emissions' },
      greenCorridor: legs.filter((l) => l.applied).map((l) => ({ leg: ROUTES[l.leg.routeId].label, shift: SHIFT[l.leg.mode].to, savedKg: Math.round(l.current - l.green) })),
      carbonPricePaid: { currency: 'INR', amount: 0 },
      scopeNote: 'CN 8708 is not listed in CBAM Annex I. Prepared voluntarily for the buyer’s supply-chain reporting.',
    };
  }, [schedule, shifts]);
}

export function CbamSheet({ shifts }: { shifts: Record<number, boolean> }) {
  const st = useStatement(shifts);
  const json = JSON.stringify(st);
  const [digest, setDigest] = useState('');
  useEffect(() => {
    let live = true;
    void sha256Hex(json).then((d) => live && setDigest(d));
    return () => {
      live = false;
    };
  }, [json]);
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...st, sha256: digest }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${st.statement}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section className="light-table flex min-w-0 flex-col rounded-[8px] p-6" aria-label="CBAM statement">
      <div className="mb-5 flex items-center justify-between gap-3 text-white">
        <h2 className="text-[17px] font-semibold">For the buyer’s carbon report</h2>
        <button onClick={download} disabled={!digest} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-[5px] bg-white px-3.5 text-[13px] font-semibold text-ink transition-colors hover:bg-[#dfe3da] disabled:opacity-50">
          <Download size={14} /> Download
        </button>
      </div>
      <Sheet
        title="Embedded emissions"
        refNo={st.statement}
        issuer={st.producer.name}
        className="flex-1"
        foot={
          <>
            <p className="text-[11.5px] leading-snug text-[#5b6264]">{st.scopeNote}</p>
            <p className="num mt-2 truncate text-[11px] text-[#5b6264]">sha256 {digest || 'computing'}</p>
          </>
        }
      >
        <div className="grid grid-cols-2">
          <Box label="EU importer" value={st.declarant.name} />
          <Box label="EORI" value={st.declarant.eori} />
          <Box wide label="Goods" value={st.goods.description} />
          <Box label="CN code" value={st.goods.cn} />
          <Box label="Net mass" value={`${st.goods.netMassT} t`} />
          <Box label="Made with, direct" value={`${st.embedded.directTPerT} tCO₂e per t`} />
          <Box label="Made with, electricity" value={`${st.embedded.indirectTPerT} tCO₂e per t`} />
          <Box wide label="Total embedded in these goods">
            <span className="text-[24px] leading-none font-semibold">{st.embedded.totalT} tCO₂e</span>
          </Box>
          <Box label="Transport, for information">
            {st.transportScope3.co2eT} tCO₂e {st.greenCorridor.length > 0 && <s className="text-[#5b6264]">{st.transportScope3.baselineT}</s>}
          </Box>
          <Box label="Carbon price paid in India" value="₹0" />
          <Box wide label="Greener legs" value={st.greenCorridor.length ? st.greenCorridor.map((g) => `${g.shift}, ${g.savedKg} kg saved`).join('; ') : 'None chosen'} />
        </div>
      </Sheet>
    </section>
  );
}

/* --- Whole book ------------------------------------------------------------------------------ */

interface Rect<T> {
  x: number;
  y: number;
  w: number;
  h: number;
  item: T;
}

/** Squarified treemap, largest first. */
function squarify<T extends { v: number }>(items: T[], W: number, H: number): Rect<T>[] {
  const total = items.reduce((a, i) => a + i.v, 0);
  const left = [...items].sort((a, b) => b.v - a.v).map((item) => ({ item, a: (item.v / total) * W * H }));
  const out: Rect<T>[] = [];
  let [x, y, w, h] = [0, 0, W, H];
  const worst = (row: { a: number }[], side: number) => {
    const s = row.reduce((a, r) => a + r.a, 0);
    return Math.max(...row.map((r) => Math.max((side * side * r.a) / (s * s), (s * s) / (side * side * r.a))));
  };
  while (left.length) {
    const side = Math.min(w, h);
    const row = [left.shift()!];
    while (left.length && worst([...row, left[0]], side) <= worst(row, side)) row.push(left.shift()!);
    const t = row.reduce((a, r) => a + r.a, 0) / side;
    let o = 0;
    for (const r of row) {
      const len = r.a / t;
      out.push(w >= h ? { x, y: y + o, w: t, h: len, item: r.item } : { x: x + o, y, w: len, h: t, item: r.item });
      o += len;
    }
    if (w >= h) [x, w] = [x + t, w - t];
    else [y, h] = [y + t, h - t];
  }
  return out;
}

/** Area is carbon: one tile per shipment, coloured by the mode that emits most of it. */
export function CarbonMap() {
  const rows = usePortfolio();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(1000);
  const [on, setOn] = useState<string | null>(null);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const H = w < 600 ? 420 : 300;
  const items = rows.map((r) => {
    const by: Record<Mode, number> = { road: 0, rail: 0, sea: 0, air: 0 };
    for (const l of r.legs) by[l.mode] += l.co2Kg;
    return { r, by, v: Object.values(by).reduce((a, b) => a + b, 0), main: (Object.keys(by) as Mode[]).sort((a, b) => by[b] - by[a])[0] };
  });
  const total = items.reduce((a, i) => a + i.v, 0);
  const rects = squarify(items, w, H);
  const modes = (['air', 'sea', 'road', 'rail'] as Mode[]).map((m) => ({ m, v: items.reduce((a, i) => a + i.by[m], 0) })).filter((x) => x.v > 0);
  const air = modes.find((x) => x.m === 'air');
  const airN = items.filter((i) => i.by.air > 0).length;
  const pick = items.find((i) => i.r.id === on);
  return (
    <section className="glass mt-5 rounded-[8px] px-6 pt-5 pb-6" aria-label="Carbon across all shipments">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-semibold text-ink">Where the carbon is</h2>
          <p className="mt-1 text-[13px] text-muted">
            <span className="num text-ink">{formatKg(total)}</span> CO₂e across {rows.length} shipments
            {air && `; ${airN === 1 ? 'one air shipment makes' : `${airN} air shipments make`} ${((air.v / total) * 100).toFixed(0)}% of it`}
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-ink">
          {modes.map(({ m, v }) => (
            <li key={m} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: HUE[m] }} /> {LABEL[m]} <span className="num text-muted">{formatKg(v)}</span>
            </li>
          ))}
        </ul>
      </header>
      <div ref={box} className="relative mt-4" style={{ height: H }} onPointerLeave={() => setOn(null)}>
        {rects.map(({ x, y, w: rw, h, item }) => (
          <div
            key={item.r.id}
            tabIndex={0}
            aria-label={`${item.r.origin} to ${item.r.destination}, ${formatKg(item.v)}`}
            onPointerEnter={() => setOn(item.r.id)}
            onFocus={() => setOn(item.r.id)}
            onBlur={() => setOn(null)}
            className="absolute overflow-hidden rounded-[3px] p-2.5 text-white transition-[filter,opacity] duration-150"
            style={{ left: x, top: y, width: rw - 2, height: h - 2, background: HUE[item.main], opacity: on && on !== item.r.id ? 0.55 : 1 }}
          >
            {rw > 96 && h > 46 && (
              <>
                <div className="truncate text-[12.5px] font-semibold">{item.r.destination}</div>
                <div className="num text-[12px]">{formatKg(item.v)}</div>
              </>
            )}
          </div>
        ))}
      </div>
      <p className="mt-3 min-h-[20px] text-[13px] text-muted" aria-live="polite">
        {pick ? (
          <>
            <span className="font-semibold text-ink">
              {pick.r.origin} to {pick.r.destination}
            </span>
            , <span className="num">{formatKg(pick.v)}</span>:{' '}
            {(Object.keys(pick.by) as Mode[])
              .filter((m) => pick.by[m] > 0)
              .map((m) => `${LABEL[m].toLowerCase()} ${formatKg(pick.by[m])}`)
              .join(', ')}
            . <span className="num">{((pick.v * 1e6) / (pick.r.grossKg * pick.r.legs.reduce((a, l) => a + l.km, 0))).toFixed(0)} g</span> per tonne-km.
          </>
        ) : (
          'Point at a tile to see its legs.'
        )}
      </p>
    </section>
  );
}
