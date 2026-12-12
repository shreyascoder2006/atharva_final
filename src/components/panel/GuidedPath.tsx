import { useEffect } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, X } from 'lucide-react';

import type { ViewId } from '@/lib/routes';
import { PERSONA_BY_ID, useCollab, type CollabState, type PersonaId } from '@/store/collab';
import { useShipment, type ShipmentState } from '@/store/shipment';
import { SeatBadge } from './kit';
import { LampDot } from './RoutePanel';

/**
 * The guided path for judges: one shipment through every seat, each step done for real
 * in the product. A step lights green when the record shows it happened, however it was
 * done, so the path never drifts from the state.
 */
interface Step {
  seat: PersonaId;
  view: ViewId;
  title: string;
  how: string;
  done: (s: ShipmentState, c: CollabState) => boolean;
}

const STEPS: Step[] = [
  { seat: 'exporter', view: 'desk', title: 'Fix the 450 kg mismatch', how: 'Press your lever: Document X-Ray reconciles the invoice against the weighbridge and re-hashes the e-BL.', done: (s) => s.docsVerified },
  { seat: 'driver', view: 'desk', title: 'Prove gate-in from the phone', how: 'Upload the gate photo. The transporter’s ₹18,500 releases from escrow and the baton moves on.', done: (s) => s.actuals.gateIn !== undefined },
  { seat: 'broker', view: 'desk', title: 'Secure the Let Export Order', how: 'File for clearance. LEO lights green on every seat and the CHA is paid on proof.', done: (s) => s.actuals.leo !== undefined },
  { seat: 'exporter', view: 'requests', title: 'Ask for a customs quote', how: 'New service request, Export customs clearance, invite two providers, send.', done: (_, c) => c.requests.some((r) => r.service === 'customs_clearance') },
  { seat: 'broker', view: 'requests', title: 'Quote it from the broker’s seat', how: 'The request is in the CHA’s inbox. Send a price.', done: (_, c) => c.requests.some((r) => r.service === 'customs_clearance' && r.responses.some((x) => x.seat === 'broker')) },
  { seat: 'exporter', view: 'requests', title: 'Award the work', how: 'Compare the answers side by side and award one. A task opens for the winner.', done: (_, c) => c.requests.some((r) => r.service === 'customs_clearance' && r.status === 'awarded') },
  { seat: 'exporter', view: 'integrations', title: 'Import orders from a spreadsheet', how: 'Connections → Load the sample file → Import. Each order can become a request.', done: (_, c) => c.orders.length > 0 },
];

export function GuidedPath() {
  const step = useCollab((s) => s.tourStep);
  const setTour = useCollab((s) => s.setTour);
  const signIn = useCollab((s) => s.signIn);
  const collab = useCollab();
  const ship = useShipment();
  const persona = useCollab((s) => s.persona);

  const status = STEPS.map((st) => st.done(ship, collab));
  const current = step === null ? -1 : status.findIndex((d) => !d);
  useEffect(() => {
    if (step !== null && current !== -1 && current !== step) setTour(current);
  }, [current, step, setTour]);

  const go = (i: number) => {
    const st = STEPS[i];
    signIn(st.seat);
    useShipment.getState().setView(st.view);
  };

  return (
    <AnimatePresence>
      {step !== null && (
        <motion.aside
          aria-label="Guided path"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="glass-strong fixed bottom-4 left-[calc(var(--rail)+16px)] z-[70] w-[360px] overflow-hidden rounded-[8px] max-md:right-3 max-md:bottom-[calc(var(--navb)+12px)] max-md:left-3 max-md:w-auto"
          style={{ boxShadow: 'var(--hud-glass-lift)' }}
        >
          <div className="flex items-center justify-between bg-[#1c2321] px-4 py-2.5 text-white">
            <span className="engraved !text-[10.5px] !text-white/85 ![text-shadow:none]">Guided path · {status.filter(Boolean).length} of {STEPS.length}</span>
            <button onClick={() => setTour(null)} aria-label="Close the guided path" className="text-white/70 hover:text-white">
              <X size={15} />
            </button>
          </div>
          <ol className="scroll-quiet max-h-[52vh] overflow-y-auto p-2">
            {STEPS.map((st, i) => {
              const active = i === current;
              return (
                <li key={i}>
                  <button onClick={() => go(i)} className={clsx('flex w-full items-start gap-3 rounded-[5px] px-2.5 py-2 text-left', active ? 'bg-white/80' : 'hover:bg-white/50')}>
                    <LampDot state={status[i] ? 'green' : active ? 'lever' : 'off'} blink={active} className="mt-1" />
                    <span className="min-w-0 flex-1">
                      <span className={clsx('block text-[13px] font-semibold', status[i] ? 'text-muted' : 'text-ink')}>{st.title}</span>
                      {active && <span className="mt-0.5 block text-[12px] leading-snug text-muted">{st.how}</span>}
                    </span>
                    <SeatBadge id={st.seat} size={22} />
                  </button>
                </li>
              );
            })}
          </ol>
          {current !== -1 ? (
            persona !== STEPS[current].seat || useShipment.getState().view !== STEPS[current].view ? (
              <div className="border-t border-[var(--color-hairline)] p-3">
                <button onClick={() => go(current)} className="lever-btn w-full">
                  Sit as {PERSONA_BY_ID[STEPS[current].seat].person} <ArrowRight size={15} />
                </button>
              </div>
            ) : null
          ) : (
            <div className="border-t border-[var(--color-hairline)] p-3 text-center">
              <span className="stamp" data-tone="green">Path complete</span>
              <p className="mt-2 text-[12.5px] text-muted">Every seat touched the same record. Open the outside view to see it on the globe.</p>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
