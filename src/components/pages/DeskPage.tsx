import { useEffect, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Camera, CheckCircle2, Clock3, Earth, Inbox, MapPin, MessageSquareWarning, Navigation, Siren, TriangleAlert } from 'lucide-react';

import { NoticeBell, PanelClock, Plate, SeatBadge, SeatMenu } from '@/components/panel/kit';
import { LampDot, RoutePanel } from '@/components/panel/RoutePanel';
import { BookStrip } from '@/components/panel/BookStrip';
import { canSee } from '@/lib/routes';
import { useFlagshipPanel, Feed } from '@/components/hud/WorkspacePanel';
import { primaryAction, type ActionSpec } from '@/components/hud/panelModel';
import { ESCROW, ROLES, SHIPMENT, type Role } from '@/data/shipment';
import { formatDuration, formatStamp } from '@/lib/format';
import { batonAt, escrowStatus, milestoneStatuses } from '@/lib/schedule';
import { SERVICE_META, useCollab, usePersona, type Task } from '@/store/collab';
import { useSchedule, useShipment } from '@/store/shipment';

/**
 * The desk: one seat's view of the shipment. The route panel across the top, then the
 * lever that is this seat's to pull, its tasks and requests, and the live log.
 */
export function DeskPage() {
  const persona = usePersona();
  if (!persona) return null;
  if (persona.id === 'driver') return <DriverDesk />;
  return <SeatDesk role={persona.role} />;
}

function DeskHeader({ children }: { children?: ReactNode }) {
  const persona = usePersona()!;
  const setView = useShipment((s) => s.setView);
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[12.5px] text-muted">
          <span className="num font-semibold text-ink">{SHIPMENT.id}</span>
          <span aria-hidden className="max-sm:hidden">·</span>
          <span className="max-sm:hidden">{SHIPMENT.cargo}</span>
        </div>
        <h1 className="plate-title mt-2 text-[clamp(30px,3.4vw,46px)] text-ink">
          {persona.org.replace(' Pvt Ltd', '')}
          <span className="text-[var(--color-subtle)]"> · {ROLES[persona.role].label}</span>
        </h1>
        {children}
      </div>
      <div className="flex items-center gap-2">
        {canSee(persona.id, 'tower') && (
          <button onClick={() => setView('tower')} className="key-btn !h-10" title="The globe: every corridor, from orbit">
            <Earth size={15} /> Outside view
          </button>
        )}
        <PanelClock />
        <NoticeBell />
        <SeatMenu />
      </div>
    </header>
  );
}

/** Route an action to where it can run: some need the globe. */
function useRun() {
  const s = useShipment();
  return (a: ActionSpec) => {
    if (a.id === 'phone') {
      s.setView('tower');
      setTimeout(() => s.setPhone(true), 350);
      return;
    }
    if (a.id === 'twin') {
      s.setView('tower');
      setTimeout(() => s.startDive(), 500);
      return;
    }
    if (a.id === 'icegate' || a.id === 'ulip') {
      s.setView('integrations');
      return;
    }
    a.onClick();
  };
}

