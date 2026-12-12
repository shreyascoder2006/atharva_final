import { useEffect, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, Check, EyeOff, Minus, Truck } from 'lucide-react';

import { ParallelCoords, type Brushes } from '@/components/command/Charts';
import { Box, Sheet, Signature } from '@/components/documents/Sheet';
import { SeatBadge } from '@/components/panel/kit';
import { FLEET } from '@/data/fleet';
import { FLAGSHIP, ROLES, type Role } from '@/data/shipment';
import { formatMoney } from '@/lib/money';
import { PERSONAS, type PersonaId } from '@/store/collab';

const EASE = [0.16, 1, 0.3, 1] as const;
const WRAP = 'mx-auto max-w-[1320px] px-8 max-md:px-4';

function Head({ id, title, body }: { id: string; title: string; body: string }) {
  return (
    <div id={id} className="grid scroll-mt-24 grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-end gap-x-14 gap-y-5 max-lg:grid-cols-1">
      <h2 className="plate-title text-[clamp(36px,4.6vw,68px)] text-balance text-ink">{title}</h2>
      <p className="text-[16px] leading-relaxed text-pretty text-[var(--color-ink-2)]">{body}</p>
    </div>
  );
}

/* --- Problem: the same parties, wired two ways --------------------------------------------- */

const NODES = [
  { label: 'Exporter', x: 500, y: 60 },
  { label: 'Forwarder', x: 830, y: 130 },
  { label: 'Shipping line', x: 900, y: 320 },
  { label: 'Buyer’s bank', x: 770, y: 500 },
  { label: 'Customs broker', x: 500, y: 560 },
  { label: 'Transporter', x: 230, y: 500 },
  { label: 'Driver', x: 100, y: 320 },
  { label: 'Your bank', x: 170, y: 130 },
];
const CABLE = ['#d9a441', '#c9502e', '#6f8fd8', '#8f9a94', '#4fa27c', '#b59bd0'];
const PAIRS = NODES.flatMap((_, i) => NODES.slice(i + 1).map((__, k) => [i, i + 1 + k] as const)).filter(([a, b]) => (a * 7 + b * 3) % 4 !== 0);
const HUB = { x: 500, y: 310 };

function tangled(i: number) {
  const [a, b] = PAIRS[i];
  const p = NODES[a];
  const q = NODES[b];
  const bend = ((i * 53) % 120) - 60;
  const mx = (p.x + q.x) / 2 + (HUB.x - (p.x + q.x) / 2) * 0.35;
  const my = (p.y + q.y) / 2 + (HUB.y - (p.y + q.y) / 2) * 0.35;
  return `M${p.x} ${p.y}C${mx + bend} ${my - bend} ${mx - bend} ${my + bend + 24} ${q.x} ${q.y}`;
}
/** The same curve, pulled straight into the record. */
function straight(i: number) {
  const p = NODES[i % NODES.length];
  const dx = HUB.x - p.x;
  const dy = HUB.y - p.y;
  return `M${p.x} ${p.y}C${p.x + dx * 0.4} ${p.y + dy * 0.4 + 10} ${p.x + dx * 0.7} ${p.y + dy * 0.7 + 10} ${HUB.x} ${HUB.y}`;
}

const TODAY = [
  ['Everyone asks everyone', 'Status lives in inboxes and chat groups, so the exporter becomes the switchboard.'],
  ['Mistakes surface at customs', 'A 450 kg gap between invoice and packing list is found at the port, not at the desk.'],
  ['Payment waits for paper', 'Proof arrives by courier, days after the work is done.'],
];
const JOINED = [
  ['Everyone reads one record', 'A change is seen by each party it concerns, the moment it is made.'],
  ['Papers are checked before filing', 'Invoice, packing list and bill of lading are compared field by field, with the reason shown.'],
  ['Proof releases payment', 'A gate photo or a customs order pays whoever did the work.'],
];

