import { useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'motion/react';
import { FileText, Plug, RefreshCw, Send, Upload } from 'lucide-react';

import { FLAGSHIP, ULIP, type ShipmentId, type UlipId } from '@/data/shipment';
import { formatDuration, hourToDate } from '@/lib/format';
import { useCollab, type Connector } from '@/store/collab';
import { ULIP_BY_ID, useShipment, type UlipEvent } from '@/store/shipment';

/** What each source fills in on the shared record. */
const FACTS = [
  { id: 'orders', label: 'Orders and invoices' },
  { id: 'jobs', label: 'Partner jobs' },
  { id: 'vessel', label: 'Vessel and arrival' },
  { id: 'fastag', label: 'Truck position' },
  { id: 'icegate', label: 'Customs clearance' },
  { id: 'vahan', label: 'Truck and driver papers' },
  { id: 'portgate', label: 'Port gate slot' },
  { id: 'ewaybill', label: 'e-Way Bill' },
] as const;
const factOf = (c: Connector) => (c.kind === 'Carrier' ? 'vessel' : c.kind === 'TMS' ? 'jobs' : 'orders');
const BRINGS: Record<string, string> = {
  orders: 'Sales orders, item weights and invoice values, so nobody types them twice.',
  jobs: 'Jobs your forwarder already runs in their own system.',
  vessel: 'Vessel position, port calls and revised arrival times.',
};

const EVENT_TYPE: Record<UlipId, string> = { fastag: 'fastag.toll_read', icegate: 'icegate.status', vahan: 'vahan.verification', portgate: 'pcs.gate_event', ewaybill: 'ewb.validity' };
const nameOf = (id: UlipId) => (id === 'portgate' ? 'JNPT port gate' : ULIP_BY_ID[id].name);

/** Deterministic jitter around each connector's median, per event. */
const latencyOf = (e: UlipEvent) => Math.max(8, ULIP_BY_ID[e.connector].latencyMs + ((e.id * 37) % 15) - 7);

function shipmentOf(text: string): ShipmentId {
  if (/0494|5512094|GJ05|2419 8834|Mundra/.test(text)) return 'SHP-2611-0494';
  if (/0519|5508371|KA01/.test(text)) return 'SHP-2611-0519';
  return FLAGSHIP;
}

/** 30 days of uptime per connector: mostly perfect, with a couple of dips. Demo data. */
function uptimeDays(id: UlipId): number[] {
  const seed = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return Array.from({ length: 30 }, (_, d) => {
    const r = ((seed * 9301 + d * 49297) % 233280) / 233280;
    return r > 0.95 ? 99.2 + r * 0.5 : r > 0.88 ? 99.9 : 100;
  });
}

const H = 476;
const NODE = 186;
const HEAD = 78;
const ROW = 46;

function ago(ms?: number) {
  if (!ms) return 'never';
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

/**
 * Every source wired into one shipment record. A cable is plugged into the fact it
 * supplies; it lights when a message travels along it, and hangs loose when the source is
 * not connected. Selecting a source shows what it last sent and lets you act on it.
 */
export function Switchboard() {
  const connectors = useCollab((s) => s.connectors);
  const setConnector = useCollab((s) => s.setConnector);
  const log = useShipment((s) => s.ulipLog);
  const nowH = useShipment((s) => s.nowH);
  const [sel, setSel] = useState<string>('fastag');
  const [pulse, setPulse] = useState<{ id: string; n: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(860);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const sync = (id: string) => {
    setSel(id);
    setConnector(id, { status: 'syncing' });
    setTimeout(() => {
      const c = useCollab.getState().connectors.find((x) => x.id === id);
      setConnector(id, { status: 'connected', lastSync: Date.now(), records: (c?.records ?? 0) + 3 + Math.floor(Math.random() * 9) });
      setPulse({ id, n: Date.now() });
    }, 1400);
  };

  const wide = w >= 680;
  const mid = Math.min(270, w - NODE * 2 - 150);
  const c0 = (w - mid) / 2;
  const leftY = (i: number) => 40 + i * ((H - 80) / Math.max(1, connectors.length - 1));
  const rightY = (i: number) => 62 + i * ((H - 124) / (ULIP.length - 1));
  const factY = (id: string) => HEAD + ROW / 2 + FACTS.findIndex((f) => f.id === id) * ROW;
  const latest = log[0];
  const records = connectors.reduce((a, c) => a + (factOf(c) === 'orders' ? (c.records ?? 0) : 0), 0);
  const carrier = connectors.find((c) => c.kind === 'Carrier');
  const last = (id: string) => log.find((e) => e.connector === id);
  const valueOf = (id: string) => {
    if (id === 'orders') return `${records} records`;
    if (id === 'jobs') return 'not wired yet';
    if (id === 'vessel') return carrier?.status === 'connected' ? `${carrier.records ?? 0} updates` : 'not connected';
    const e = last(id);
    return e ? (nowH - e.h < 1 / 60 ? 'just now' : `${formatDuration(nowH - e.h)} ago`) : 'listening';
  };

  /** Neighbouring cables bow differently, so they read as separate leads. */
  const cable = (x0: number, y0: number, x1: number, y1: number, k: number) => {
    const dx = (x1 - x0) * (0.5 + (k % 3) * 0.07);
    return `M${x0} ${y0}C${x0 + dx} ${y0 + 12},${x1 - dx} ${y1 + 12},${x1} ${y1}`;
  };
  const cables = [
    ...connectors.map((c, i) => ({ id: c.id, on: c.status === 'connected' || c.status === 'syncing', busy: c.status === 'syncing', d: cable(NODE, leftY(i), c0, factY(factOf(c)) + (factOf(c) === 'orders' ? (i - 2) * 3 : 0), i), from: [NODE, leftY(i)], dir: 1, n: pulse?.id === c.id ? pulse.n : 0 })),
    ...ULIP.map((u, i) => ({ id: u.id as string, on: true, busy: false, d: cable(w - NODE, rightY(i), c0 + mid, factY(u.id), i), from: [w - NODE, rightY(i)], dir: -1, n: latest?.connector === u.id ? latest.id : 0 })),
  ];

  const node = (id: string, title: string, sub: string, state: 'on' | 'busy' | 'off', y: number, side: 'left' | 'right') => (
    <button
      key={id}
      onClick={() => setSel(id)}
      aria-pressed={sel === id}
      className={clsx(
        'flex h-[46px] items-center gap-2.5 rounded-[6px] px-3 text-left transition-colors duration-150',
        wide && 'absolute -translate-y-1/2',
        sel === id ? 'bg-white text-ink' : 'bg-[#2a3330] text-white hover:bg-[#35403c]',
      )}
      style={wide ? { top: y, width: NODE, [side]: 0 } : undefined}
    >
      <span className={clsx('h-2 w-2 shrink-0 rounded-full', state === 'on' ? 'bg-[#35c877]' : state === 'busy' ? 'animate-pulse bg-[#ffb31f]' : 'shadow-[inset_0_0_0_1.5px_#8b9590]')} />
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-[13px] font-semibold">{title}</span>
        <span className={clsx('block truncate text-[12px]', sel === id ? 'text-muted' : 'text-white/65')}>{sub}</span>
      </span>
    </button>
  );

  return (
    <section className="overflow-hidden rounded-[8px] bg-[var(--graphite)] text-white" aria-label="Sources">
      <div className="grid grid-cols-[minmax(0,1fr)_340px] max-xl:grid-cols-1">
        <div className="min-w-0 px-6 pt-5 pb-6">
          <h2 className="plate-title text-[26px] leading-none">One record, {cables.filter((c) => c.on).length} live sources</h2>
          <p className="mt-2 text-[13px] text-white/75">Each cable ends at the fact it supplies. Select a source to see what it sends.</p>
          <div ref={box} className={clsx('mt-5', wide ? 'relative' : 'space-y-3')} style={wide ? { height: H } : undefined}>
            {wide && (
              <svg width={w} height={H} className="absolute inset-0" aria-hidden>
                {cables
                  .slice()
                  .sort((a, b) => Number(a.id === sel) - Number(b.id === sel))
                  .map((c) => {
                    const hot = c.id === sel;
                    const [x, y] = c.from;
                    const end = x + c.dir * 46;
                    return c.on ? (
                      <g key={c.id}>
                        <path d={c.d} fill="none" stroke="#0b0f0e" strokeWidth={7} transform="translate(0 3)" opacity={0.55} />
                        <motion.path d={c.d} fill="none" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1, stroke: hot ? '#ffffff' : '#66736d', strokeWidth: hot ? 4.5 : 3.5 }} transition={{ pathLength: { duration: 0.7, ease: [0.16, 1, 0.3, 1] }, default: { duration: 0.15 } }} />
                        {c.n > 0 && <motion.path key={c.n} d={c.d} pathLength={1} fill="none" stroke="#35c877" strokeWidth={5} strokeLinecap="round" strokeDasharray="0.14 2" initial={{ strokeDashoffset: 0.14 }} animate={{ strokeDashoffset: -1.02 }} transition={{ duration: 1.1, ease: 'easeInOut' }} />}
                      </g>
                    ) : (
                      <g key={c.id} stroke={hot ? '#fff' : '#66736d'}>
                        <path d={`M${x} ${y}C${x + c.dir * 22} ${y},${end} ${y + 2},${end} ${y + 12}`} fill="none" strokeWidth={3.5} />
                        <path d={`M${end} ${y + 11}v7M${end - 2.5} ${y + 18}v4M${end + 2.5} ${y + 18}v4`} strokeWidth={2.5} strokeLinecap="round" />
                      </g>
                    );
                  })}
              </svg>
            )}
            <div className={clsx(!wide && 'grid grid-cols-2 gap-2')}>
              {connectors.map((c, i) => node(c.id, c.name, c.status === 'connected' ? `synced ${ago(c.lastSync)}` : c.status === 'syncing' ? 'syncing' : c.status === 'proposed' ? 'designed, not built' : 'not connected', c.status === 'connected' ? 'on' : c.status === 'syncing' ? 'busy' : 'off', leftY(i), 'left'))}
              {ULIP.map((u, i) => node(u.id, nameOf(u.id), `${last(u.id) ? latencyOf(last(u.id)!) : u.latencyMs} ms`, 'on', rightY(i), 'right'))}
            </div>
            <div className={clsx('rounded-[8px] bg-[#e9ebe4] text-ink shadow-[0_24px_50px_-20px_#000]', wide && 'absolute top-0')} style={wide ? { left: c0, width: mid, height: HEAD + FACTS.length * ROW + 10 } : undefined}>
              <div className="px-4 pt-4" style={{ height: HEAD }}>
                <div className="plate-title text-[18px] leading-none">Shared record</div>
                <div className="num mt-1.5 text-[12px] text-muted">{FLAGSHIP}</div>
              </div>
              {FACTS.map((f) => {
                const src = cables.find((c) => c.id === sel);
                const mine = f.id === sel || connectors.some((c) => c.id === sel && factOf(c) === f.id);
                return (
                  <div key={f.id} className={clsx('flex flex-col justify-center border-t border-black/10 px-4 leading-tight transition-colors', mine && src && 'bg-white')} style={{ height: ROW }}>
                    <span className="text-[13px] font-semibold">{f.label}</span>
                    <span className="num text-[12px] text-muted">{valueOf(f.id)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="border-l border-white/10 bg-[#171d1b] max-xl:border-t max-xl:border-l-0">{sel in ULIP_BY_ID ? <FeedPanel id={sel as UlipId} /> : <SystemPanel c={connectors.find((c) => c.id === sel)!} onSync={() => sync(sel)} />}</div>
      </div>
    </section>
  );
}

const darkBtn = 'inline-flex h-9 items-center gap-2 rounded-[5px] bg-white px-3.5 text-[13px] font-semibold text-ink transition-colors hover:bg-[#dfe3da] active:translate-y-px disabled:opacity-50';

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-white/10 py-2.5 text-[13px]">
      <dt className="text-white/70">{k}</dt>
      <dd className="num text-right">{v}</dd>
    </div>
  );
}

function SystemPanel({ c, onSync }: { c: Connector; onSync: () => void }) {
  return (
    <div className="flex h-full flex-col px-6 py-5">
      <h3 className="text-[17px] font-semibold">{c.name}</h3>
      <p className="mt-1.5 text-[13px] leading-relaxed text-white/75">{BRINGS[factOf(c)]}</p>
      <dl className="mt-5">
        <Fact k="Type" v={c.kind} />
        <Fact k="Connects by" v={c.method} />
        <Fact k="Records" v={c.status === 'connected' || c.status === 'syncing' ? String(c.records ?? 0) : 'none'} />
        <Fact k="Last synced" v={c.status === 'syncing' ? 'now' : ago(c.lastSync)} />
      </dl>
      <div className="mt-5">
        {c.status === 'proposed' ? (
          <a href={c.doc} target="_blank" rel="noreferrer" className={darkBtn}>
            <FileText size={14} /> Read the plan
          </a>
        ) : c.id === 'csv' ? (
          <a href="#import" className={darkBtn}>
            <Upload size={14} /> Import a file
          </a>
        ) : (
          <button onClick={onSync} disabled={c.status === 'syncing'} className={darkBtn}>
            {c.status === 'available' ? <Plug size={14} /> : <RefreshCw size={14} className={c.status === 'syncing' ? 'animate-spin' : undefined} />}
            {c.status === 'available' ? 'Connect to sandbox' : c.status === 'syncing' ? 'Syncing' : 'Sync now'}
          </button>
        )}
      </div>
      <p className="mt-auto pt-6 text-[12px] leading-relaxed text-white/65">{c.status === 'proposed' ? 'Designed but not built. It is shown so partners can see where it will plug in.' : 'Sandbox data in this demo. In production, credentials stay on the server.'}</p>
    </div>
  );
}

function FeedPanel({ id }: { id: UlipId }) {
  const c = ULIP_BY_ID[id];
  const log = useShipment((s) => s.ulipLog);
  const push = useShipment((s) => s.pushUlip);
  const turn = useRef(0);
  const events = log.filter((e) => e.connector === id);
  const e = events[0];
  const days = uptimeDays(id);
  const avg = days.reduce((a, b) => a + b, 0) / days.length;
  const body = e && {
    id: `evt_${e.id.toString(36).padStart(6, '0')}`,
    type: EVENT_TYPE[id],
    shipment: shipmentOf(e.text),
    latency_ms: latencyOf(e),
    received_at: hourToDate(e.h).toISOString().replace(/\.\d+Z$/, 'Z'),
    message: e.text,
  };
  return (
    <div className="flex h-full flex-col px-6 py-5">
      <h3 className="text-[17px] font-semibold">{nameOf(id)}</h3>
      <p className="mt-1.5 text-[13px] leading-relaxed text-white/75">
        {c.feeds.replace(' → ', ' give ').replaceAll(' · ', ', ')}. Run by {c.system.replace(' · ', ', ')}.
      </p>
      <div className="mt-5 flex items-baseline justify-between text-[13px]">
        <span className="text-white/70">Up for the last 30 days</span>
        <span className="num">{avg.toFixed(2)}%</span>
      </div>
      <div className="mt-2 flex h-7 items-end gap-[2px]" role="img" aria-label={`Uptime ${avg.toFixed(2)}% over 30 days`}>
        {days.map((u, i) => (
          <span key={i} title={`${30 - i} days ago: ${u.toFixed(2)}%`} className="flex-1 rounded-[1px]" style={{ height: u >= 100 ? '100%' : u >= 99.9 ? '78%' : '48%', background: u >= 99.9 ? '#21A07A' : '#ffb31f' }} />
        ))}
      </div>
      <div className="mt-5 flex items-baseline justify-between text-[13px]">
        <span className="text-white/70">Last message</span>
        <span className="num text-white/70">{events.length ? `${events.length} held` : ''}</span>
      </div>
      <pre className="num mt-2 min-h-[164px] rounded-[6px] bg-[#0d1110] p-3.5 text-[12px] leading-[1.6] whitespace-pre-wrap text-[#cfd6d1]" aria-live="polite">
        {body
          ? Object.entries(body).map(([k, v]) => (
              <div key={k}>
                <span className="text-[#9db2f8]">{k}</span> {typeof v === 'number' ? <span className="text-[#f0b65c]">{v}</span> : v}
              </div>
            ))
          : 'Listening. The next message appears here.'}
      </pre>
      <div className="mt-4 flex items-center gap-3">
        <button onClick={() => push(id, c.messages[turn.current++ % c.messages.length])} className={darkBtn}>
          <Send size={14} /> Send a test message
        </button>
      </div>
      <p className="mt-auto pt-5 text-[12px] leading-relaxed text-white/65">Simulated ULIP feed. Messages are signed, and retried until the record confirms them.</p>
    </div>
  );
}
