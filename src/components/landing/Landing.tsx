import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, animate, motion, useInView, useMotionValueEvent, useScroll, useTransform, type MotionValue } from 'motion/react';
import { ArrowDown, ArrowRight } from 'lucide-react';

import { Logo } from '@/components/hud/TopBar';
import { GlossaryButton } from '@/components/shell/Glossary';
import { LampDot } from '@/components/panel/RoutePanel';
import { ROLES, SHIPMENT } from '@/data/shipment';
import { lowerFirst } from '@/lib/format';
import { formatMoney, type Currency } from '@/lib/money';
import { batonAt } from '@/lib/schedule';
import { useSchedule, useShipment } from '@/store/shipment';
import { CommandTeaser, Principles, Problem, Product, Seats } from './Sections';

const RunScene = lazy(() => import('./RunScene'));
const CHAPTERS = 6;
const EASE = [0.16, 1, 0.3, 1] as const;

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
          onDark ? 'bg-gradient-to-b from-[#040605]/90 to-transparent text-white' : 'border-b border-[var(--color-hairline)] bg-[color-mix(in_oklab,var(--enamel)_88%,transparent)] text-ink backdrop-blur-md',
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-4 px-8 max-md:px-4">
          <button onClick={() => scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })} className="flex items-center gap-3" aria-label="One Shipment, back to top">
            <Logo />
            <span className="plate-title text-[17px]">One Shipment</span>
          </button>
          <nav className="flex items-center gap-1 max-lg:hidden" aria-label="Sections">
            {nav.map(([l, id]) => (
              <button key={id} onClick={() => go(id)} className={clsx('h-9 rounded-[5px] px-3 text-[13px] font-medium', onDark ? 'text-white/85 hover:bg-white/10 hover:text-white' : 'text-[var(--color-ink-2)] hover:bg-white/60')}>
                {l}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <span className="max-sm:hidden">
              <GlossaryButton tone={onDark ? 'dark' : 'key'} label />
            </span>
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

      <section className="bg-[#040605] text-white">
        <div className="mx-auto max-w-[1320px] px-8 pt-36 pb-10 max-md:px-4 max-md:pt-24">
          <h2 className="plate-title max-w-[980px] text-[clamp(44px,7vw,108px)] text-balance">Sit in any seat. Move the box.</h2>
          <div className="mt-10 flex flex-wrap items-end justify-between gap-8">
            <div className="flex flex-wrap gap-3">
              <button onClick={onTour} className="lever-btn !h-[52px] !px-7 !text-[16px]">
                Start the guided path <ArrowRight size={17} />
              </button>
              <button onClick={onEnter} className="h-[52px] rounded-[5px] px-6 text-[16px] font-semibold text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.35)] transition-colors hover:bg-white/10">
                Choose a seat myself
              </button>
            </div>
            <p className="max-w-[380px] text-[15px] leading-relaxed text-white/75">About six minutes: fix a document, prove gate-in, clear customs, then award a service.</p>
          </div>
          <footer className="mt-32 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-6 text-[13px] text-white/70">
            <div className="flex items-center gap-3">
              <Logo />
              <span className="plate-title text-[16px] text-white">One Shipment</span>
              <span>LogiTHON 2026, problem statement 1</span>
            </div>
            <span>Every company, person, price and figure in this demo is synthetic.</span>
          </footer>
        </div>
      </section>
    </motion.div>
  );
}

/* --- The run: scroll drives the shipment ---------------------------------------------------- */

type Chapter = { rail: string; who: string; title: string; body: string; before: string; amount?: [number, Currency]; proof?: string };

const RUN: Chapter[] = [
  { rail: 'Start', who: '', title: '', body: '', before: '' },
  {
    rail: 'Book',
    who: 'Exporter, Chakan',
    title: 'Booked in one request',
    body: 'Three verified forwarders quote for a 40-foot box to Rotterdam. The answers land side by side, and one click awards the job.',
    before: 'Quotes arrive by email in five formats.',
  },
  {
    rail: 'Road',
    who: 'Transporter and driver, Chakan to JNPT',
    title: 'A photo pays the truck',
    body: 'The driver follows a link to Gate 4 and confirms arrival with one geo-tagged photo. That photo is the proof.',
    before: 'The exporter calls the dispatcher, who calls the driver.',
    amount: [18500, 'INR'],
    proof: 'on the gate photo',
  },
  {
    rail: 'Customs',
    who: 'Customs broker, JNPT',
    title: 'Customs sees clean papers',
    body: 'The invoice said 12,400 kg and the packing list 12,850 kg. It was caught and fixed before filing, so customs let the box go.',
    before: 'Customs finds the gap, and the box misses its vessel.',
    amount: [14200, 'INR'],
    proof: 'on the Let Export Order',
  },
  {
    rail: 'Sea',
    who: 'Forwarder and shipping line, JNPT to Rotterdam',
    title: 'Every seat sees the sea',
    body: 'When the Red Sea lane turns amber, everyone knows at the same moment, with each reroute priced in days and money.',
    before: 'The news arrives as a forwarded WhatsApp message.',
    amount: [2140, 'USD'],
    proof: 'when loaded on board',
  },
  {
    rail: 'Paid',
    who: 'Exporter and banks, Duisburg',
    title: 'Paid on the record',
    body: 'Matching papers reach the buyer’s bank in minutes and the letter of credit pays. Everyone was paid on their own proof.',
    before: 'Originals travel by courier, and any gap holds the payment.',
    amount: [186420, 'USD'],
    proof: 'when the papers reach the bank',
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
  const heroOpacity = useTransform(progress, [0.02, 0.1], [1, 0]);
  const heroY = useTransform(progress, [0, 0.1], [0, -50]);
  const paid = (cur: Currency) => RUN.slice(0, ch + 1).reduce((a, c) => a + (c.amount?.[1] === cur ? c.amount[0] : 0), 0);
  const c = RUN[ch];

  return (
    <section ref={sectionRef} id="run" className="relative bg-[#040605] text-white" style={{ height: `${CHAPTERS * 110 + 40}vh` }}>
      <div className="sticky top-0 h-[100dvh] overflow-hidden">
        <div className="absolute inset-0">
          <Suspense fallback={null}>
            <RunScene progress={progress} active={inView} />
          </Suspense>
        </div>
        {/* Copy sits on the scene itself, so the scene darkens under it. */}
        <div aria-hidden className={clsx('pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#040605_4%,rgb(4_6_5/0.75)_24%,transparent_46%)] transition-opacity duration-500 max-md:bg-[linear-gradient(180deg,#040605_38%,transparent_66%)]', ch > 0 && 'opacity-0')} />
        <div aria-hidden className={clsx('pointer-events-none absolute inset-0 bg-[linear-gradient(270deg,#040605_6%,rgb(4_6_5/0.84)_30%,transparent_56%)] transition-opacity duration-500 max-md:bg-[linear-gradient(0deg,#040605_46%,transparent_72%)]', (ch === 0 || ch === 5) && 'md:opacity-0', ch === 0 && 'opacity-0')} />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] bg-[linear-gradient(0deg,#040605_12%,transparent)]" />

        <motion.div style={{ opacity: heroOpacity, y: heroY }} className={clsx('absolute inset-0 z-10 mx-auto flex max-w-[1320px] flex-col justify-center px-8 pb-[12vh] max-md:justify-start max-md:px-4 max-md:pt-24', ch > 0 ? 'invisible' : 'pointer-events-none')}>
          <h1 className="plate-title max-w-[620px] text-[clamp(46px,6vw,96px)] text-balance">Every party on an export, on one record.</h1>
          <p className="mt-6 max-w-[440px] text-[17px] leading-relaxed text-white/85 max-md:text-[15.5px]">Exporter, forwarder, customs broker, transporter and driver run the same shipment together, and each is paid the moment it proves its step.</p>
          <div className="pointer-events-auto mt-8 flex flex-wrap gap-3">
            <button onClick={onEnter} className="lever-btn !h-12 !px-6 !text-[15px]">
              Take a seat <ArrowRight size={17} />
            </button>
            <button onClick={() => onChapter(1)} className="inline-flex h-12 items-center gap-2 rounded-[5px] bg-black/30 px-5 text-[15px] font-semibold text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.35)] transition-colors hover:bg-white/15">
              Run the shipment <ArrowDown size={16} />
            </button>
          </div>
        </motion.div>

        <div className={clsx('pointer-events-none absolute inset-0 z-10 mx-auto flex max-w-[1320px] justify-end px-8 pb-[13vh] max-md:items-end max-md:px-4 max-md:pb-32', ch === 5 ? 'items-end' : 'items-center')}>
          <AnimatePresence mode="wait">
            {ch > 0 && (
              <motion.article key={ch} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.45, ease: EASE }} className={clsx('max-w-full', ch === 5 ? 'grid w-full grid-cols-2 items-end gap-14 max-md:block' : 'w-[430px]')}>
                <div>
                  <p className="text-[14px] text-white/80">{c.who}</p>
                  <h2 className="plate-title mt-3 text-[clamp(36px,4.2vw,62px)] text-balance">{c.title}</h2>
                </div>
                <div>
                  <p className="mt-5 text-[16.5px] leading-relaxed text-white/90 max-md:mt-3 max-md:text-[15px]">{c.body}</p>
                  {c.amount && (
                    <p className="mt-5 flex flex-wrap items-baseline gap-x-3 max-md:mt-3">
                      <span className="num text-[30px] font-semibold text-[#7fdcab] max-md:text-[24px]">{formatMoney(...c.amount)}</span>
                      <span className="text-[15px] text-white/85">paid {c.proof}</span>
                    </p>
                  )}
                  <p className="mt-5 border-t border-white/20 pt-4 text-[14px] text-white/75 max-md:mt-3 max-md:pt-3">
                    <span className="font-semibold text-white">Without it:</span> {lowerFirst(c.before)}
                  </p>
                </div>
              </motion.article>
            )}
          </AnimatePresence>
        </div>

        {/* The run as a scrubber: each stretch fills as you scroll, and jumps when pressed. */}
        <div className="absolute inset-x-0 bottom-0 z-10">
          <div className="mx-auto flex max-w-[1320px] items-end gap-10 px-8 pb-7 max-md:gap-4 max-md:px-4 max-md:pb-4">
            <ol className="flex flex-1 gap-1.5" aria-label="Chapters of the run">
              {RUN.map((r, i) => (
                <li key={r.rail} className="flex-1">
                  <button onClick={() => onChapter(i)} aria-current={i === ch ? 'step' : undefined} className={clsx('block w-full pt-3 text-left text-[13.5px] font-semibold transition-colors max-md:text-[12px]', i === ch ? 'text-white' : 'text-white/70 hover:text-white')}>
                    <span className="mb-2.5 block h-[4px] overflow-hidden rounded-full bg-white/22">
                      <Fill progress={progress} i={i} />
                    </span>
                    {r.rail}
                  </button>
                </li>
              ))}
            </ol>
            <div className="w-[230px] shrink-0 text-right max-lg:hidden">{ch === 0 ? <LiveStrip /> : <Paid inr={paid('INR')} usd={paid('USD')} />}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Fill({ progress, i }: { progress: MotionValue<number>; i: number }) {
  const scaleX = useTransform(progress, [i / CHAPTERS, (i + 1) / CHAPTERS], [0, 1]);
  return <motion.span style={{ scaleX }} className="block h-full origin-left bg-white" />;
}

function Paid({ inr, usd }: { inr: number; usd: number }) {
  return (
    <div className="text-[13px] text-white/75">
      Paid out so far
      <div className="mt-1 flex justify-end gap-4">
        <Count value={inr} currency="INR" />
        <Count value={usd} currency="USD" />
      </div>
    </div>
  );
}

function Count({ value, currency }: { value: number; currency: Currency }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ctl = animate(last.current, value, { duration: 0.8, ease: EASE, onUpdate: (v) => void (el.textContent = formatMoney(Math.round(v), currency)) });
    last.current = value;
    return () => ctl.stop();
  }, [value, currency]);
  return (
    <span ref={ref} className="num text-[19px] font-semibold text-white">
      {formatMoney(0, currency)}
    </span>
  );
}

/** What the live demo shipment is waiting for right now. */
function LiveStrip() {
  const schedule = useSchedule();
  const nowH = useShipment((s) => s.nowH);
  const b = batonAt(schedule, nowH, nowH);
  return (
    <div className="text-left text-[13px] leading-snug text-white/80">
      <span className="flex items-center gap-2">
        <LampDot state="lever" blink />
        <span className="num font-semibold text-white">{SHIPMENT.id}</span>
      </span>
      <span className="mt-1 block">
        With the {lowerFirst(ROLES[b.role].label)}: {lowerFirst(b.task)}
      </span>
    </div>
  );
}