export function Problem() {
  const [joined, setJoined] = useState(false);
  return (
    <section className={clsx(WRAP, 'py-32 max-md:py-20')}>
      <Head id="problem" title="One container, eight companies, no shared truth" body="Each party keeps its own copy of the facts in email, WhatsApp, PDFs and portals. When one copy is wrong, nobody finds out until the box is standing still." />
      <div className="mt-14 grid grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] overflow-hidden rounded-[10px] bg-[var(--graphite)] text-white max-lg:grid-cols-1">
        <div className="relative">
          <svg viewBox="0 0 1000 620" className="block w-full" role="img" aria-label={joined ? 'Every party connected to one shared record' : 'Every party connected to every other party'}>
            {PAIRS.map((_, i) => (
              <g key={i}>
                <motion.path initial={false} animate={{ d: joined ? straight(i) : tangled(i), opacity: joined ? 0 : 0.5 }} transition={{ duration: 0.8, ease: EASE }} fill="none" stroke="#080c0b" strokeWidth={7} transform="translate(0 5)" />
                <motion.path
                  initial={false}
                  animate={{ d: joined ? straight(i) : tangled(i), stroke: joined ? '#dfe4de' : CABLE[i % CABLE.length], opacity: joined && i >= NODES.length ? 0 : 1 }}
                  transition={{ duration: 0.8, ease: EASE, delay: (i % 7) * 0.02 }}
                  fill="none"
                  strokeWidth={joined ? 5 : 4}
                  strokeLinecap="round"
                />
              </g>
            ))}
            {NODES.map((n) => (
              <g key={n.label} transform={`translate(${n.x} ${n.y})`}>
                <rect x={-86} y={-24} width={172} height={48} rx={6} fill="#2f3936" />
                <rect x={-86} y={-24} width={172} height={1.5} rx={1} fill="#fff" opacity={0.18} />
                <circle cx={-66} r={5.5} fill={joined ? '#35c877' : '#ffb31f'} />
                <text x={-52} y={6} fontSize={17} fontWeight={600} fill="#fff">
                  {n.label}
                </text>
              </g>
            ))}
            <motion.g initial={false} animate={{ opacity: joined ? 1 : 0, scale: joined ? 1 : 0.9 }} transition={{ duration: 0.4, delay: joined ? 0.35 : 0, ease: EASE }} style={{ transformOrigin: `${HUB.x}px ${HUB.y}px` }}>
              <rect x={HUB.x - 120} y={HUB.y - 52} width={240} height={104} rx={8} fill="#e9ebe4" />
              <text x={HUB.x - 98} y={HUB.y - 8} fontSize={24} fontWeight={700} fill="#1c2321">
                Shared record
              </text>
              <text x={HUB.x - 98} y={HUB.y + 22} fontSize={16} fill="#4b5450" className="num">
                {FLAGSHIP}
              </text>
            </motion.g>
          </svg>
        </div>
        <div className="flex flex-col border-l border-white/10 bg-[#171d1b] p-8 max-lg:border-t max-lg:border-l-0 max-md:p-5">
          <div className="flex w-fit rounded-[7px] bg-black/35 p-1" role="radiogroup" aria-label="Compare">
            {[false, true].map((k) => (
              <button key={String(k)} role="radio" aria-checked={joined === k} onClick={() => setJoined(k)} className={clsx('h-10 rounded-[5px] px-4 text-[14px] font-semibold transition-colors', joined === k ? 'bg-white text-ink' : 'text-white/75 hover:text-white')}>
                {k ? 'On One Shipment' : 'Today'}
              </button>
            ))}
          </div>
          <div className="mt-8 grid">
            {[TODAY, JOINED].map((list, k) => (
              <ul key={k} aria-hidden={joined !== !!k} className={clsx('col-start-1 row-start-1 space-y-6 transition-opacity duration-300', joined === !!k ? 'opacity-100' : 'pointer-events-none opacity-0')}>
                {list.map(([t, b]) => (
                  <li key={t}>
                    <div className="text-[18px] font-semibold">{t}</div>
                    <p className="mt-1 text-[14.5px] leading-relaxed text-white/75">{b}</p>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* --- Seats: who sees what, from the shipment's real access rules ------------------------------ */

const SEES: Record<PersonaId, { sees: string; paid: string }> = {
  exporter: { sees: 'Everything on their own shipments, and what each partner owes next.', paid: 'The letter of credit draws down once the papers agree.' },
  forwarder: { sees: 'Booking, weights and cargo. Invoice prices stay hidden.', paid: 'Paid when the line confirms the box is on board.' },
  broker: { sees: 'Papers that already agree, ready to file.', paid: 'Paid when customs grants the Let Export Order.' },
  transporter: { sees: 'The trip, the e-Way Bill and the gate slot. No prices.', paid: 'Paid on one photo at the port gate.' },
  driver: { sees: 'One link with the route and the gate. Nothing to install.', paid: 'Their photo releases the trip payment.' },
};
const ACCESS = { full: ['Reads and edits', Check], view: ['Reads', Check], redacted: ['Prices hidden', EyeOff], none: ['No access', Minus] } as const;

export function Seats({ onEnter }: { onEnter: () => void }) {
  const [id, setId] = useState<PersonaId>('exporter');
  const p = PERSONAS.find((x) => x.id === id)!;
  const docs = FLEET[FLAGSHIP].documents;
  return (
    <section className="bg-[var(--enamel-deep)]">
      <div className={clsx(WRAP, 'py-32 max-md:py-20')}>
        <Head id="seats" title="Five seats at one table" body="One Shipment does not move cargo or take a cut. Each partner gets a seat, sees only what it needs, and is paid when its proof lands." />
        <div className="mt-14 grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-10 max-lg:grid-cols-1">
          <ul role="radiogroup" aria-label="Seat">
            {PERSONAS.map((x) => (
              <li key={x.id} className="border-b border-black/12 first:border-t">
                <button role="radio" aria-checked={id === x.id} onClick={() => setId(x.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && setId(x.id)} className={clsx('flex w-full items-center gap-5 py-5 text-left transition-[padding,background-color] duration-200', id === x.id ? 'bg-[var(--plate-hi)] px-5' : 'px-1')}>
                  <SeatBadge id={x.id} size={48} />
                  <span className="min-w-0">
                    <span className="plate-title block text-[26px] text-ink">{x.id === 'driver' ? 'Driver' : ROLES[x.role].label}</span>
                    <span className="mt-1 block truncate text-[13.5px] text-muted">{x.org}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="light-table rounded-[10px] p-8 text-white max-md:p-5">
            <p className="plate-title text-[28px] text-balance">{SEES[id].sees}</p>
            <p className="mt-3 text-[15px] text-white/75">{SEES[id].paid}</p>
            <div className="mt-8 text-[13px] text-white/70">What this seat sees of the shipment’s papers</div>
            <ul className="mt-2 grid grid-cols-2 gap-x-8 max-sm:grid-cols-1">
              {docs.map((d) => {
                // The driver works under the transporter's account and gets the trip papers only.
                const a = id === 'driver' ? (d.access.transporter === 'full' && /way|lorry|gate|vehicle|LR/i.test(d.name) ? 'view' : 'none') : d.access[p.role as Role];
                const [label, Icon] = ACCESS[a];
                return (
                  <li key={d.id} className={clsx('flex items-center gap-3 border-t border-white/12 py-3 text-[14px] transition-opacity', a === 'none' && 'opacity-55')}>
                    <span className={clsx('grid h-6 w-6 shrink-0 place-items-center rounded-[4px]', a === 'none' ? 'bg-white/10' : a === 'redacted' ? 'bg-[#f3dfae] text-[#5f4300]' : 'bg-white text-ink')}>
                      <Icon size={13} strokeWidth={2.5} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{d.name}</span>
                    <span className="text-[12.5px] text-white/75">{label}</span>
                  </li>
                );
              })}
            </ul>
            <button onClick={onEnter} className="mt-8 inline-flex h-11 items-center rounded-[5px] bg-white px-5 text-[14px] font-semibold text-ink transition-colors hover:bg-[#dfe3da]">
              Open the workspace from a seat
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* --- Product ------------------------------------------------------------------------------- */

/** Flips to true shortly after mount, so each visual plays its moment when it comes into view. */
function useBeat(ms: number) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOn(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return on;
}

const FEATURES: { title: string; body: string; v: () => ReactNode }[] = [
  { title: 'Finds the mismatch before customs does', body: 'Document X-Ray reads the invoice, packing list and bill of lading, compares every shared field and says exactly what disagrees.', v: XrayVisual },
  { title: 'Pays on proof, not on paper', body: 'Each partner’s fee waits in escrow for one milestone. The gate photo, the customs order or the on-board notice releases it.', v: EscrowVisual },
  { title: 'Quotes side by side, awarded once', body: 'Ask verified providers for a service. They answer from their own seats, and the award opens the work as a task.', v: QuotesVisual },
  { title: 'A link is enough for the driver', body: 'The driver opens it, follows the route and takes one photo at the gate. That photo is the proof that pays the truck.', v: DriverVisual },
  { title: 'Plans the whole export, then asks', body: 'Describe a shipment in plain words. Autopilot plans the legs, checks the rules and drafts every request. Nothing is sent until you approve it.', v: AutopilotVisual },
];

export function Product() {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.i))), { rootMargin: '-45% 0px -45% 0px' });
    refs.current.forEach((r) => r && io.observe(r));
    return () => io.disconnect();
  }, []);
  const V = FEATURES[active].v;
  return (
    <section className={clsx(WRAP, 'py-32 max-md:py-20')}>
      <Head id="product" title="Five phone calls you stop making" body="All of it runs in the workspace behind this page, on the shipment you just watched." />
      <div className="mt-10 grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-16 max-lg:grid-cols-1 max-lg:gap-0">
        <div>
          {FEATURES.map((f, i) => (
            <div key={f.title} ref={(el) => void (refs.current[i] = el)} data-i={i} className="flex min-h-[62vh] items-center max-lg:min-h-0 max-lg:py-8">
              <div className={clsx('w-full transition-opacity duration-300', active !== i && 'lg:opacity-45')}>
                <h3 className="plate-title text-[36px] text-balance text-ink max-md:text-[30px]">{f.title}</h3>
                <p className="mt-4 max-w-[440px] text-[16px] leading-relaxed text-[var(--color-ink-2)]">{f.body}</p>
                <div className="light-table mt-7 rounded-[10px] p-5 lg:hidden">
                  <f.v />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="max-lg:hidden">
          <div className="light-table sticky top-[14vh] grid h-[72vh] max-h-[700px] place-items-center overflow-hidden rounded-[10px] p-10">
            <AnimatePresence mode="wait">
              <motion.div key={active} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.4, ease: EASE }} className="w-full">
                <V />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

function XrayVisual() {
  const fixed = useBeat(2200);
  const weight = (bad: boolean, value: string) => (
    <div className={clsx('border-b border-[#23282a]/25 px-2 py-2 transition-colors duration-500', bad ? 'bg-[#f6c9c2]' : 'bg-[#cfe8d8]')}>
      <div className="text-[11px] leading-none text-[#5b6264]">Gross weight</div>
      <div className="num mt-1.5 text-[17px] font-semibold">{value}</div>
    </div>
  );
  return (
    <div>
      <div className="relative mx-auto h-[430px] max-w-[580px] max-sm:h-[400px]">
        <div className="absolute top-0 left-0 w-[60%] rotate-[-2deg]">
          <Sheet title="Commercial invoice" refNo="DPC-EXP-1182" issuer="Deccan Precision" foot={<Signature name="Ananya Kulkarni" caption="For the exporter" />}>
          <Box label="Buyer" value="Rhein-Ruhr Antriebstechnik GmbH" />
          {weight(!fixed, fixed ? '12,850 kg' : '12,400 kg')}
          <Box label="Value" value="$186,420" />
          </Sheet>
        </div>
        <div className="absolute right-0 bottom-0 w-[54%] rotate-[1.5deg]">
          <Sheet title="Packing list" refNo="PL-1182" issuer="Deccan Precision" foot={<span />}>
          <Box label="Packages" value="36 pallets" />
          {weight(false, '12,850 kg')}
          <Box label="Container" value="OSPU 482190 8" />
          </Sheet>
        </div>
      </div>
      <p className="mt-6 text-center text-[14.5px] text-white" aria-live="polite">
        {fixed ? 'Invoice corrected. Both papers now agree.' : 'The invoice is 450 kg short. Customs would stop this box.'}
      </p>
    </div>
  );
}

const STEPS = [
  { who: 'Transporter', amount: formatMoney(18500, 'INR'), proof: 'Photo at the port gate' },
  { who: 'Customs broker', amount: formatMoney(14200, 'INR'), proof: 'Let Export Order' },
  { who: 'Forwarder', amount: formatMoney(2140, 'USD'), proof: 'On-board notice' },
  { who: 'Exporter', amount: formatMoney(186420, 'USD'), proof: 'Papers at the bank' },
];

function EscrowVisual() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((v) => Math.min(v + 1, STEPS.length)), 900);
    return () => clearInterval(t);
  }, []);
  return (
    <ol className="mx-auto max-w-[540px]">
      {STEPS.map((s, i) => {
        const paid = i < n;
        return (
          <li key={s.who} className="relative flex items-center gap-5 border-t border-white/12 py-5 text-white first:border-t-0">
            <span className={clsx('grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors duration-300', paid ? 'bg-[#1c7a4c]' : 'bg-white/10')}>
              <motion.span initial={false} animate={{ scale: paid ? 1 : 0 }} transition={{ duration: 0.25, ease: EASE }}>
                <Check size={18} strokeWidth={3} />
              </motion.span>
            </span>
            <span className="flex-1">
              <span className="block text-[16px] font-semibold">{s.who}</span>
              <span className="block text-[13.5px] text-white/75">{s.proof}</span>
            </span>
            <span className="text-right">
              <span className="num block text-[22px] font-semibold max-sm:text-[18px]">{s.amount}</span>
              <span className={clsx('block text-[13px]', paid ? 'text-[#7fdcab]' : 'text-white/65')}>{paid ? 'Paid' : 'In escrow'}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const QUOTES = [
  { who: 'Nhava Sheva Clearing', inr: 45760, days: 1, otp: 96 },
  { who: 'Arvind Clearing House', inr: 45850, days: 2, otp: 91 },
  { who: 'Normandie Douane', inr: 57110, days: 2, otp: 94 },
];

function QuotesVisual() {
  const won = useBeat(1800);
  return (
    <div className="mx-auto max-w-[560px] text-white">
      <p className="text-[16px] font-semibold">Export customs clearance at Nhava Sheva</p>
      <ul className="mt-5 space-y-2.5">
        {QUOTES.map((q, i) => (
          <li key={q.who} className={clsx('grid grid-cols-[1fr_auto] items-center gap-x-5 rounded-[7px] px-5 py-4 transition-colors duration-300', won && i === 0 ? 'bg-white text-ink' : 'bg-white/8')}>
            <span>
              <span className="block text-[15.5px] font-semibold">{q.who}</span>
              <span className={clsx('mt-0.5 block text-[13px]', won && i === 0 ? 'text-muted' : 'text-white/75')}>
                {q.days} {q.days === 1 ? 'day' : 'days'}, on time {q.otp}% of the time
              </span>
            </span>
            <span className="text-right">
              <span className="num block text-[20px] font-semibold">{formatMoney(q.inr)}</span>
              <span className={clsx('block text-[13px]', won && i === 0 ? 'font-semibold text-[#1c6b45]' : 'text-white/75')}>{won && i === 0 ? 'Awarded' : 'Quoted'}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className={clsx('mt-5 text-[14px] text-white/85 transition-opacity duration-300', !won && 'opacity-0')}>“Confirm booking” is now on the broker’s task board.</p>
    </div>
  );
}

function DriverVisual() {
  const done = useBeat(2000);
  return (
    <div className="mx-auto w-[286px] rounded-[40px] bg-[#050807] p-[9px] shadow-[0_40px_70px_-30px_#000,inset_0_0_0_1.5px_#49534f]">
      <div className="relative overflow-hidden rounded-[32px] bg-[#f3f4ef] text-ink">
        <div className="num flex justify-between px-6 pt-3 text-[12px] font-semibold">
          <span>15:42</span>
          <span>5G</span>
        </div>
        <svg viewBox="0 0 268 190" className="mt-2 block w-full" aria-hidden>
          <rect width="268" height="190" fill="#dfe3da" />
          <path d="M0 150C40 148 60 128 96 126S150 96 180 84s50-30 88-34V0H0z" fill="#cdd4c6" />
          <path d="M268 190H150c6-34 40-30 52-58s40-34 66-38z" fill="#a9c3cc" />
          <path d="M-6 170C50 160 70 120 120 112S176 84 214 66" fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" />
          <path d="M-6 170C50 160 70 120 120 112S176 84 214 66" fill="none" stroke="#2747B8" strokeWidth="5" strokeLinecap="round" />
          <circle cx="214" cy="66" r="9" fill="#2747B8" stroke="#fff" strokeWidth="3.5" />
        </svg>
        <div className="px-5 pt-4 pb-5">
          <div className="plate-title text-[24px]">Gate 4, JNPT</div>
          <div className="mt-1 flex items-center gap-1.5 text-[13px] text-muted">
            <Truck size={14} /> <span className="num">MH12 TX 4471</span>
          </div>
          <div className={clsx('mt-5 flex h-12 items-center justify-center gap-2 rounded-[8px] text-[15px] font-semibold text-white transition-colors duration-300', done ? 'bg-[#1c6b45]' : 'bg-[var(--lever)]')}>
            {done ? <Check size={17} /> : <Camera size={17} />} {done ? 'Arrival confirmed' : 'Take the gate photo'}
          </div>
          <p className="mt-3 text-center text-[13px] text-muted">{done ? `${formatMoney(18500)} released to Sahyadri Roadlines` : 'One photo, then you are done'}</p>
        </div>
      </div>
    </div>
  );
}

const PLAN = ['Road to JNPT, sea to Rotterdam, rail to Duisburg', '14 export rules checked', '6 providers matched', '4 requests drafted'];

function AutopilotVisual() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((v) => Math.min(v + 1, PLAN.length)), 600);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="mx-auto max-w-[540px] text-white">
      <p className="plate-title text-[26px] text-balance max-sm:text-[22px]">“A 40-foot box of gearbox housings from Chakan to Duisburg, ready Friday.”</p>
      <ol className="mt-7">
        {PLAN.map((s, i) => (
          <li key={s} className={clsx('flex items-center gap-4 border-t border-white/12 py-3.5 text-[15.5px] transition-opacity duration-300', i >= n && 'opacity-40')}>
            <Check size={17} strokeWidth={2.5} className={i < n ? 'text-[#7fdcab]' : 'text-white/50'} /> {s}
          </li>
        ))}
      </ol>
      <div className={clsx('mt-5 flex items-center justify-between gap-4 rounded-[7px] bg-white px-5 py-4 text-ink transition-opacity duration-300', n < PLAN.length && 'opacity-0')}>
        <span className="text-[14.5px] font-semibold">Send these 4 requests?</span>
        <span className="text-[13.5px] text-muted">Waiting for you</span>
      </div>
    </div>
  );
}

/* --- Command center and rules ------------------------------------------------------------------ */

export function CommandTeaser() {
  const [brushes, setBrushes] = useState<Brushes>({});
  const [sel, setSel] = useState<string | null>(null);
  return (
    <section className="bg-[var(--graphite)] text-white">
      <div className={clsx(WRAP, 'py-32 max-md:py-20')}>
        <div id="command" className="grid scroll-mt-24 grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-end gap-x-14 gap-y-5 max-lg:grid-cols-1">
          <h2 className="plate-title text-[clamp(36px,4.6vw,68px)] text-balance">Drag an axis. Find the shipment that needs you.</h2>
          <p className="text-[16px] leading-relaxed text-white/75">Every line is one of fourteen shipments, measured six ways. This is the live chart from the command center, not a picture of it.</p>
        </div>
        <div className="mt-14 overflow-x-auto">
          <div className="min-w-[720px]">
            <ParallelCoords brushes={brushes} onBrush={setBrushes} selected={sel} onSelect={setSel} />
          </div>
        </div>
      </div>
    </section>
  );
}

const RULES = [
  ['No payment without proof.', 'Money moves on a photo, a customs order or an on-board notice.'],
  ['No unexplained flag.', 'The AI names the field, the documents and the reason. A person decides.'],
  ['No message without your approval.', 'Anything bound for an outside company waits for you, one by one.'],
  ['No pretending.', 'Every company, person and price in this demo is made up, and labelled.'],
];

export function Principles() {
  return (
    <section className={clsx(WRAP, 'py-32 max-md:py-20')}>
      <div id="principles" className="grid scroll-mt-24 grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-14 max-lg:grid-cols-1">
        <h2 className="plate-title text-[clamp(36px,4.6vw,68px)] text-balance text-ink">What it will not do</h2>
        <ul>
          {RULES.map(([t, b]) => (
            <li key={t} className="border-t border-black/15 py-6 last:border-b">
              <div className="plate-title text-[28px] text-ink max-md:text-[24px]">{t}</div>
              <p className="mt-2 text-[15.5px] leading-relaxed text-muted">{b}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
