import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp, Bot, ChevronRight, FileText, Landmark, Layers, MapPin, Paperclip, Radio, Satellite, Search, Smartphone, TriangleAlert, Truck, X } from 'lucide-react';

import { SatelliteMap } from '@/components/comms/SatelliteMap';
import { docState } from '@/components/dash/docState';
import { DashPage } from '@/components/dash/kit';
import { usePortfolio } from '@/components/dash/usePortfolio';
import { Barcode } from '@/components/documents/Sheet';
import { LampDot, type LampState } from '@/components/panel/RoutePanel';
import type { StageView } from '@/components/stage/RouteStage';
import { STATION_BY_ID, type StationId } from '@/components/stage/layout';
import { MiniStage } from '@/components/stage/MiniStage';
import { CHANNEL_BY_ID, CHANNELS, type ChannelId, type ChatMessage, type MsgChip } from '@/data/comms';
import { FLEET } from '@/data/fleet';
import { FLAGSHIP, ROLES, type DocMeta, type Role, type ShipmentId, type UlipId } from '@/data/shipment';
import { formatDay, formatDuration, formatStamp, formatTime } from '@/lib/format';
import type { Tone } from '@/lib/palette';
import type { ViewId } from '@/lib/routes';
import { cargoAt, milestoneStatuses } from '@/lib/schedule';
import { partyOf, ULIP_BY_ID, unreadCount, useScheduleFor, useShipment } from '@/store/shipment';

type Show = 'all' | 'docs' | 'alerts' | 'road';

const LAMP: Record<Tone, LampState> = { emerald: 'green', crimson: 'red', amber: 'amber', cobalt: 'white', sky: 'white', violet: 'green', slate: 'off' } as Record<Tone, LampState>;

export default function CommsPage() {
  // Picking a milestone in the thread turns the route model to the place it happened.
  const channel = useShipment((s) => s.channel);
  const [shown, setShown] = useState<{ channel: ChannelId; view: StageView }>({ channel, view: 'box' });
  // Another conversation starts back at the box.
  const view = shown.channel === channel ? shown.view : 'box';
  const setView = (v: StageView) => setShown({ channel, view: v });
  return (
    <DashPage view="comms" fill subtitle="One conversation per shipment, with the papers, the place and the people beside it.">
      <div className="glass grid min-h-0 flex-1 grid-cols-[272px_minmax(0,1fr)_352px] overflow-hidden rounded-[8px] max-xl:grid-cols-[240px_minmax(0,1fr)] max-lg:grid-cols-1">
        <Channels />
        <Thread onPlace={setView} />
        <Scene view={view} onView={setView} />
      </div>
    </DashPage>
  );
}

/* --- Conversations -------------------------------------------------------------------------- */

function laneOf(id: ChannelId) {
  const s = CHANNEL_BY_ID[id].shipment;
  return s ? `${FLEET[s].origin} to ${FLEET[s].destination}` : 'Customs desk';
}