function SeatDesk({ role }: { role: Role }) {
  const model = useFlagshipPanel(role);
  const primary = primaryAction(model);
  const run = useRun();
  const schedule = useSchedule();
  const nowH = useShipment((s) => s.nowH);
  const st = milestoneStatuses(schedule, nowH, nowH);
  const escrow = ESCROW.find((e) => e.id === role)!;
  const esc = escrowStatus(st[escrow.trigger]);
  const baton = batonAt(schedule, nowH, nowH);
  const mine = baton.role === role;
  const delivered = formatStamp(schedule.deliveredH, 'Europe/Berlin').slice(0, 16);

  return (
    <div className="scroll-quiet absolute inset-0 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1480px] px-7 pt-6 pb-12 max-md:px-4">
        <DeskHeader>
          <p className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted">
            <span className="flex items-center gap-2">
              <LampDot state={mine ? 'lever' : 'green'} blink={mine} />
              {mine ? (
                <span>
                  <strong className="font-semibold text-ink">The baton is yours.</strong> {baton.task}.
                </span>
              ) : (
                <span>
                  Baton with the <strong className="font-semibold text-ink">{ROLES[baton.role].label}</strong>: {baton.task.toLowerCase()}.
                </span>
              )}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock3 size={13} /> Delivery Duisburg <span className="num text-ink">{delivered}</span>
            </span>
          </p>
        </DeskHeader>

        <BookStrip role={role} />

        <Plate className="mt-5" screws pad={false}>
          <div className="scroll-quiet overflow-x-auto px-6 pt-5 pb-2 max-md:px-3" tabIndex={0} aria-label="Route panel, scroll sideways on small screens">
            <div className="min-w-[880px]">
              <RoutePanel role={role} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--color-hairline)] px-6 py-3 text-[12px] text-muted">
            <span className="engraved !text-[10px]">Key</span>
            <span className="flex items-center gap-1.5"><LampDot state="green" /> Done</span>
            <span className="flex items-center gap-1.5"><LampDot state="lever" /> Yours to move</span>
            <span className="flex items-center gap-1.5"><LampDot state="white" /> Next, someone else</span>
            <span className="flex items-center gap-1.5"><LampDot state="amber" /> At risk</span>
            <span className="flex items-center gap-1.5"><LampDot state="red" /> Blocked</span>
            <span className="flex items-center gap-1.5"><LampDot state="off" /> Not yet</span>
          </div>
        </Plate>

        <div className="mt-5 grid grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,0.95fr)] gap-5 max-xl:grid-cols-2 max-lg:grid-cols-1">
          {/* The lever. */}
          <Plate title="Your lever" meta={mine ? 'The shipment is waiting on this seat.' : `Next for you: ${model.next.toLowerCase()}.`}>
            {model.alerts.map((a) => (
              <div key={a.id} className="mb-4 flex gap-3 rounded-[6px] bg-[var(--color-crimson-soft)] p-3">
                <TriangleAlert size={16} className="mt-0.5 shrink-0 text-[var(--color-crimson)]" />
                <div className="text-[13px]">
                  <div className="font-semibold text-[var(--color-crimson)]">{a.title}</div>
                  <div className="mt-0.5 text-[var(--color-ink-2)]">{a.detail}</div>
                </div>
              </div>
            ))}
            {primary ? (
              <button onClick={() => run(primary)} className="lever-btn h-[52px] w-full justify-between text-[15px]">
                <span className="flex items-center gap-2.5">{primary.icon}{primary.label}</span>
                <ArrowRight size={18} />
              </button>
            ) : (
              <div className="well flex items-center gap-3 px-4 py-3.5 text-[13px] text-muted">
                <CheckCircle2 size={17} className="text-[var(--color-emerald)]" /> Nothing waits on you right now. The panel will light your lamp when it does.
              </div>
            )}
            <ul className="mt-4 divide-y divide-[var(--color-hairline)]">
              {model.actions
                .filter((a) => a !== primary)
                .map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="flex min-w-0 items-center gap-2.5 text-[13px] text-[var(--color-ink-2)]">
                      <span className="text-muted">{a.icon}</span>
                      <span className="truncate">{a.label}</span>
                    </span>
                    {a.done ? (
                      <span className="stamp shrink-0" data-tone="green">Done</span>
                    ) : a.disabled ? (
                      <span className="shrink-0 text-right text-[11.5px] text-subtle">{a.disabled}</span>
                    ) : (
                      <button onClick={() => run(a)} className="key-btn shrink-0 !h-8 !text-[12px]">
                        Open
                      </button>
                    )}
                  </li>
                ))}
            </ul>
            <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-[6px] bg-[var(--color-hairline)]">
              {model.kpis.map((k) => (
                <div key={k.key} className="bg-[var(--hud-raised)] px-3 py-2.5">
                  <div className="engraved !text-[9.5px]">{k.label}</div>
                  <div className={clsx('mt-0.5 text-[13.5px] font-semibold', k.mono && 'num')} style={{ color: k.tone ? `var(--tone-text-${k.tone})` : 'var(--color-ink)' }}>
                    {k.value}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between rounded-[6px] border border-dashed border-[var(--color-hairline)] px-3 py-2.5">
              <div className="text-[12.5px] text-muted">
                Escrow for this seat <span className="num font-semibold text-ink">{escrow.amount}</span> · {escrow.triggerLabel}
              </div>
              <span className="stamp" data-tone={esc === 'released' ? 'green' : esc === 'blocked' ? 'red' : 'ink'}>
                {esc === 'released' ? 'Released' : esc === 'blocked' ? 'Blocked' : 'Locked'}
              </span>
            </div>
          </Plate>

          <TasksPlate role={role} />

          <div className="flex flex-col gap-5 max-xl:col-span-2 max-lg:col-span-1">
            <RequestsPlate role={role} />
            <Plate title="Live log" meta="Every party, every connector, newest first.">
              <div className="[&_h3]:hidden [&_ol]:!rounded-[6px] [&_ol]:!bg-[var(--hud-raised)]">
                <Feed />
              </div>
            </Plate>
          </div>
        </div>
      </div>
    </div>
  );
}

const STATUS_LAMP: Record<Task['status'], { lamp: 'green' | 'amber' | 'red' | 'white' | 'lever'; label: string }> = {
  assigned: { lamp: 'lever', label: 'Assigned' },
  acknowledged: { lamp: 'white', label: 'Acknowledged' },
  in_progress: { lamp: 'amber', label: 'In progress' },
  done: { lamp: 'green', label: 'Done' },
  query: { lamp: 'red', label: 'Query raised' },
};

/** Wall-clock milliseconds, refreshed every 30 s, so due times stay pure in render. */
function useWallClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function TaskRow({ t, canAct }: { t: Task; canAct: boolean }) {
  const setStatus = useCollab((s) => s.setTaskStatus);
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState('');
  const now = useWallClock();
  const overdue = t.status !== 'done' && t.dueAt < now;
  const dueIn = (t.dueAt - now) / 3_600_000;
  const meta = STATUS_LAMP[t.status];
  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        <LampDot state={overdue ? 'red' : meta.lamp} blink={t.status === 'assigned' && canAct} className="mt-1" />
        <div className="min-w-0 flex-1">
          <div className={clsx('text-[13.5px] leading-snug font-semibold', t.status === 'done' ? 'text-muted line-through decoration-[var(--color-hairline)]' : 'text-ink')}>{t.title}</div>
          <div className="mt-0.5 text-[12px] leading-snug text-muted">{t.detail}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-subtle">
            <span>{ROLES[t.assignee].label}</span>
            <span className={clsx('num', overdue && 'font-semibold text-[var(--color-crimson)]')}>{t.status === 'done' ? 'closed' : overdue ? `overdue ${formatDuration(-dueIn)}` : `due in ${formatDuration(dueIn)}`}</span>
            <span>{meta.label}</span>
          </div>
          {t.notes.length > 0 && <div className="mt-1.5 text-[12px] text-[var(--color-ink-2)] italic">“{t.notes[t.notes.length - 1].text}”</div>}
          {canAct && t.status !== 'done' && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {t.status === 'assigned' && (
                <button onClick={() => setStatus(t.id, 'acknowledged', 'Acknowledged.')} className="key-btn !h-8 !text-[12px]">
                  Acknowledge
                </button>
              )}
              {(t.status === 'acknowledged' || t.status === 'query') && (
                <button onClick={() => setStatus(t.id, 'in_progress')} className="key-btn !h-8 !text-[12px]">
                  Start
                </button>
              )}
              <button onClick={() => setStatus(t.id, 'done', 'Completed and proof attached.')} className="key-btn !h-8 !text-[12px]">
                Mark done
              </button>
              <button onClick={() => setAsking((a) => !a)} className="key-btn !h-8 !text-[12px]">
                <MessageSquareWarning size={13} /> Raise a query
              </button>
            </div>
          )}
          <AnimatePresence>
            {asking && (
              <motion.form
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!text.trim()) return;
                  setStatus(t.id, 'query', text.trim());
                  setText('');
                  setAsking(false);
                }}
              >
                <div className="mt-2 flex gap-2">
                  <input autoFocus value={text} onChange={(e) => setText(e.target.value)} className="field" placeholder="What is unclear or missing?" aria-label="Query" />
                  <button className="key-btn shrink-0">Send</button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </li>
  );
}

