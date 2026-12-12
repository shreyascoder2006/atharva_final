import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { AnimatePresence, animate, motion, useInView, useMotionValueEvent, useScroll, useTransform, type MotionValue } from 'motion/react';
import { ArrowDown, ArrowRight, Camera, Check, FileSearch, Lock, Plug, Send, Sparkles, Stamp } from 'lucide-react';

import { Logo } from '@/components/hud/TopBar';
import { ParallelCoords, type Brushes } from '@/components/command/Charts';
import { LampDot } from '@/components/panel/RoutePanel';
import { SeatBadge } from '@/components/panel/kit';
import { ROLES, SHIPMENT } from '@/data/shipment';
import { batonAt } from '@/lib/schedule';
import { PERSONAS } from '@/store/collab';
import { useSchedule, useShipment } from '@/store/shipment';

const RunScene = lazy(() => import('./RunScene'));
const CHAPTERS = 6;
const EASE = [0.16, 1, 0.3, 1] as const;

function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.8, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}

/**
 * The landing page: what One Shipment is, who it serves, and proof that it works, before
 * anyone picks a seat. It opens on the route at night; scrolling runs the shipment.
 */
export function Landing({ onEnter, onTour }: { onEnter: () => void; onTour: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const run = useRef<HTMLElement>(null);
  const { scrollYProgress: runP } = useScroll({ container: scroller, target: run, offset: ['start start', 'end end'] });
  const [onDark, setOnDark] = useState(true);
  useMotionValueEvent(runP, 'change', (v) => setOnDark(v < 0.995));
  const nav = [
    ['The run', 'run'],
    ['Problem', 'problem'],
    ['Who it serves', 'seats'],
    ['Product', 'product'],
    ['Command center', 'command'],
  ];
  const go = (id: string) => scroller.current?.querySelector(`#${id}`)?.scrollIntoView({ behavior: 'smooth' });
  const goChapter = (i: number) => {
    const el = run.current;
    const sc = scroller.current;
    if (!el || !sc) return;
    const span = el.offsetHeight - sc.clientHeight;
    sc.scrollTo({ top: el.offsetTop + span * ((i + 0.3) / CHAPTERS), behavior: 'smooth' });
  };

  return (
    <motion.div ref={scroller} className="scroll-quiet fixed inset-0 z-[95] overflow-y-auto bg-[var(--enamel)]" exit={{ opacity: 0, transition: { duration: 0.4 } }}>
      <header
        className={clsx(
          'fixed inset-x-0 top-0 z-30 transition-colors duration-500',
          onDark ? 'bg-gradient-to-b from-[#111614]/90 to-transparent text-white' : 'border-b border-[var(--color-hairline)] bg-[color-mix(in_oklab,var(--enamel)_88%,transparent)] text-ink backdrop-blur-md',
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-4 px-8 max-md:px-4">
          <button onClick={() => scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })} className="flex items-center gap-3" aria-label="One Shipment, back to top">
            <Logo />
            <span className="plate-title text-[17px]">One Shipment</span>
          </button>
          <nav className="flex items-center gap-1 max-lg:hidden" aria-label="Sections">
            {nav.map(([l, id]) => (
              <button key={id} onClick={() => go(id)} className={clsx('h-9 rounded-[5px] px-3 text-[13px] font-medium', onDark ? 'text-white/70 hover:bg-white/10 hover:text-white' : 'text-[var(--color-ink-2)] hover:bg-white/60')}>
                {l}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button onClick={onTour} className={clsx('h-10 rounded-[5px] px-4 text-[13.5px] font-semibold max-sm:hidden', onDark ? 'text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.25)] hover:bg-white/10' : 'key-btn')}>
              Guided path
            </button>
            <button onClick={onEnter} className="lever-btn !h-10">
              Enter workspace <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </header>

      <RunSection sectionRef={run} root={scroller} progress={runP} onEnter={onEnter} onChapter={goChapter} />

      <Problem />
      <Seats onEnter={onEnter} />
      <Product />
      <CommandTeaser />
      <Principles />

      <section className="relative overflow-hidden bg-[#111614] text-white">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_80%_0%,rgb(79_111_232/0.22),transparent_70%)]" />
        <div className="relative mx-auto max-w-[1320px] px-8 py-28 max-md:px-4 max-md:py-20">
          <Reveal>
            <h2 className="plate-title max-w-[980px] text-[clamp(40px,6vw,92px)]">Sit in any seat. Move the box.</h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mt-6 max-w-[560px] text-[16.5px] leading-relaxed text-white/70">
              The guided path takes about six minutes. Fix a document as the exporter, prove gate-in as the driver, clear customs as the broker, then request, quote and award a service.
            </p>
          </Reveal>
          <Reveal delay={0.2} className="mt-10 flex flex-wrap gap-3">
            <button onClick={onTour} className="lever-btn h-12 px-6 text-[15px]">
              Start the guided path <ArrowRight size={17} />
            </button>
            <button onClick={onEnter} className="h-12 rounded-[5px] px-5 text-[15px] font-semibold text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.3)] hover:bg-white/10">
              Choose a seat myself
            </button>
          </Reveal>
          <footer className="mt-28 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-6 border-t border-white/15 pt-6 text-[12.5px] text-white/50 max-md:grid-cols-1">
            <div className="flex items-center gap-3 text-white/80">
              <Logo />
              <span className="plate-title text-[15px]">One Shipment</span>
              <span className="text-white/45">LogiTHON 2026 · Problem statement 1</span>
            </div>
            <span>Every company, person, price and figure in this demo is synthetic.</span>
          </footer>
        </div>
      </section>
    </motion.div>
  );
}

/* --- The run: scroll drives the shipment ---------------------------------------------------- */

type Chapter = { rail: string; who: string; title: string; body: string; before: string; proof?: string; inr?: number; usd?: number };

const RUN: Chapter[] = [
  { rail: 'Overview', who: '', title: '', body: '', before: '' },
  {
    rail: 'Book',
    who: 'Exporter · Chakan, Pune',
    title: 'Booked in one request.',
    body: 'The exporter asks three verified forwarders for space on a 40-foot box to Rotterdam. Quotes land side by side; one click awards the booking and opens a task on the forwarder’s desk.',
    before: 'Quotes arrive by email in five formats, and comparing them takes days.',
    proof: 'Awarded · RFQ-1003',
  },
  {
    rail: 'Road',
    who: 'Transporter and driver · Chakan to JNPT',
    title: 'A photo pays the truck.',
    body: 'No app to install. The driver opens a link, follows it to Gate 4 at JNPT and confirms arrival with one geo-tagged photo. That photo is the proof.',
    before: 'The exporter calls the dispatcher, who calls the driver, to ask where the box is.',
    proof: 'Gate-in verified',
    inr: 18500,
  },
  {
    rail: 'Customs',
    who: 'Customs broker · JNPT',
    title: 'Customs sees clean papers.',
    body: 'Document X-Ray finds the invoice says 12,400 kg and the packing list 12,850 kg, before anything is filed. Fixed, re-hashed, filed. Customs grants the Let Export Order.',
    before: 'Customs finds the gap. The box misses its vessel and demurrage starts.',
    proof: 'LEO granted',
    inr: 14200,
  },
  {
    rail: 'Sea',
    who: 'Forwarder and shipping line · JNPT to Suez',
    title: 'Every seat sees the sea.',
    body: 'Loaded on board; the e-BL is issued on the record. When the Red Sea lane turns amber, every seat sees it at the same moment, with reroutes priced in days and dollars.',
    before: 'Disruption news arrives as a forwarded WhatsApp message.',
    proof: 'Loaded on board',
    usd: 2140,
  },
  {
    rail: 'Paid',
    who: 'Exporter and banks · Rotterdam to Duisburg',
    title: 'Paid on the record.',
    body: 'The e-BL and reconciled documents reach the buyer’s bank in minutes, and the letter of credit pays. Every lamp on the line is green, and every party was paid on its own proof.',
    before: 'Paper originals travel by courier, and any discrepancy holds the payment.',
    proof: 'LC presented',
    usd: 186420,
  },
];

function RunSection({
  sectionRef,
  root,
  progress,
  onEnter,
  onChapter,
}: {
  sectionRef: React.RefObject<HTMLElement | null>;
  root: React.RefObject<HTMLDivElement | null>;
  progress: MotionValue<number>;
  onEnter: () => void;
  onChapter: (i: number) => void;
}) {
  const [ch, setCh] = useState(0);
  useMotionValueEvent(progress, 'change', (v) => setCh(Math.min(CHAPTERS - 1, Math.floor(Math.min(Math.max(v, 0), 0.9999) * CHAPTERS))));
  const inView = useInView(sectionRef, { root, margin: '0px 0px 0px 0px' });
  const heroOpacity = useTransform(progress, [0, 0.07], [1, 0]);
  const heroY = useTransform(progress, [0, 0.07], [0, -60]);
  const bar = useTransform(progress, [0, 1], ['0%', '100%']);
  const inr = RUN.slice(0, ch + 1).reduce((a, c) => a + (c.inr ?? 0), 0);
  const usd = RUN.slice(0, ch + 1).reduce((a, c) => a + (c.usd ?? 0), 0);
  const c = RUN[ch];

  return (
    <section ref={sectionRef} id="run" className="relative bg-[#111614] text-white" style={{ height: `${CHAPTERS * 100 + 40}vh` }}>
      <div className="sticky top-0 h-[100dvh] overflow-hidden">
        <div className="absolute inset-0">
          <Suspense fallback={<div className="h-full w-full bg-[#111614]" />}>
            <RunScene progress={progress} active={inView} />
          </Suspense>
        </div>

        {/* Hero copy, chapter 0. */}
        <motion.div style={{ opacity: heroOpacity, y: heroY }} className="pointer-events-none absolute inset-0 z-10 mx-auto flex max-w-[1320px] flex-col px-8 pt-[18vh] max-md:px-4 max-md:pt-24">
          <h1 className="plate-title max-w-[760px] text-[clamp(44px,6.4vw,100px)] leading-[0.98]">
            {['Every', 'party', 'on', 'an', 'export,', 'on', 'one', 'record.'].map((w, i) => (
              <motion.span key={i} className="inline-block whitespace-pre" initial={{ opacity: 0, y: 28, filter: 'blur(10px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.9, delay: 0.15 + i * 0.06, ease: EASE }}>
                {w + ' '}
              </motion.span>
            ))}
          </h1>
          <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.7, ease: EASE }} className="mt-6 max-w-[520px] text-[17px] leading-relaxed text-white/72 max-md:text-[15px]">
            The shared workspace where an Indian exporter, their forwarder, customs broker, transporter and driver run one shipment together. Documents are checked before they are filed, and each party is paid the moment it proves its step.
          </motion.p>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.95 }} className="pointer-events-auto mt-9 flex flex-wrap gap-3">
            <button onClick={onEnter} className="lever-btn h-12 px-6 text-[15px]">
              Take a seat <ArrowRight size={17} />
            </button>
            <button onClick={() => onChapter(1)} className="h-12 rounded-[5px] px-5 text-[15px] font-semibold text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.28)] hover:bg-white/10">
              Run the shipment <ArrowDown size={16} className="ml-1 inline" />
            </button>
          </motion.div>
          <div className="mt-auto pb-24 max-md:pb-8">
            <LiveStrip />
          </div>
        </motion.div>

        {/* Signal rail: where the run is. */}
        <ol className={clsx("absolute top-1/2 left-8 z-10 hidden -translate-y-1/2 flex-col gap-1 transition-opacity duration-500 xl:flex", ch === 0 && "pointer-events-none opacity-0")} aria-label="Chapters of the run">
          {RUN.map((r, i) => (
            <li key={r.rail}>
              <button onClick={() => onChapter(i)} aria-current={i === ch ? 'step' : undefined} className="group flex h-9 items-center gap-3 rounded-[5px] pr-3 pl-1 text-[13px] font-medium">
                <span className={clsx('h-2.5 w-2.5 rounded-full transition-all duration-500', i < ch || ch === CHAPTERS - 1 ? 'bg-[#2FA866] shadow-[0_0_10px_#2FA866]' : i === ch ? 'bg-[#5b7cff] shadow-[0_0_12px_#5b7cff]' : 'bg-white/20')} />
                <span className={clsx('transition-colors', i === ch ? 'text-white' : 'text-white/45 group-hover:text-white/80')}>{r.rail}</span>
              </button>
            </li>
          ))}
        </ol>

        {/* Chapter card. */}
        <div className="pointer-events-none absolute inset-0 z-10 mx-auto flex max-w-[1320px] items-center justify-end px-8 max-md:items-end max-md:px-3 max-md:pb-20">
          <AnimatePresence mode="wait">
            {ch > 0 && (
              <motion.article
                key={ch}
                initial={{ opacity: 0, y: 26, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -18, filter: 'blur(6px)' }}
                transition={{ duration: 0.55, ease: EASE }}
                className="pointer-events-auto w-[440px] max-w-full rounded-[12px] bg-[#161d1a]/82 p-7 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.8),inset_0_0_0_1px_rgb(255_255_255/0.08)] backdrop-blur-xl max-md:p-5"
              >
                <div className="flex items-center gap-2 text-[12.5px] text-white/55">
                  <span className="h-2 w-2 rounded-full bg-[#5b7cff] shadow-[0_0_10px_#5b7cff]" />
                  {c.who}
                </div>
                <h2 className="plate-title mt-3 text-[clamp(28px,2.8vw,40px)] leading-[1.02]">{c.title}</h2>
                <p className="mt-3 text-[15px] leading-relaxed text-white/75 max-md:text-[14px]">{c.body}</p>
                {ch === 3 && <MiniXray />}
                <div className="mt-5 flex gap-2.5 border-t border-white/10 pt-4 text-[13px] leading-snug text-white/55">
                  <span className="mt-1 h-2 w-2 flex-none rounded-full bg-[#d63a2f]" />
                  <span>
                    <span className="font-semibold text-white/75">Today: </span>
                    {c.before}
                  </span>
                </div>
                {c.proof && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <motion.span initial={{ scale: 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.35, type: 'spring', stiffness: 380, damping: 18 }} className="rounded-[4px] px-2.5 py-1 text-[11.5px] font-bold tracking-wide text-[#4fd08a] uppercase shadow-[inset_0_0_0_1.5px_#4fd08a]">
                      {c.proof}
                    </motion.span>
                    {(c.inr || c.usd) && (
                      <span className="num text-[14px] font-semibold text-white">
                        {c.inr ? `₹${c.inr.toLocaleString('en-IN')}` : `$${c.usd!.toLocaleString('en-US')}`} released
                      </span>
                    )}
                  </div>
                )}
              </motion.article>
            )}
          </AnimatePresence>
        </div>

        {/* Ledger and progress. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
          <div className="mx-auto flex max-w-[1320px] items-end justify-end gap-6 px-8 pb-6 max-md:justify-between max-md:px-4 max-md:pb-4">
            <motion.div animate={{ opacity: ch > 0 ? 1 : 0 }} className="flex gap-6 text-right max-md:text-left">
              <div>
                <div className="text-[11px] text-white/45">Released in INR</div>
                <Count value={inr} prefix="₹" locale="en-IN" />
              </div>
              <div>
                <div className="text-[11px] text-white/45">Released in USD</div>
                <Count value={usd} prefix="$" locale="en-US" />
              </div>
            </motion.div>
          </div>
          <div className="h-[2px] bg-white/8">
            <motion.div style={{ width: bar }} className="h-full bg-gradient-to-r from-[#2FA866] to-[#5b7cff]" />
          </div>
        </div>
      </div>
    </section>
  );
}

function MiniXray() {
  const [fixed, setFixed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFixed(true), 1300);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="mt-4 overflow-hidden rounded-[6px] text-[12.5px] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1)]">
      {[
        ['Invoice', fixed ? '12,850 kg' : '12,400 kg', !fixed],
        ['Packing list', '12,850 kg', false],
      ].map(([k, val, bad]) => (
        <div key={String(k)} className={clsx('flex justify-between px-3 py-2 transition-colors duration-500', bad ? 'bg-[#d63a2f]/20' : 'bg-white/[0.03]')}>
          <span className="text-white/55">{k} · gross weight</span>
          <span className={clsx('num font-semibold', bad ? 'text-[#ff8a80]' : 'text-white')}>{val}</span>
        </div>
      ))}
    </div>
  );
}

function Count({ value, prefix, locale }: { value: number; prefix: string; locale: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ctl = animate(last.current, value, {
      duration: 1.1,
      ease: EASE,
      onUpdate: (v) => void (el.textContent = prefix + Math.round(v).toLocaleString(locale)),
    });
    last.current = value;
    return () => ctl.stop();
  }, [value, prefix, locale]);
  return <span ref={ref} className="num block text-[22px] font-semibold text-white max-md:text-[17px]">{prefix}0</span>;
}

function LiveStrip() {
  const schedule = useSchedule();
  const nowH = useShipment((s) => s.nowH);
  const b = batonAt(schedule, nowH, nowH);
  return (
    <div className="pointer-events-auto inline-flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[6px] bg-[#161d1a]/90 px-4 py-2.5 text-[13px] text-white/70 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1)] backdrop-blur">
      <LampDot state="lever" blink />
      <span className="num font-semibold text-white">{SHIPMENT.id}</span>
      <span>Chakan → Duisburg</span>
      <span>
        Baton with the <strong className="font-semibold text-white">{ROLES[b.role].label}</strong>: {b.task.toLowerCase()}
      </span>
    </div>
  );
}

function SectionHead({ id, title, body }: { id: string; title: ReactNode; body: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-24">
      <Reveal>
        <h2 className="plate-title max-w-[920px] text-[clamp(34px,4.4vw,64px)] text-ink">{title}</h2>
      </Reveal>
      <Reveal delay={0.1}>
        <p className="mt-5 max-w-[640px] text-[16px] leading-relaxed text-[var(--color-ink-2)]">{body}</p>
      </Reveal>
    </div>
  );
}

/* --- The problem: everybody talks to everybody ------------------------------------------------- */

const NODES = [
  { id: 'exp', label: 'Exporter', x: 50, y: 12 },
  { id: 'ff', label: 'Freight forwarder', x: 88, y: 32 },
  { id: 'line', label: 'Shipping line', x: 88, y: 72 },
  { id: 'cha', label: 'Customs broker', x: 50, y: 90 },
  { id: 'trn', label: 'Transporter', x: 12, y: 72 },
  { id: 'drv', label: 'Driver', x: 12, y: 32 },
  { id: 'bank', label: 'Bank', x: 30, y: 52 },
  { id: 'buyer', label: 'Buyer', x: 70, y: 52 },
];
const CHANNELS = ['email', 'WhatsApp', 'phone', 'courier', 'portal', 'spreadsheet'];

function Problem() {
  const [unified, setUnified] = useState(false);
  const edges: [number, number][] = [];
  for (let i = 0; i < NODES.length; i++) for (let j = i + 1; j < NODES.length; j++) if ((i * 7 + j * 3) % 4 !== 0) edges.push([i, j]);
  return (
    <section className="mx-auto max-w-[1320px] px-8 py-28 max-md:px-4 max-md:py-16">
      <SectionHead
        id="problem"
        title={
          <>
            One container. A dozen companies. <span className="text-[var(--color-subtle)]">No shared truth.</span>
          </>
        }
        body="An export from India moves through the exporter, a forwarder, a customs broker, a transporter and their driver, a shipping line, two banks and the buyer. Each keeps its own copy of the facts, in email, WhatsApp, PDFs, portals and spreadsheets. When a weight is wrong on one document, nobody finds out until customs does, and the box waits while the meter runs."
      />
      <div className="mt-14 grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-center gap-12 max-lg:grid-cols-1">
        <div className="glass relative aspect-[1.25] rounded-[10px] p-4">
          <svg viewBox="0 0 100 100" className="h-full w-full" preserveAspectRatio="none" aria-hidden>
            {edges.map(([a, b], k) => (
              <motion.line
                key={k}
                initial={false}
                animate={unified ? { x1: NODES[a].x, y1: NODES[a].y, x2: 50, y2: 52, opacity: k < NODES.length ? 1 : 0 } : { x1: NODES[a].x, y1: NODES[a].y, x2: NODES[b].x, y2: NODES[b].y, opacity: 1 }}
                transition={{ duration: 0.9, ease: EASE, delay: (k % 8) * 0.02 }}
                stroke={unified ? '#2747b8' : k % 3 === 0 ? '#d63a2f' : '#9aa19a'}
                strokeWidth={unified ? 0.5 : 0.28}
                strokeDasharray={unified ? '0' : k % 2 ? '1 1' : '0'}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {unified && NODES.map((n, k) => <motion.line key={`u${k}`} x1={n.x} y1={n.y} x2={50} y2={52} stroke="#2747b8" strokeWidth={1.6} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, delay: 0.3 + k * 0.05 }} vectorEffect="non-scaling-stroke" />)}
          </svg>
          {!unified &&
            edges.slice(0, 9).map(([a, b], k) => (
              <span key={k} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-[3px] bg-[var(--plate-hi)] px-1.5 text-[10px] font-medium text-muted shadow-sm" style={{ left: `${(NODES[a].x + NODES[b].x) / 2}%`, top: `${(NODES[a].y + NODES[b].y) / 2}%` }}>
                {CHANNELS[k % CHANNELS.length]}
              </span>
            ))}
          {NODES.map((n) => (
            <span key={n.id} className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-[5px] bg-[var(--plate-hi)] px-2.5 py-1.5 text-[12px] font-semibold text-ink shadow-[0_2px_8px_rgb(28_35_33/0.12)]" style={{ left: `${n.x}%`, top: `${n.y}%` }}>
              <LampDot state={unified ? 'green' : 'amber'} /> {n.label}
            </span>
          ))}
          <AnimatePresence>
            {unified && (
              <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} className="absolute top-[52%] left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[6px] bg-[var(--lever)] px-4 py-2.5 text-center text-white shadow-[0_10px_30px_-10px_#2747b8]">
                <span className="num block text-[13px] font-semibold">SHP-2611-0482</span>
                <span className="block text-[11px] text-white/75">one record</span>
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <div>
          <div className="well inline-flex gap-1 p-1" role="tablist" aria-label="Compare">
            {[
              ['Today', false],
              ['On One Shipment', true],
            ].map(([l, v]) => (
              <button key={String(l)} role="tab" aria-selected={unified === v} onClick={() => setUnified(v as boolean)} className={clsx('h-10 rounded-[5px] px-4 text-[13.5px] font-semibold', unified === v ? 'bg-[var(--plate-hi)] text-ink shadow-[0_1px_2px_rgb(28_35_33/0.2)]' : 'text-muted')}>
                {l as string}
              </button>
            ))}
          </div>
          <AnimatePresence mode="wait">
            <motion.ul key={String(unified)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="mt-6 space-y-4">
              {(unified
                ? [
                    ['One record', 'Every party reads and writes the same shipment. A change is seen by everyone it concerns, at once.'],
                    ['Checked before filing', 'AI reconciles invoice, packing list and bill of lading field by field, and shows why.'],
                    ['Paid on proof', 'A geo-tagged gate photo or a customs LEO releases the matching escrow. No chasing invoices.'],
                    ['A lamp, not a phone call', 'Each seat sees what it owes the shipment next, and nothing it should not see.'],
                  ]
                : [
                    ['Everyone talks to everyone', 'Status lives in inboxes and chat groups. The exporter becomes a full-time switchboard.'],
                    ['Errors surface late', 'A 450 kg gap between invoice and packing list is found at customs, not at the desk.'],
                    ['Money waits on paper', 'Payments trail the work by days because proof arrives by courier or not at all.'],
                    ['Nobody holds the baton', 'When the box stops, it is unclear whose move it is.'],
                  ]
              ).map(([t, b]) => (
                <li key={t} className="flex gap-3">
                  <LampDot state={unified ? 'green' : 'red'} className="mt-1.5" />
                  <div>
                    <div className="text-[16px] font-semibold text-ink">{t}</div>
                    <div className="mt-0.5 text-[14px] leading-relaxed text-muted">{b}</div>
                  </div>
                </li>
              ))}
            </motion.ul>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

/* --- Seats ------------------------------------------------------------------------------------ */

function Seats({ onEnter }: { onEnter: () => void }) {
  return (
    <section className="border-y border-[var(--color-hairline)] bg-[var(--enamel-deep)]">
      <div className="mx-auto max-w-[1320px] px-8 py-28 max-md:px-4 max-md:py-16">
        <SectionHead
          id="seats"
          title={
            <>
              A bridge, not a broker. <span className="text-[var(--color-subtle)]">Five seats at one table.</span>
            </>
          }
          body="One Shipment does not move cargo or take a cut of freight. It is the shared table the parties already working on an export sit at. The exporter usually invites the rest; each partner gets its own seat, sees only what it needs, and is paid when its proof lands."
        />
        <div className="mt-14 grid grid-cols-5 gap-3 max-xl:grid-cols-3 max-md:grid-cols-1">
          {PERSONAS.map((p, i) => (
            <Reveal key={p.id} delay={i * 0.06}>
              <button onClick={onEnter} className="glass group flex h-full w-full flex-col rounded-[8px] p-5 text-left transition-transform hover:-translate-y-1">
                <SeatBadge id={p.id} size={44} />
                <div className="engraved mt-5 !text-[10px]">{p.id === 'driver' ? 'Driver' : ROLES[p.role].label}</div>
                <div className="mt-1 text-[16px] font-semibold text-ink">{p.org}</div>
                <p className="mt-3 flex-1 text-[13.5px] leading-snug text-muted">{p.seat}</p>
                <div className="mt-4 border-t border-[var(--color-hairline)] pt-3 text-[12.5px] text-[var(--color-ink-2)]">
                  <span className="font-semibold">Gets:</span> {GETS[p.id]}
                </div>
              </button>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

const GETS: Record<string, string> = {
  exporter: 'one view of every party, documents checked before filing, faster LC drawdown.',
  forwarder: 'clean shipping instructions, a VGM and e-BL flow, paid on loading.',
  broker: 'reconciled documents before filing, LEO proof that releases the fee.',
  transporter: 'trip tasks, e-Way bill and gate-in proof that releases the trip payment.',
  driver: 'a link instead of an app: one photo confirms arrival.',
};

/* --- Product: sticky feature tour ------------------------------------------------------------- */

const FEATURES = [
  { icon: FileSearch, title: 'Document X-Ray', body: 'Reads the invoice, packing list and bill of lading, reconciles key fields across them and explains every mismatch before anyone files. The fix re-hashes the record.', v: XrayVisual },
  { icon: Lock, title: 'Proof-gated escrow', body: 'Each party’s fee is held against a milestone. A geo-tagged gate photo, a customs LEO or an on-board confirmation releases it. No proof, no release, no argument.', v: EscrowVisual },
  { icon: Send, title: 'Requests, quotes and award', body: 'The exporter asks verified providers for a service. Each answers from its own seat: quote, decline or question. Award once, and the work becomes a task on the shipment.', v: RfqVisual },
  { icon: Camera, title: 'A link for the driver', body: 'No app to install. The driver opens a link, sees where to go and confirms arrival with one photo. That photo is the proof that pays the transporter.', v: DriverVisual },
  { icon: Sparkles, title: 'Shipment Autopilot', body: 'Describe a shipment in plain words. The autopilot plans legs, checks compliance rules, matches providers and drafts every request, then stops for your approval before anything is sent.', v: AutopilotVisual },
  { icon: Plug, title: 'Connected to what you use', body: 'Orders come in from Tally, SAP, Zoho, Odoo or a spreadsheet. Milestones come in from ULIP, ICEGATE, FASTag and carrier feeds. Nobody re-types.', v: ConnectVisual },
];

function Product() {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.i))),
      { rootMargin: '-45% 0px -45% 0px' },
    );
    refs.current.forEach((r) => r && io.observe(r));
    return () => io.disconnect();
  }, []);
  const V = FEATURES[active].v;
  return (
    <section className="mx-auto max-w-[1320px] px-8 py-28 max-md:px-4 max-md:py-16">
      <SectionHead
        id="product"
        title={
          <>
            Six things that used to take a phone call. <span className="text-[var(--color-subtle)]">Now they take a lamp.</span>
          </>
        }
        body="Every feature below is running in the workspace behind this page, on the same live shipment."
      />
      <div className="mt-16 grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-14 max-lg:grid-cols-1">
        <div>
          {FEATURES.map((f, i) => (
            <div key={f.title} ref={(el) => void (refs.current[i] = el)} data-i={i} className="flex min-h-[46vh] items-center max-lg:min-h-0 max-lg:py-8">
              <motion.div animate={{ opacity: active === i ? 1 : 0.35 }} transition={{ duration: 0.4 }}>
                <div className="flex items-center gap-3">
                  <span className={clsx('grid h-10 w-10 place-items-center rounded-[6px] transition-colors', active === i ? 'bg-[var(--lever)] text-white' : 'bg-[var(--enamel-deep)] text-muted')}>
                    <f.icon size={18} />
                  </span>
                                  </div>
                <h3 className="plate-title mt-4 text-[34px] text-ink">{f.title}</h3>
                <p className="mt-3 max-w-[460px] text-[15.5px] leading-relaxed text-[var(--color-ink-2)]">{f.body}</p>
                <div className="mt-6 lg:hidden">
                  <f.v />
                </div>
              </motion.div>
            </div>
          ))}
        </div>
        <div className="max-lg:hidden">
          <div className="sticky top-[18vh]">
            <div className="glass relative grid aspect-[1.05] place-items-center overflow-hidden rounded-[10px] p-8">
              <span className="screw absolute top-3 left-3" />
              <span className="screw absolute top-3 right-3" />
              <span className="screw absolute bottom-3 left-3" />
              <span className="screw absolute right-3 bottom-3" />
              <AnimatePresence mode="wait">
                <motion.div key={active} initial={{ opacity: 0, y: 20, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -20, scale: 0.98 }} transition={{ duration: 0.45, ease: EASE }} className="w-full">
                  <V />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Row({ k, a, b, bad }: { k: string; a: string; b: string; bad?: boolean }) {
  return (
    <div className={clsx('grid grid-cols-[1fr_1fr_1fr] items-center gap-2 border-b border-[var(--color-hairline)] px-3 py-2 text-[13px] last:border-0', bad && 'bg-[var(--color-crimson-soft)]')}>
      <span className="text-muted">{k}</span>
      <span className="num text-ink">{a}</span>
      <span className={clsx('num', bad ? 'font-semibold text-[var(--color-crimson)]' : 'text-ink')}>{b}</span>
    </div>
  );
}

function XrayVisual() {
  const [fixed, setFixed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFixed(true), 1800);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="mx-auto max-w-[460px]">
      <div className="well overflow-hidden">
        <div className="grid grid-cols-[1fr_1fr_1fr] gap-2 border-b border-[var(--color-hairline)] px-3 py-2">
          {['Field', 'Invoice', 'Packing list'].map((h) => (
            <span key={h} className="engraved !text-[9.5px]">{h}</span>
          ))}
        </div>
        <Row k="HS code" a="8708.40" b="8708.40" />
        <Row k="Packages" a="36 PLT" b="36 PLT" />
        <Row k="Gross weight" a={fixed ? '12,850 kg' : '12,400 kg'} b="12,850 kg" bad={!fixed} />
        <Row k="Consignee" a="Rhein-Ruhr" b="Rhein-Ruhr" />
      </div>
      <div className="mt-5 flex items-center justify-between">
        <span className="text-[13px] text-muted">{fixed ? 'Reconciled · e-BL re-hashed' : '450 kg gap would block customs'}</span>
        <motion.span key={String(fixed)} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="stamp" data-tone={fixed ? 'green' : 'red'}>
          {fixed ? 'Verified' : 'Mismatch'}
        </motion.span>
      </div>
    </div>
  );
}

function EscrowVisual() {
  const steps = [
    ['Transporter', '₹18,500', 'gate-in photo'],
    ['Customs broker', '₹14,200', 'LEO granted'],
    ['Forwarder', '$2,140', 'loaded on board'],
    ['Exporter', '$186,420', 'LC presented'],
  ];
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((v) => (v + 1) % 5), 1100);
    return () => clearInterval(t);
  }, []);
  return (
    <ol className="mx-auto max-w-[460px] space-y-2.5">
      {steps.map(([who, amt, proof], i) => (
        <li key={who} className="flex items-center gap-4 rounded-[6px] bg-[var(--plate-hi)] px-4 py-3 shadow-[inset_0_0_0_1px_var(--color-hairline)]">
          <LampDot state={i < n ? 'green' : i === n ? 'lever' : 'off'} blink={i === n} />
          <div className="flex-1">
            <div className="text-[14px] font-semibold text-ink">{who}</div>
            <div className="text-[12px] text-muted">released on {proof}</div>
          </div>
          <span className="num text-[14px] font-semibold text-ink">{amt}</span>
          <span className="stamp w-[86px] text-center" data-tone={i < n ? 'green' : 'ink'}>{i < n ? 'Released' : 'Locked'}</span>
        </li>
      ))}
    </ol>
  );
}

function RfqVisual() {
  const quotes = [
    ['Arvind Clearing House', 521, 'Simulated'],
    ['Nhava Sheva Clearing', 520, 'Own seat'],
    ['Normandie Douane', 649, 'Simulated'],
  ] as const;
  const [won, setWon] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWon(true), 1600);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="mx-auto max-w-[460px]">
      <div className="text-[13px] text-muted">
        <span className="num font-semibold text-ink">RFQ-1003-CH</span> · Export customs clearance · Nhava Sheva
      </div>
      <ul className="mt-3 space-y-2">
        {quotes.map(([n, amt, src], i) => (
          <motion.li key={n} initial={{ opacity: 0, x: 20 }} animate={{ opacity: won && i !== 1 ? 0.45 : 1, x: 0 }} transition={{ delay: i * 0.25 }} className="flex items-center gap-3 rounded-[6px] bg-[var(--plate-hi)] px-4 py-3 shadow-[inset_0_0_0_1px_var(--color-hairline)]">
            <div className="flex-1">
              <div className="text-[14px] font-semibold text-ink">{n}</div>
              <div className="text-[11.5px] text-subtle">{src}</div>
            </div>
            <span className="num font-semibold text-ink">USD {amt}</span>
            {won && i === 1 && <motion.span initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="stamp" data-tone="green">Awarded</motion.span>}
          </motion.li>
        ))}
      </ul>
      <p className="mt-4 text-[12.5px] text-muted">{won ? 'A task “Confirm booking” opened on the broker’s desk.' : 'Waiting for the exporter to award.'}</p>
    </div>
  );
}

function DriverVisual() {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDone(true), 1500);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="mx-auto w-[260px] rounded-[34px] bg-[#1c2321] p-2.5 shadow-[0_30px_60px_-24px_rgb(28_35_33/0.6)]">
      <div className="overflow-hidden rounded-[26px] bg-[var(--plate-hi)] p-4">
        <div className="num text-[10.5px] text-subtle">sahyadri.link/g/0482</div>
        <div className="mt-3 text-[15px] font-semibold">JNPT · Gate 4</div>
        <div className="num text-[11.5px] text-muted">MH12 TX 4471 · OSPU 482190 8</div>
        <div className="mt-4 space-y-2 text-[12.5px]">
          <div className="flex items-center gap-2"><LampDot state="green" /> Picked up at Chakan</div>
          <div className="flex items-center gap-2"><LampDot state="green" /> e-Way bill attached</div>
          <div className="flex items-center gap-2"><LampDot state={done ? 'green' : 'lever'} blink={!done} /> Gate-in at JNPT</div>
        </div>
        <div className="mt-4">
          {done ? (
            <motion.div initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="stamp w-full text-center" data-tone="green">
              Verified · ₹18,500 released
            </motion.div>
          ) : (
            <div className="lever-btn h-11 w-full text-[12.5px]"><Camera size={14} /> Confirm arrival</div>
          )}
        </div>
      </div>
    </div>
  );
}