function Channels() {
  const channel = useShipment((s) => s.channel);
  const setChannel = useShipment((s) => s.setChannel);
  const messages = useShipment((s) => s.messages);
  const readUpTo = useShipment((s) => s.readUpTo);
  const rows = usePortfolio();
  return (
    <nav className="scroll-quiet min-h-0 overflow-y-auto border-r border-[var(--color-hairline)] max-lg:hidden" aria-label="Conversations">
      <ul>
        {CHANNELS.map((c) => {
          const last = [...messages].reverse().find((m) => m.channel === c.id);
          const n = unreadCount({ messages, readUpTo }, c.id);
          const on = channel === c.id;
          const row = rows.find((r) => r.id === c.shipment);
          return (
            <li key={c.id} className="border-b border-[var(--color-hairline)]">
              <button onClick={() => setChannel(c.id)} aria-current={on ? 'true' : undefined} className={clsx('block w-full px-4 py-3.5 text-left transition-colors', on ? 'bg-white' : 'hover:bg-white/60')}>
                <span className="flex items-center gap-2">
                  {row ? <LampDot state={LAMP[row.status.tone]} blink={row.status.alert} /> : <Landmark size={13} className="text-muted" />}
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{laneOf(c.id)}</span>
                  {last && <span className="num text-[11.5px] text-subtle">{formatTime(last.h)}</span>}
                </span>
                <span className="mt-0.5 block truncate text-[12px] text-subtle">{row ? <span className="num">{row.id}</span> : 'Orders and clearances from ICEGATE'}</span>
                {last && (
                  <span className="mt-1.5 flex items-start gap-2">
                    <span className={clsx('line-clamp-2 min-w-0 flex-1 text-[12.5px] leading-snug', n ? 'text-ink' : 'text-muted')}>
                      {authorName(last)}: {last.text}
                    </span>
                    {n > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-[var(--lever)] px-1.5 text-[11px] font-semibold text-white">{n}</span>}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* --- Authors -------------------------------------------------------------------------------- */

function authorName(m: Pick<ChatMessage, 'author' | 'shipment'>): string {
  if (m.author === 'ai') return 'Co-Pilot';
  if (m.author === 'system') return 'One Shipment';
  if (m.author in ROLES) return partyOf(useShipment.getState().assignments, m.shipment ?? FLAGSHIP, m.author as Role).person.split(' ')[0];
  return ULIP_BY_ID[m.author as UlipId]?.name ?? 'System';
}

function Avatar({ role, shipment, size = 32 }: { role: Role; shipment: ShipmentId; size?: number }) {
  const p = useShipment((s) => partyOf(s.assignments, shipment, role));
  return (
    <span className="grid shrink-0 place-items-center rounded-full bg-[var(--graphite)] font-semibold text-white" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden>
      {p.initials}
    </span>
  );
}

/** The document a chip points at, if it names one on the record. */
function docOf(chip: MsgChip, shipment: ShipmentId | null): DocMeta | undefined {
  if (!shipment || (chip.kind !== 'doc' && chip.kind !== 'hash')) return undefined;
  return FLEET[shipment].documents.find((d) => chip.label.includes(d.ref) || d.ref.startsWith(chip.label) || chip.label.includes(d.ref.split(' · ')[0]));
}

/** Which station on the route model a flagship milestone belongs to. */
function placeOf(label: string): StationId | null {
  if (/chakan|stuffed|e-seal|factory/i.test(label)) return 'chakan';
  if (/suez|red sea|cape/i.test(label)) return 'suez';
  if (/rotterdam|discharg/i.test(label)) return 'rotterdam';
  if (/duisburg|deliver/i.test(label)) return 'duisburg';
  if (/gate|leo|vgm|jnpt|board|load|booking|custom|examin|mismatch/i.test(label)) return 'jnpt';
  return null;
}

/* --- Thread --------------------------------------------------------------------------------- */

const SHOW: [Show, string][] = [
  ['all', 'Everything'],
  ['docs', 'Documents'],
  ['alerts', 'Problems'],
  ['road', 'From the driver'],
];

function Thread({ onPlace }: { onPlace: (v: StageView) => void }) {
  const channel = useShipment((s) => s.channel);
  const setChannel = useShipment((s) => s.setChannel);
  const all = useShipment((s) => s.messages);
  const typing = useShipment((s) => s.typing);
  const markRead = useShipment((s) => s.markRead);
  const escalate = useShipment((s) => s.escalate);
  const nowH = useShipment((s) => s.nowH);
  const [show, setShow] = useState<Show>('all');
  const [query, setQuery] = useState<string | null>(null);
  const c = CHANNEL_BY_ID[channel];
  const inRoom = useMemo(() => all.filter((m) => m.channel === channel), [all, channel]);
  const messages = inRoom.filter((m) => {
    if (show === 'docs' && !m.chips?.some((x) => x.kind === 'doc' || x.kind === 'hash')) return false;
    if (show === 'alerts' && !m.chips?.some((x) => x.kind === 'alert')) return false;
    if (show === 'road' && m.via !== 'driver-app') return false;
    const q = query?.trim().toLowerCase();
    return !q || m.text.toLowerCase().includes(q) || !!m.chips?.some((x) => x.label.toLowerCase().includes(q));
  });
  const scroller = useRef<HTMLDivElement>(null);

  // Reading the channel marks it read, including messages that arrive while it is open.
  useEffect(() => markRead(channel), [channel, inRoom.length, markRead]);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'auto' });
  }, [inRoom.length, channel, typing, show]);

  const today = formatDay(nowH);
  const yesterday = formatDay(nowH - 24);

  return (
    <section className="flex min-h-0 min-w-0 flex-col" aria-label={`${laneOf(channel)} conversation`}>
      <header className="flex flex-wrap items-center gap-3 border-b border-[var(--color-hairline)] px-5 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="plate-title truncate text-[22px] leading-none text-ink max-lg:sr-only">{laneOf(channel)}</h2>
          <select value={channel} onChange={(e) => setChannel(e.target.value as ChannelId)} aria-label="Conversation" className="field lg:hidden">
            {CHANNELS.map((x) => (
              <option key={x.id} value={x.id}>
                {laneOf(x.id)}
              </option>
            ))}
          </select>
          <p className="mt-1 truncate text-[12.5px] text-muted">{c.topic.replaceAll(' · ', ', ').replaceAll(' → ', ' to ')}</p>
        </div>
        {query === null ? (
          <button onClick={() => setQuery('')} className="grid h-9 w-9 place-items-center rounded-[5px] text-muted hover:bg-black/5 hover:text-ink" aria-label="Search this conversation">
            <Search size={16} />
          </button>
        ) : (
          <label className="field flex !w-[210px] items-center gap-2">
            <Search size={14} className="shrink-0 text-subtle" />
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a message" aria-label="Find a message" className="min-w-0 flex-1 bg-transparent outline-none" />
            <button onClick={() => setQuery(null)} aria-label="Close search" className="text-subtle hover:text-ink">
              <X size={14} />
            </button>
          </label>
        )}
        <button onClick={escalate} className="key-btn !h-9" title="Raise it with whoever holds the next move, with a 2-hour response time">
          <TriangleAlert size={14} /> Escalate
        </button>
      </header>
      <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] border-b border-[var(--color-hairline)] px-4 py-2" role="radiogroup" aria-label="Show">
        {SHOW.map(([id, l]) => (
          <button key={id} role="radio" aria-checked={show === id} onClick={() => setShow(id)} className={clsx('h-8 shrink-0 rounded-[5px] px-3 text-[12.5px] font-semibold transition-colors', show === id ? 'bg-[var(--graphite)] text-white' : 'text-muted hover:bg-black/5 hover:text-ink')}>
            {l}
          </button>
        ))}
      </div>

      <div ref={scroller} className="scroll-quiet min-h-0 flex-1 overflow-y-auto bg-[#eef0ea] px-5 pt-2 pb-5 max-lg:min-h-[320px]">
        {messages.map((m, i) => {
          const day = formatDay(m.h);
          const prev = messages[i - 1];
          const newDay = !prev || formatDay(prev.h) !== day;
          const grouped = !newDay && prev.author === m.author && m.h - prev.h < 0.5 && !m.mine === !prev.mine;
          return (
            <div key={m.id}>
              {newDay && <p className="pt-5 pb-1 text-center text-[12px] text-subtle">{day === today ? 'Today' : day === yesterday ? 'Yesterday' : day}</p>}
              <Message m={m} grouped={grouped} onPlace={onPlace} />
            </div>
          );
        })}
        {messages.length === 0 && <p className="py-16 text-center text-[13.5px] text-muted">{query ? 'No message matches that.' : 'Nothing of that kind in this conversation yet.'}</p>}
        <AnimatePresence>
          {typing && typing.channel === channel && (
            <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 flex items-center gap-2 pl-[44px] text-[12.5px] text-muted">
              <span className="flex gap-1">
                {[0, 1, 2].map((d) => (
                  <motion.span key={d} className="h-1.5 w-1.5 rounded-full bg-[#7d8782]" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15 }} />
                ))}
              </span>
              {authorName({ author: typing.author, shipment: typing.shipment })} is writing
            </motion.p>
          )}
        </AnimatePresence>
      </div>
      <Composer />
    </section>
  );
}

function Message({ m, grouped, onPlace }: { m: ChatMessage; grouped: boolean; onPlace: (v: StageView) => void }) {
  const assignments = useShipment((s) => s.assignments);
  const role = m.author in ROLES ? (m.author as Role) : null;
  const party = role ? partyOf(assignments, m.shipment ?? FLAGSHIP, role) : null;
  const machine = !role;
  const mine = !!m.mine;
  return (
    <motion.article initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }} className={clsx('flex gap-3', grouped ? 'mt-1.5' : 'mt-4', mine && 'flex-row-reverse')}>
      <div className="w-8 shrink-0">
        {!grouped &&
          (role ? (
            <Avatar role={role} shipment={m.shipment ?? FLAGSHIP} />
          ) : (
            <span className="grid h-8 w-8 place-items-center rounded-[7px] bg-white text-ink shadow-[inset_0_0_0_1px_rgb(28_35_33/0.25)]" aria-hidden>
              {m.author === 'ai' ? <Bot size={16} /> : m.author === 'system' ? <Layers size={15} /> : <Radio size={15} />}
            </span>
          ))}
      </div>
      <div className={clsx('flex max-w-[min(78%,620px)] min-w-0 flex-col', mine ? 'items-end' : 'items-start')}>
        {!grouped && (
          <p className={clsx('mb-1 flex flex-wrap items-baseline gap-x-2 text-[12px] text-subtle', mine && 'flex-row-reverse')}>
            <span className="text-[13px] font-semibold text-ink">{mine ? 'You' : (party?.person ?? authorName(m))}</span>
            <span>{role ? ROLES[role].label : m.author === 'ai' ? 'Automated check' : m.author === 'system' ? 'Record' : 'Government feed'}</span>
            {m.via === 'driver-app' && (
              <span className="inline-flex items-center gap-1">
                <Smartphone size={11} /> from the cab
              </span>
            )}
            {m.simulated && <span className="ml-1.5 rounded-sm bg-[var(--hud-raised)] px-1.5 text-[10px] font-semibold text-muted">Simulated reply</span>}
            <span className="num">{formatTime(m.h)}</span>
          </p>
        )}
        <div
          className={clsx(
            'px-4 py-2.5 text-[13.5px] leading-relaxed',
            mine ? 'rounded-[12px] rounded-tr-[3px] bg-[var(--graphite)] text-white' : machine ? 'rounded-[6px] bg-transparent text-ink shadow-[inset_0_0_0_1px_rgb(28_35_33/0.2)]' : 'rounded-[12px] rounded-tl-[3px] bg-white text-ink shadow-[0_1px_2px_rgb(28_35_33/0.12)]',
          )}
        >
          {m.text}
        </div>
        {!!m.chips?.length && (
          <div className={clsx('mt-2 flex flex-wrap gap-2', mine && 'justify-end')}>
            {m.chips.map((c, i) => (
              <Evidence key={i} chip={c} shipment={m.shipment} onPlace={onPlace} />
            ))}
          </div>
        )}
      </div>
    </motion.article>
  );
}