function TasksPlate({ role }: { role: Role }) {
  const tasks = useCollab((s) => s.tasks);
  const setView = useShipment((s) => s.setView);
  const mine = tasks.filter((t) => t.assignee === role).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.dueAt - b.dueAt);
  const open = mine.filter((t) => t.status !== 'done').length;
  return (
    <Plate
      title="Assigned to you"
      meta={open ? `${open} open · acknowledge so the sender knows it landed` : 'All clear'}
      action={
        <button onClick={() => setView('requests')} className="text-[12px] font-semibold text-[var(--lever)] hover:underline">
          All tasks
        </button>
      }
    >
      {mine.length === 0 ? (
        <p className="text-[13px] text-muted">No tasks for this seat.</p>
      ) : (
        <ol className="-my-3 divide-y divide-[var(--color-hairline)]">
          {mine.slice(0, 5).map((t) => (
            <TaskRow key={t.id} t={t} canAct />
          ))}
        </ol>
      )}
    </Plate>
  );
}

function RequestsPlate({ role }: { role: Role }) {
  const requests = useCollab((s) => s.requests);
  const setView = useShipment((s) => s.setView);
  const persona = usePersona()!;
  const list =
    role === 'exporter'
      ? requests.filter((r) => r.status !== 'cancelled')
      : requests.filter((r) => SERVICE_META[r.service].role === role && r.status !== 'cancelled');
  return (
    <Plate
      title={role === 'exporter' ? 'Your requests' : 'Requests for you'}
      meta={role === 'exporter' ? 'Quotes arriving from the network' : 'Exporters asking for your service'}
      action={
        <button onClick={() => setView('requests')} className="key-btn !h-8 !text-[12px]">
          <Inbox size={13} /> {role === 'exporter' ? 'New request' : 'Open inbox'}
        </button>
      }
    >
      {list.length === 0 ? (
        <p className="text-[13px] text-muted">Nothing open.</p>
      ) : (
        <ul className="-my-2 divide-y divide-[var(--color-hairline)]">
          {list.slice(0, 4).map((r) => {
            const answered = r.responses.some((x) => x.seat === persona.id);
            const quotes = r.responses.filter((x) => x.kind === 'quote').length;
            return (
              <li key={r.id}>
                <button onClick={() => setView('requests')} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <LampDot state={r.status === 'awarded' ? 'green' : role !== 'exporter' && !answered ? 'lever' : 'white'} blink={role !== 'exporter' && !answered && r.status === 'open'} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">
                      {SERVICE_META[r.service].label} · {r.to.split(' (')[0]}
                    </span>
                    <span className="num block text-[11.5px] text-subtle">
                      {r.ref} · {r.status === 'awarded' ? `awarded to ${r.awardedTo}` : `${quotes} quote${quotes === 1 ? '' : 's'}`}
                    </span>
                  </span>
                  <ArrowRight size={14} className="text-muted" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Plate>
  );
}

/* --- Driver: the magic link ---------------------------------------------------------------- */

function DriverDesk() {
  const gateIn = useShipment((s) => s.actuals.gateIn);
  const driving = useShipment((s) => s.driving);
  const confirm = useShipment((s) => s.confirmGateIn);
  const pushToast = useShipment((s) => s.pushToast);
  const schedule = useSchedule();
  const nowH = useShipment((s) => s.nowH);
  const highway = useShipment((s) => s.highway);
  const tasks = useCollab((s) => s.tasks).filter((t) => t.assignee === 'transporter');
  const notify = useCollab((s) => s.notify);
  const [reported, setReported] = useState(false);
  const eta = Math.max(0, schedule.gateInH - nowH);

  return (
    <div className="scroll-quiet absolute inset-0 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1180px] px-7 pt-6 pb-12 max-md:px-4">
        <DeskHeader>
          <p className="mt-2 text-[13px] text-muted">The magic link the dispatcher sent to {SHIPMENT.driver}. It opens in any phone browser; nothing to install.</p>
        </DeskHeader>
        <div className="mt-6 grid grid-cols-[400px_1fr] gap-8 max-lg:grid-cols-1">
          <div className="mx-auto w-[372px] rounded-[44px] bg-[#1c2321] p-3 shadow-[0_40px_80px_-30px_rgb(28_35_33/0.6),inset_0_0_0_2px_#3a423f] max-md:w-full max-md:rounded-[10px] max-md:p-0 max-md:shadow-[var(--hud-glass-lift)]">
            <div className="overflow-hidden rounded-[34px] bg-[var(--plate-hi)] max-md:rounded-[10px]">
              <div className="flex items-center justify-between bg-[#1c2321] px-6 pt-3 pb-3 text-[11px] text-white/70">
                <span className="num">sahyadri.link/g/0482</span>
                <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[var(--lamp-green)]" /> secure</span>
              </div>
              <div className="p-5">
                <div className="flex items-center gap-3">
                  <SeatBadge id="driver" size={40} />
                  <div className="leading-tight">
                    <div className="text-[15px] font-semibold">Namaste, Ramesh</div>
                    <div className="num text-[12px] text-muted">{SHIPMENT.truck} · {SHIPMENT.container}</div>
                  </div>
                </div>
                <div className="well mt-4 p-4">
                  <div className="engraved !text-[10px]">Deliver to</div>
                  <div className="mt-1 text-[17px] font-semibold">JNPT · Gate 4</div>
                  <div className="mt-1 flex items-center gap-2 text-[13px] text-muted">
                    <Navigation size={13} /> {gateIn !== undefined ? 'Arrived' : `ETA ${formatDuration(eta)}`} {highway === 'active' && <span className="font-semibold text-[var(--color-crimson)]">· ghat closed</span>}
                  </div>
                  <div className="num mt-1 text-[12px] text-subtle">Pre-gate token PG-0482 · e-Way Bill valid</div>
                </div>
                <div className="mt-4 space-y-2.5">
                  <DriverStep done label="Picked up at Chakan" sub="Seal ES-8842117 photographed" />
                  <DriverStep done label="e-Way Bill attached" sub={SHIPMENT.ewayBill} />
                  <DriverStep done={gateIn !== undefined} active={gateIn === undefined} label="Gate-in at JNPT" sub={gateIn !== undefined ? 'Photo geo-tagged · escrow released' : 'Take the gate photo when the boom lifts'} />
                </div>
                {gateIn === undefined ? (
                  <button onClick={confirm} disabled={driving} className="lever-btn mt-5 h-14 w-full text-[15px]">
                    <Camera size={18} /> {driving ? 'Driving to the gate…' : 'Upload gate photo & confirm arrival'}
                  </button>
                ) : (
                  <div className="mt-5 flex items-center justify-center gap-2 py-3">
                    <span className="stamp" data-tone="green">Gate-in verified · ₹18,500 released</span>
                  </div>
                )}
                <button
                  disabled={reported}
                  onClick={() => {
                    setReported(true);
                    pushToast({ tone: 'amber', title: 'Hazard reported', body: 'Unmarked barricade, Khalapur km 38. Shared with Sahyadri dispatch and the exporter.' });
                    notify({ kind: 'exception', title: 'Driver reported a hazard on NE-4', body: 'Unmarked barricade at Khalapur km 38. Speed reduced; ETA unchanged.', to: ['transporter', 'exporter'], link: '/' });
                  }}
                  className="key-btn mt-3 h-11 w-full"
                >
                  <Siren size={15} /> {reported ? 'Hazard reported, thank you' : 'Report a road hazard'}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-5">
            <Plate title="What the dispatcher sees" meta="The driver's taps land on the shipment record as events.">
              <RoutePanel role="transporter" compact />
            </Plate>
            <Plate title="Trip tasks">
              <ol className="-my-3 divide-y divide-[var(--color-hairline)]">
                {tasks.map((t) => (
                  <TaskRow key={t.id} t={t} canAct />
                ))}
              </ol>
            </Plate>
            <Plate title="Why a link, not an app" pad>
              <ul className="space-y-2 text-[13px] text-[var(--color-ink-2)]">
                <li className="flex gap-2"><MapPin size={15} className="mt-0.5 shrink-0 text-muted" /> Works on any phone, on 2G, in Marathi, Hindi or English.</li>
                <li className="flex gap-2"><Camera size={15} className="mt-0.5 shrink-0 text-muted" /> The gate photo is the proof that releases the transporter's escrow.</li>
                <li className="flex gap-2"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-muted" /> Expires when the trip closes. No login, no password, no install.</li>
              </ul>
            </Plate>
          </div>
        </div>
      </div>
    </div>
  );
}

function DriverStep({ label, sub, done, active }: { label: string; sub: string; done?: boolean; active?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <LampDot state={done ? 'green' : active ? 'lever' : 'off'} blink={active} className="mt-1" />
      <div>
        <div className="text-[13.5px] font-semibold">{label}</div>
        <div className="text-[12px] text-muted">{sub}</div>
      </div>
    </div>
  );
}

export default DeskPage;