function AutopilotVisual() {
  const steps = ['Parse the request', 'Plan legs: road, sea, rail', 'Check 14 compliance rules', 'Match 6 providers', 'Draft 4 requests'];
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((v) => Math.min(v + 1, steps.length)), 650);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <div className="mx-auto max-w-[460px]">
      <div className="well px-4 py-3 text-[13.5px] text-[var(--color-ink-2)] italic">“40-foot box of gearbox housings, Chakan to Duisburg, ready Friday, CIF Rotterdam.”</div>
      <ol className="mt-4 space-y-2">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-3 text-[13.5px]">
            {i < n ? <Check size={15} className="text-[var(--color-emerald)]" /> : <span className="h-[15px] w-[15px] rounded-full border border-[var(--color-hairline)]" />}
            <span className={i < n ? 'text-ink' : 'text-subtle'}>{s}</span>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex items-center justify-between rounded-[6px] border border-dashed border-[var(--lever)] px-4 py-3">
        <span className="text-[13px] text-ink">Nothing is sent without your approval.</span>
        <span className="lever-btn !h-9 !text-[12.5px]"><Stamp size={13} /> Approve</span>
      </div>
    </div>
  );
}

function ConnectVisual() {
  const left = ['Tally Prime', 'SAP B1', 'Zoho Books', 'Excel / CSV'];
  const right = ['ULIP', 'ICEGATE', 'FASTag', 'Carrier T&T'];
  return (
    <div className="relative mx-auto grid max-w-[480px] grid-cols-[1fr_auto_1fr] items-center gap-4">
      <ul className="space-y-2">
        {left.map((l, i) => (
          <motion.li key={l} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }} className="rounded-[5px] bg-[var(--plate-hi)] px-3 py-2 text-[12.5px] font-semibold shadow-[inset_0_0_0_1px_var(--color-hairline)]">
            {l}
          </motion.li>
        ))}
      </ul>
      <div className="grid h-24 w-24 place-items-center rounded-[8px] bg-[var(--lever)] text-center text-white shadow-[0_10px_30px_-10px_#2747b8]">
        <span>
          <span className="num block text-[11px]">SHP-0482</span>
          <span className="block text-[10px] text-white/75">one record</span>
        </span>
      </div>
      <ul className="space-y-2">
        {right.map((l, i) => (
          <motion.li key={l} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }} className="flex items-center gap-2 rounded-[5px] bg-[var(--plate-hi)] px-3 py-2 text-[12.5px] font-semibold shadow-[inset_0_0_0_1px_var(--color-hairline)]">
            <LampDot state="green" /> {l}
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

function CommandTeaser() {
  const [brushes, setBrushes] = useState<Brushes>({});
  const [sel, setSel] = useState<string | null>(null);
  return (
    <section className="mx-auto max-w-[1320px] px-8 py-28 max-md:px-4 max-md:py-16">
      <SectionHead
        id="command"
        title={
          <>
            Every shipment on one board. <span className="text-[var(--color-subtle)]">Try it: drag an axis.</span>
          </>
        }
        body="Fourteen shipments across six dimensions: value, weight, transit, emissions, demurrage exposure and delay risk. Brush any axis to find the ones that need you. Inside, the same board becomes a 3D risk terrain you can orbit."
      />
      <Reveal delay={0.1}>
        <div className="glass mt-12 overflow-x-auto rounded-[10px] p-6">
          <div className="min-w-[720px]">
            <ParallelCoords brushes={brushes} onBrush={setBrushes} selected={sel} onSelect={setSel} />
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function Principles() {
  const items = [
    ['One record, many seats', 'Every party reads the same facts. Access decides what each seat sees, not which copy it has.'],
    ['Proof before payment', 'Money moves on evidence: a photo, a customs order, an on-board confirmation.'],
    ['Explainable AI', 'Every flag says which field, which documents and why. A person decides.'],
    ['Nothing leaves without consent', 'Requests and messages to outside parties wait for an approval, one by one.'],
    ['Honest demo', 'All companies, people and figures here are synthetic, and say so where they appear.'],
  ];
  return (
    <section className="bg-[var(--enamel-deep)]">
      <div className="mx-auto max-w-[1320px] px-8 py-28 max-md:px-4 max-md:py-16">
        <SectionHead id="principles" title="What the platform will not do." body="Five rules the product is built around, from the AI to the payments." />
        <ol className="mt-12 grid grid-cols-5 gap-px overflow-hidden rounded-[10px] bg-[var(--color-hairline)] shadow-[0_0_0_1px_var(--color-hairline)] max-xl:grid-cols-2 max-md:grid-cols-1">
          {items.map(([t, b], i) => (
            <Reveal key={t} delay={i * 0.06} className="h-full">
              <li className="h-full bg-[var(--plate)] p-6">
                <LampDot state="green" />
                <div className="mt-6 text-[17px] font-semibold text-ink">{t}</div>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{b}</p>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