/** What a message carries: a paper, a place on the route, money, or a warning. Each opens its source. */
function Evidence({ chip, shipment, onPlace, onRemove }: { chip: MsgChip; shipment: ShipmentId | null; onPlace?: (v: StageView) => void; onRemove?: () => void }) {
  const setView = useShipment((s) => s.setView);
  const select = useShipment((s) => s.selectShipment);
  const role = useShipment((s) => s.role);
  const doc = docOf(chip, shipment);
  const place = shipment === FLAGSHIP && chip.kind !== 'escrow' ? placeOf(chip.label) : null;
  const open = (v: ViewId) => {
    if (shipment) select(shipment);
    setView(v);
  };
  if (doc || chip.kind === 'doc' || chip.kind === 'hash') {
    const locked = doc && doc.access[role] === 'none';
    return (
      <span className="relative">
        <button onClick={() => !onRemove && open('documents')} className="sheet flex w-[236px] items-center gap-3 px-3.5 py-3 text-left text-[#23282a] !shadow-[0_1px_2px_rgb(28_35_33/0.3),0_12px_22px_-14px_rgb(28_35_33/0.7)] transition-transform duration-150 hover:-translate-y-0.5">
          <FileText size={18} className="shrink-0 text-[#5b6264]" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] font-semibold">{doc?.name ?? (chip.kind === 'hash' ? 'Sealed record' : 'Document')}</span>
            <span className="num mt-0.5 block truncate text-[11px] text-[#5b6264]">{locked ? 'Closed to your seat' : (doc?.ref ?? chip.label)}</span>
          </span>
          <span className="w-9 overflow-hidden">
            <Barcode value={(doc?.ref ?? chip.label).slice(0, 8)} width={36} height={20} />
          </span>
        </button>
        {onRemove && (
          <button onClick={onRemove} aria-label={`Remove ${doc?.name ?? chip.label}`} className="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full bg-[var(--graphite)] text-white">
            <X size={12} />
          </button>
        )}
      </span>
    );
  }
  const alertDoc = chip.kind === 'alert' && /mismatch|rms|examination|hold/i.test(chip.label);
  return (
    <button
      onClick={() => (place && onPlace && !alertDoc ? onPlace(place) : open(chip.kind === 'escrow' ? 'financials' : alertDoc ? 'documents' : 'tower'))}
      title={place && !alertDoc ? `Show ${STATION_BY_ID[place].name} on the route model` : undefined}
      className={clsx('flex h-9 items-center gap-2 rounded-[6px] px-3 text-[12.5px] font-semibold transition-colors', chip.tone === 'crimson' ? 'bg-[#f7ddd9] text-[#8c1d14] hover:bg-[#f3cfc9]' : 'bg-white text-ink shadow-[inset_0_0_0_1px_rgb(28_35_33/0.16)] hover:bg-[#fbfbf8]')}
    >
      <LampDot state={LAMP[chip.tone] ?? 'white'} />
      {chip.label.replace(' · ', ', ')}
      {place && !alertDoc ? <MapPin size={13} className="text-subtle" /> : <ChevronRight size={13} className="opacity-60" />}
    </button>
  );
}

