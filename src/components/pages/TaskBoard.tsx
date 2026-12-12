import { useEffect, useState, type DragEvent } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { Check, MessageCircleQuestion, Play, Plus, ThumbsUp } from 'lucide-react';

import { Plate } from '@/components/panel/kit';
import { LampDot, type LampState } from '@/components/panel/RoutePanel';
import { ROLE_ORDER, ROLES, type Role } from '@/data/shipment';
import { formatAgo, formatDuration } from '@/lib/format';
import { PERSONA_BY_ID, useCollab, usePersona, type Task, type TaskStatus } from '@/store/collab';

const HOUR = 3_600_000;

const LANES: { id: TaskStatus; label: string }[] = [
  { id: 'assigned', label: 'Assigned' },
  { id: 'acknowledged', label: 'Acknowledged' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'query', label: 'Question raised' },
  { id: 'done', label: 'Done' },
];

const lampOf = (t: Task, now: number): LampState => (t.status === 'done' ? 'green' : t.dueAt < now ? 'red' : t.dueAt - now < 8 * HOUR ? 'amber' : 'white');

/**
 * Everyone's work on the shipment. A due rail on top shows what lands when; below it,
 * cards move between stages by dragging, or with the buttons on the card.
 */
export function TaskBoard() {
  const persona = usePersona()!;
  const tasks = useCollab((s) => s.tasks);
  const setStatus = useCollab((s) => s.setTaskStatus);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const [mine, setMine] = useState(false);
  const [composing, setComposing] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const list = mine ? tasks.filter((t) => t.assignee === persona.role) : tasks;
  const open = list.filter((t) => t.status !== 'done');

  const drop = (to: TaskStatus) => {
    const t = tasks.find((x) => x.id === drag);
    setDrag(null);
    setOver(null);
    if (!t || t.status === to) return;
    // A question needs its words first, so dropping there opens the question box.
    if (to === 'query') setAsking(t.id);
    else setStatus(t.id, to, to === 'done' ? 'Completed and proof attached.' : to === 'acknowledged' ? 'Acknowledged.' : undefined);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="well inline-flex gap-0.5 p-0.5" role="radiogroup" aria-label="Whose tasks">
          {(
            [
              [false, 'Whole shipment'],
              [true, 'Assigned to me'],
            ] as const
          ).map(([v, l]) => (
            <button key={l} role="radio" aria-checked={mine === v} onClick={() => setMine(v)} className={clsx('h-9 rounded-[5px] px-3.5 text-[13px] font-semibold transition-colors', mine === v ? 'bg-white text-ink shadow-[0_1px_2px_rgb(28_35_33/0.22)]' : 'text-muted hover:text-ink')}>
              {l}
            </button>
          ))}
        </div>
        <button onClick={() => setComposing((c) => !c)} aria-expanded={composing} className="lever-btn !h-10">
          <Plus size={15} /> Assign a task
        </button>
      </div>
      <AnimatePresence>{composing && <NewTask onDone={() => setComposing(false)} />}</AnimatePresence>

      <DueRail tasks={open} now={now} focus={focus} onFocus={setFocus} />

      <div className="scroll-quiet -mx-1 overflow-x-auto px-1 pb-2">
        <div className="grid min-w-[1060px] grid-cols-5 gap-3">
          {LANES.map((l) => {
            const items = list.filter((t) => t.status === l.id).sort((a, b) => a.dueAt - b.dueAt);
            return (
              <section
                key={l.id}
                aria-label={l.label}
                onDragOver={(e: DragEvent) => {
                  if (!drag) return;
                  e.preventDefault();
                  setOver(l.id);
                }}
                onDragLeave={() => setOver((o) => (o === l.id ? null : o))}
                onDrop={() => drop(l.id)}
                className={clsx('flex min-h-[260px] flex-col rounded-[8px] p-2 transition-colors', over === l.id ? 'bg-[rgb(39_71_184/0.1)] shadow-[inset_0_0_0_2px_var(--lever)]' : 'bg-[rgb(28_35_33/0.055)]')}
              >
                <h2 className="flex items-center justify-between px-2 pt-1.5 pb-2.5 text-[13px] font-semibold text-ink">
                  {l.label} <span className="num font-medium text-subtle">{items.length}</span>
                </h2>
                <ol className="flex flex-1 flex-col gap-2">
                  {items.map((t) => (
                    <TaskCard
                      key={t.id}
                      t={t}
                      now={now}
                      canAct={t.assignee === persona.role}
                      lit={focus === t.id}
                      dragging={drag === t.id}
                      asking={asking === t.id}
                      onAsk={(v) => setAsking(v ? t.id : null)}
                      onDrag={(v) => setDrag(v ? t.id : null)}
                      onHover={(v) => setFocus(v ? t.id : null)}
                    />
                  ))}
                  {items.length === 0 && <li className="grid flex-1 place-items-center px-3 py-6 text-center text-[12px] text-subtle">{drag ? 'Drop here' : 'Empty'}</li>}
                </ol>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** The next two days, with every open task standing on the hour it is due. */
function DueRail({ tasks, now, focus, onFocus }: { tasks: Task[]; now: number; focus: string | null; onFocus: (id: string | null) => void }) {
  const SPAN = 48;
  const late = tasks.filter((t) => t.dueAt < now).length;
  const soon = tasks.filter((t) => t.dueAt >= now && t.dueAt < now + SPAN * HOUR).length;
  const x = (t: Task) => Math.max(0, Math.min(1, (t.dueAt - now) / (SPAN * HOUR)));
  const on = tasks.find((t) => t.id === focus) ?? [...tasks].sort((a, b) => a.dueAt - b.dueAt)[0];
  return (
    <section className="rounded-[8px] bg-[var(--graphite)] px-6 pt-4 pb-4 text-white" aria-label="Due in the next 48 hours">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-[15px] font-semibold">{tasks.length === 0 ? 'Nothing open' : late ? `${late} overdue, ${soon} more in the next two days` : `${soon} due in the next two days`}</h2>
        {on && (
          <p className="text-[13px] text-white/75">
            {on.title}, <span className="text-white">{ROLES[on.assignee].label.toLowerCase()}</span>,{' '}
            <span className="num text-white">{on.dueAt < now ? `${formatDuration((now - on.dueAt) / HOUR)} late` : `in ${formatDuration((on.dueAt - now) / HOUR)}`}</span>
          </p>
        )}
      </div>
      <div className="relative mt-6 mb-7 h-[3px] rounded-full bg-white/16">
        <div className="absolute inset-y-0 left-0 rounded-full bg-[#ffb31f]" style={{ width: `${(8 / SPAN) * 100}%` }} title="Due within 8 hours" />
        {[0, 6, 12, 24, 36, 48].map((m) => (
          <span key={m} className="absolute top-0 h-[9px] w-px bg-white/30" style={{ left: `${(m / SPAN) * 100}%` }}>
            <span className={clsx('num absolute top-4 text-[11px] whitespace-nowrap text-white/65', m === 0 ? 'left-0' : m === 48 ? 'right-0' : '-translate-x-1/2')}>{m === 0 ? 'Now' : `${m} h`}</span>
          </span>
        ))}
        {tasks.map((t) => {
          const lamp = lampOf(t, now);
          return (
            <button
              key={t.id}
              onPointerEnter={() => onFocus(t.id)}
              onPointerLeave={() => onFocus(null)}
              onFocus={() => onFocus(t.id)}
              onBlur={() => onFocus(null)}
              aria-label={`${t.title}, ${t.dueAt < now ? 'overdue' : `due in ${formatDuration((t.dueAt - now) / HOUR)}`}`}
              className="group absolute top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center outline-none"
              style={{ left: `${x(t) * 100}%` }}
            >
              <span
                className="grid h-[26px] w-[26px] place-items-center rounded-full text-[10px] font-bold text-[#1c2321] shadow-[0_0_0_3px_#1c2321] transition-transform group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-white"
                style={{ background: lamp === 'red' ? '#ff8478' : lamp === 'amber' ? '#ffc14d' : '#f4f1e6', transform: focus === t.id ? 'scale(1.25)' : undefined }}
              >
                {ROLES[t.assignee].initials}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function TaskCard({ t, now, canAct, lit, dragging, asking, onAsk, onDrag, onHover }: { t: Task; now: number; canAct: boolean; lit: boolean; dragging: boolean; asking: boolean; onAsk: (v: boolean) => void; onDrag: (v: boolean) => void; onHover: (v: boolean) => void }) {
  const setStatus = useCollab((s) => s.setTaskStatus);
  const [text, setText] = useState('');
  const late = t.status !== 'done' && t.dueAt < now;
  const last = t.notes[t.notes.length - 1];
  const left = (t.dueAt - now) / HOUR;
  const run = Math.max(0, Math.min(1, (now - t.createdAt) / (t.dueAt - t.createdAt)));
  return (
    <motion.li layout layoutId={`task-${t.id}`} transition={{ type: 'spring', stiffness: 420, damping: 36 }} onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)}>
      <div
        draggable={canAct && !asking}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', t.id);
          onDrag(true);
        }}
        onDragEnd={() => onDrag(false)}
        className={clsx('rounded-[6px] bg-[var(--plate-hi)] px-3.5 pt-3 pb-3 transition-shadow', canAct && 'cursor-grab active:cursor-grabbing', dragging && 'opacity-40', lit ? 'shadow-[0_0_0_2px_var(--graphite),0_14px_28px_-14px_rgb(28_35_33/0.6)]' : 'shadow-[0_1px_2px_rgb(28_35_33/0.16),0_8px_18px_-14px_rgb(28_35_33/0.5)]')}
      >
        <div className="flex items-start gap-2">
          <LampDot state={lampOf(t, now)} blink={late || (t.status === 'assigned' && canAct)} className="mt-[5px]" />
          <h3 className={clsx('text-[13.5px] leading-snug font-semibold', t.status === 'done' ? 'text-muted' : 'text-ink')}>{t.title}</h3>
        </div>
        <p className="mt-1.5 text-[12px] leading-snug text-muted">{t.detail}</p>
        {last && (
          <p className="mt-2 rounded-[4px] bg-[rgb(28_35_33/0.05)] px-2.5 py-1.5 text-[12px] leading-snug text-[var(--color-ink-2)]">
            <span className="font-semibold">{PERSONA_BY_ID[last.by].person.split(' ')[0]}</span>: {last.text}
          </p>
        )}
        {t.status !== 'done' && (
          <div className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-[rgb(28_35_33/0.1)]">
            <div className="h-full rounded-full" style={{ width: `${run * 100}%`, background: late ? 'var(--color-crimson)' : left < 8 ? '#d08a00' : '#7d8782' }} />
          </div>
        )}
        <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-subtle">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--graphite)] text-[8.5px] font-bold text-white">{ROLES[t.assignee].initials}</span>
            <span className="truncate">{ROLES[t.assignee].label}</span>
          </span>
          <span className={clsx('num shrink-0', late && 'font-semibold text-[var(--color-crimson)]')}>{t.status === 'done' ? `closed ${formatAgo((now - (last?.at ?? t.dueAt)) / HOUR)}` : late ? `${formatDuration(-left)} late` : formatDuration(left)}</span>
        </div>
        {canAct && t.status !== 'done' && !asking && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {t.status === 'assigned' ? (
              <button onClick={() => setStatus(t.id, 'acknowledged', 'Acknowledged.')} className="key-btn !h-8 !px-2.5 !text-[12px]">
                <ThumbsUp size={13} /> Acknowledge
              </button>
            ) : t.status !== 'in_progress' ? (
              <button onClick={() => setStatus(t.id, 'in_progress')} className="key-btn !h-8 !px-2.5 !text-[12px]">
                <Play size={13} /> Start
              </button>
            ) : null}
            <button onClick={() => setStatus(t.id, 'done', 'Completed and proof attached.')} className="key-btn !h-8 !px-2.5 !text-[12px]">
              <Check size={13} /> Done
            </button>
            <button onClick={() => onAsk(true)} className="grid h-8 w-8 place-items-center rounded-[5px] text-muted hover:bg-black/5 hover:text-ink" aria-label="Raise a question" title="Raise a question">
              <MessageCircleQuestion size={15} />
            </button>
          </div>
        )}
        {asking && (
          <form
            className="mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              setStatus(t.id, 'query', text.trim());
              setText('');
              onAsk(false);
            }}
          >
            <input autoFocus value={text} onChange={(e) => setText(e.target.value)} className="field" placeholder="What is unclear or missing?" aria-label="Question" />
            <div className="mt-2 flex gap-1.5">
              <button className="key-btn !h-8 !text-[12px]">Send question</button>
              <button type="button" onClick={() => onAsk(false)} className="h-8 px-2 text-[12px] font-semibold text-muted hover:text-ink">
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </motion.li>
  );
}

function NewTask({ onDone }: { onDone: () => void }) {
  const createTask = useCollab((s) => s.createTask);
  const persona = usePersona()!;
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [assignee, setAssignee] = useState<Role>(persona.role === 'exporter' ? 'forwarder' : 'exporter');
  const [hours, setHours] = useState('24');
  return (
    <motion.form
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className="overflow-hidden"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        createTask({ shipmentRef: 'SHP-2611-0482', title: title.trim(), detail: detail.trim() || 'No further detail.', assignee, createdBy: persona.id, dueAt: Date.now() + Math.max(1, Number(hours) || 24) * HOUR });
        onDone();
      }}
    >
      <Plate>
        <div className="grid grid-cols-[1.4fr_1.4fr_180px_120px_auto] items-end gap-3 max-lg:grid-cols-1">
          <label className="block">
            <span className="mb-1 block text-[12px] text-muted">Task</span>
            <input autoFocus className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Share the fumigation certificate" />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] text-muted">What done looks like</span>
            <input className="field" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Signed PDF on the shipment record" />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] text-muted">Assign to</span>
            <select className="field" value={assignee} onChange={(e) => setAssignee(e.target.value as Role)}>
              {ROLE_ORDER.map((r) => (
                <option key={r} value={r}>
                  {ROLES[r].label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] text-muted">Due in hours</span>
            <input className="field num" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value.replace(/\D/g, ''))} />
          </label>
          <button disabled={!title.trim()} className="lever-btn !h-9 disabled:opacity-50">
            Assign
          </button>
        </div>
      </Plate>
    </motion.form>
  );
}
