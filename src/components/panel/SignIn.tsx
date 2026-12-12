import { motion } from 'motion/react';
import { ArrowRight, Route } from 'lucide-react';

import { Logo } from '@/components/hud/TopBar';
import { GlossaryButton } from '@/components/shell/Glossary';
import { ROLES, SHIPMENT } from '@/data/shipment';
import { lowerFirst } from '@/lib/format';
import { batonAt } from '@/lib/schedule';
import { PERSONAS, useCollab, type PersonaId } from '@/store/collab';
import { useSchedule, useShipment } from '@/store/shipment';
import { SeatBadge } from './kit';
import { LampDot, RoutePanel } from './RoutePanel';

/**
 * Sign-in: pick a seat on the shipment. Every seat sees the same record; each has its
 * own levers. The route panel above the seats is live, not a picture of one.
 */
export function SignIn({ onBack }: { onBack?: () => void }) {
  const signIn = useCollab((s) => s.signIn);
  const setTour = useCollab((s) => s.setTour);
  const schedule = useSchedule();
  const nowH = useShipment((s) => s.nowH);
  const baton = batonAt(schedule, nowH, nowH);

  const take = (id: PersonaId, tour = false) => {
    signIn(id);
    if (tour) setTour(0);
    const s = useShipment.getState();
    s.setView('desk');
  };

  return (
    <motion.div
      className="scroll-quiet fixed inset-0 z-[90] overflow-y-auto bg-[var(--enamel)]"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.35 } }}
      style={{
        backgroundImage:
          'radial-gradient(120% 70% at 50% -10%, #f1f2ec 0%, transparent 60%), repeating-linear-gradient(90deg, rgb(28 35 33 / 0.025) 0 1px, transparent 1px 96px), repeating-linear-gradient(0deg, rgb(28 35 33 / 0.02) 0 1px, transparent 1px 96px)',
      }}
    >
      <div className="mx-auto flex min-h-full max-w-[1320px] flex-col px-8 py-8 max-md:px-4">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo />
            <div className="leading-tight">
              <div className="plate-title text-[18px] text-ink">One Shipment</div>
              <div className="text-[12px] text-muted">One digital platform for every party on an export</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <GlossaryButton />
            {onBack && (
              <button onClick={onBack} className="key-btn !h-9 !text-[12.5px]">
                Back to overview
              </button>
            )}
            <span className="stamp max-sm:hidden" data-tone="ink">
              Demo workspace · synthetic data
            </span>
          </div>
        </header>

        <section className="mt-12 grid grid-cols-[1.15fr_1fr] items-end gap-10 max-lg:grid-cols-1 max-lg:gap-6">
          <h1 className="plate-title text-[clamp(44px,6.2vw,92px)] text-ink">
            One export.
            <br />
            Every party.
            <br />
            <span className="text-[var(--lever)]">One record.</span>
          </h1>
          <div className="max-w-[460px] pb-2 text-[15px] leading-relaxed text-[var(--color-ink-2)]">
            The exporter, forwarder, customs broker, transporter and driver work the same shipment from their own seat. Requests, documents, milestones and payments live on
            one record, so nobody re-types, chases, or waits for a courier.
          </div>
        </section>

        {/* The live line: the same route every seat will see. */}
        <div className="glass relative mt-10 overflow-hidden rounded-[8px] px-6 pt-4 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="engraved flex items-center gap-2 !text-[11px] !text-[var(--color-ink-2)]">
              <Route size={14} /> {SHIPMENT.id} · Chakan → Duisburg · live now
            </div>
            <div className="flex items-center gap-2 text-[12.5px] text-muted">
              <LampDot state="lever" blink /> Baton with the <strong className="font-semibold text-ink">{ROLES[baton.role].label}</strong>: {lowerFirst(baton.task)}
            </div>
          </div>
          <RoutePanel role={baton.role} compact />
        </div>

        <h2 className="engraved mt-10 !text-[12px] !text-[var(--color-ink-2)]">Take a seat</h2>
        <ol className="mt-3 grid grid-cols-5 gap-3 max-xl:grid-cols-3 max-md:grid-cols-1">
          {PERSONAS.map((p, i) => {
            const holds = p.role === baton.role && p.id !== 'driver';
            return (
              <motion.li
                key={p.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08 * i, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              >
                <button
                  onClick={() => take(p.id)}
                  className="glass group relative flex h-full w-full flex-col rounded-[8px] p-4 text-left transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--hud-glass-lift)]"
                >
                  <div className="flex items-start justify-between">
                    <SeatBadge id={p.id} size={40} />
                    <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + 0.12 * i, duration: 0.05 }}>
                      <LampDot state={holds ? 'lever' : 'green'} blink={holds} />
                    </motion.span>
                  </div>
                  <div className="mt-4 text-[15px] font-semibold text-ink">{p.person}</div>
                  <div className="text-[12px] text-muted">{p.title}</div>
                  <div className="engraved mt-3 !text-[10px]">{p.id === 'driver' ? 'Driver · magic link' : ROLES[p.role].label}</div>
                  <div className="mt-0.5 text-[12.5px] font-medium text-[var(--color-ink-2)]">{p.org}</div>
                  <p className="mt-3 flex-1 text-[12.5px] leading-snug text-muted">{p.seat}</p>
                  <ul className="mt-3 flex flex-wrap gap-1">
                    {p.levers.map((l) => (
                      <li key={l} className="rounded-[3px] bg-[var(--enamel-deep)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--color-ink-2)]">
                        {l}
                      </li>
                    ))}
                  </ul>
                  <span className="mt-4 flex items-center justify-between border-t border-[var(--color-hairline)] pt-3 text-[13px] font-semibold text-[var(--lever)]">
                    {holds ? 'Holds the baton now' : 'Take this seat'}
                    <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              </motion.li>
            );
          })}
        </ol>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--color-hairline)] pt-6">
          <p className="max-w-[640px] text-[13px] text-muted">
            Judging LogiTHON? The guided path walks one shipment through every seat in about six minutes: fix a document, prove gate-in, clear customs, request and award a
            service, and import orders from a spreadsheet.
          </p>
          <button onClick={() => take('exporter', true)} className="lever-btn">
            Start the guided path <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