/* --- Composer -------------------------------------------------------------------------------- */

function Composer() {
  const role = useShipment((s) => s.role);
  const post = useShipment((s) => s.postMessage);
  const shipment = useShipment((s) => CHANNEL_BY_ID[s.channel].shipment ?? s.selected);
  const driver = useShipment((s) => partyOf(s.assignments, CHANNEL_BY_ID[s.channel].shipment ?? s.selected, 'transporter').person);
  const [text, setText] = useState('');
  const [attached, setAttached] = useState<MsgChip[]>([]);
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const papers = FLEET[shipment].documents.filter((d) => d.access[role] !== 'none');

  const send = (t = text) => {
    if (!t.trim() && !attached.length) return;
    post(t.trim() || 'Attached for reference.', { chips: attached.length ? attached : undefined });
    setText('');
    setAttached([]);
    ref.current?.focus();
  };
  const attach = (d: DocMeta) => {
    const chip: MsgChip = { kind: 'doc', label: `${d.name} · ${d.ref}`, tone: 'cobalt' };
    setAttached((a) => (a.some((x) => x.label === chip.label) ? a : [...a, chip]));
    setMenu(false);
    ref.current?.focus();
  };
  const quick = {
    position: () => post(`@${driver} can you share your position and ETA to the gate?`, { intent: 'ping-driver' }),
    customs: () => post(`Escalating to the CHA: please prioritise customs on ${shipment}.`, { intent: 'escalate-cha', chips: [{ kind: 'alert', label: 'Escalated to CHA · SLA 2h', tone: 'amber' }] }),
    arrival: () => send("What's the ETA?"),
    papers: () => send('Are the documents reconciled?'),
  };
  const labels: Record<keyof typeof quick, string> = { position: `Ask ${driver.split(' ')[0]} for a position`, customs: 'Ask customs to prioritise', arrival: 'When does it arrive?', papers: 'Do the papers agree?' };
  return (
    <div className="border-t border-[var(--color-hairline)] px-5 pt-3 pb-4">
      <div className="mb-2.5 flex flex-wrap gap-2">
        {(Object.keys(labels) as (keyof typeof quick)[]).map((k) => (
          <button key={k} onClick={() => quick[k]()} className="h-8 shrink-0 rounded-full px-3 text-[12.5px] text-ink shadow-[inset_0_0_0_1px_rgb(28_35_33/0.2)] transition-colors hover:bg-white">
            {labels[k]}
          </button>
        ))}
      </div>
      {attached.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-3 pt-2">
          {attached.map((c) => (
            <Evidence key={c.label} chip={c} shipment={shipment} onRemove={() => setAttached((a) => a.filter((x) => x.label !== c.label))} />
          ))}
        </div>
      )}
      <div className="relative flex items-end gap-2 rounded-[8px] bg-white p-1.5 shadow-[inset_0_0_0_1px_rgb(28_35_33/0.25)] focus-within:shadow-[inset_0_0_0_2px_var(--graphite)]">
        <button onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-label="Attach a document" className="grid h-9 w-9 shrink-0 place-items-center rounded-[5px] text-muted hover:bg-black/5 hover:text-ink">
          <Paperclip size={17} />
        </button>
        <textarea
          ref={ref}
          value={text}
          rows={1}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setMenu(false);
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={`Write to everyone on this shipment, as ${ROLES[role].label.toLowerCase()}`}
          aria-label="Message"
          className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-1 py-[7px] text-[13.5px] leading-snug text-ink outline-none placeholder:text-subtle"
        />
        <button onClick={() => send()} disabled={!text.trim() && !attached.length} className="grid h-9 w-9 shrink-0 place-items-center rounded-[6px] bg-[var(--lever)] text-white transition-colors hover:brightness-110 disabled:bg-[#c9cdc6] disabled:text-[#6a726d]" aria-label="Send message">
          <ArrowUp size={17} strokeWidth={2.4} />
        </button>
        <AnimatePresence>
          {menu && (
            <motion.ul initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} transition={{ duration: 0.15 }} className="absolute bottom-[calc(100%+8px)] left-0 z-20 w-[320px] overflow-hidden rounded-[8px] bg-white py-1 shadow-[0_20px_50px_-16px_rgb(28_35_33/0.55),0_0_0_1px_rgb(28_35_33/0.12)]" aria-label="Documents you can attach">
              {papers.map((d) => (
                <li key={d.id}>
                  <button onClick={() => attach(d)} className="flex w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-[#f1f2ee]">
                    <FileText size={15} className="text-subtle" />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{d.name}</span>
                    <span className="num text-[11.5px] text-subtle">{d.ref.split(' · ')[0].slice(-14)}</span>
                  </button>
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* --- The shipment beside the talk ------------------------------------------------------------ */

const WHERE = { road: 'On the road', rail: 'On the train', sea: 'At sea', air: 'In the air' } as const;

function Scene({ view, onView }: { view: StageView; onView: (v: StageView) => void }) {
  const channel = useShipment((s) => s.channel);
  const selected = useShipment((s) => s.selected);
  const id: ShipmentId = CHANNEL_BY_ID[channel].shipment ?? selected;
  const row = usePortfolio().find((r) => r.id === id)!;
  const def = FLEET[id];
  const state = useShipment();
  const schedule = useScheduleFor(id);
  const statuses = milestoneStatuses(schedule, state.nowH, state.nowH);
  const c = cargoAt(schedule, state.nowH);
  const [map, setMap] = useState(false);
  const [wide, setWide] = useState(() => window.innerWidth >= 1280);
  useEffect(() => {
    const on = () => setWide(window.innerWidth >= 1280);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  if (!wide) return null;
  // Asking for a place always means the model, even while the satellite view is up.
  const model = id === FLAGSHIP && (!map || view !== 'box');
  const satellite = <SatelliteMap schedule={schedule} nowH={state.nowH} label={`${row.origin} to ${row.destination} by satellite`} aspect={352 / 250} />;
  const next = schedule.milestones.find((m) => statuses[m.id] !== 'done');
  return (
    <aside className="scroll-quiet min-h-0 overflow-y-auto border-l border-[var(--color-hairline)]" aria-label="The shipment now">
      <div className="relative h-[250px] overflow-hidden bg-[#cfd3cb]">
        {model ? <MiniStage view={view} onPick={onView} fallback={satellite} /> : satellite}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pt-12 pb-3 text-white">
          <div className="text-[14px] font-semibold">{model && view !== 'box' && view !== 'route' ? STATION_BY_ID[view].name : row.progress >= 1 ? 'Delivered' : c.moving ? WHERE[c.leg.mode] : 'Standing'}</div>
          <div className="num text-[12px] text-white/85">
            {Math.abs(c.lat).toFixed(2)}° {c.lat >= 0 ? 'N' : 'S'}, {Math.abs(c.lon).toFixed(2)}° {c.lon >= 0 ? 'E' : 'W'}
          </div>
        </div>
        {id === FLAGSHIP && (
          <div className="absolute top-3 right-3 flex gap-1.5">
            {view !== 'box' && model && (
              <button onClick={() => onView('box')} className="flex h-8 items-center gap-1.5 rounded-[5px] bg-white/92 px-2.5 text-[12px] font-semibold text-ink hover:bg-white">
                <Truck size={13} /> Back to the box
              </button>
            )}
            <button
              onClick={() => {
                setMap(model);
                onView('box');
              }}
              className="flex h-8 items-center gap-1.5 rounded-[5px] bg-white/92 px-2.5 text-[12px] font-semibold text-ink hover:bg-white"
            >
              {model ? <Satellite size={13} /> : <Layers size={13} />} {model ? 'Satellite' : 'Model'}
            </button>
          </div>
        )}
      </div>

      <div className="px-5 py-4">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
          <LampDot state={LAMP[row.status.tone]} blink={row.status.alert} /> {row.status.label}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-[12.5px]">
          <div>
            <dt className="text-subtle">Arrives {def.destination}</dt>
            <dd className="num mt-0.5 text-[13.5px] font-semibold text-ink">{formatStamp(schedule.deliveredH, def.destTz).slice(4, 16)}</dd>
          </div>
          <div>
            <dt className="text-subtle">Time left</dt>
            <dd className="num mt-0.5 text-[13.5px] font-semibold text-ink">{formatDuration(Math.max(0, schedule.deliveredH - state.nowH))}</dd>
          </div>
        </dl>
      </div>

      <div className="border-t border-[var(--color-hairline)] px-5 py-4">
        <h3 className="text-[13.5px] font-semibold text-ink">Next move</h3>
        <div className="mt-2.5 flex items-start gap-3">
          <Avatar role={row.baton.role} shipment={id} size={36} />
          <div className="min-w-0 text-[12.5px] leading-snug">
            <div className="text-[13px] font-semibold text-ink">{row.baton.person}</div>
            <div className="text-muted">{row.baton.task}</div>
            {next && <div className="num mt-1 text-[12px] text-subtle">due {formatStamp(next.plannedH).slice(4, 16)}</div>}
          </div>
        </div>
      </div>

      <div className="border-t border-[var(--color-hairline)] px-5 py-4">
        <div className="flex items-baseline justify-between">
          <h3 className="text-[13.5px] font-semibold text-ink">Papers</h3>
          <button
            onClick={() => {
              state.selectShipment(id);
              state.setView('documents');
            }}
            className="text-[12.5px] font-semibold text-ink underline decoration-black/25 underline-offset-2 hover:decoration-black"
          >
            Open all
          </button>
        </div>
        <ul className="mt-1.5">
          {def.documents.map((d) => {
            const st = docState(id, d, state, statuses);
            return (
              <li key={d.id} className="flex items-center gap-2.5 py-1.5 text-[12.5px]">
                <LampDot state={LAMP[st.tone] ?? 'off'} blink={st.pulse} />
                <span className="min-w-0 flex-1 truncate text-ink">{d.name}</span>
                <span className="text-[12px] text-subtle">{st.label.split(' · ')[0]}</span>
              </li>
            );
          })}
        </ul>
      </div>
      {id === FLAGSHIP && state.actuals.gateIn === undefined && (
        <div className="border-t border-[var(--color-hairline)] px-5 py-4">
          <button
            onClick={() => {
              state.setView('tower');
              state.setPhone(true);
            }}
            className="key-btn w-full"
          >
            <Smartphone size={14} /> See what the driver sees
          </button>
        </div>
      )}
    </aside>
  );
}
