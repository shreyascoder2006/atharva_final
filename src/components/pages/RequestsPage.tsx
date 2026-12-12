import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { Award, BadgeCheck, CircleHelp, Plus, Send, X } from 'lucide-react';

import { NoticeBell, PanelClock, Plate, SeatMenu } from '@/components/panel/kit';
import { LampDot } from '@/components/panel/RoutePanel';
import { TaskRow } from '@/components/pages/DeskPage';
import { PROVIDERS } from '@/data/providers';
import { ROLE_ORDER, ROLES, type Role } from '@/data/shipment';
import { scoreProvider } from '@/autopilot/matching';
import { PERSONA_BY_ID, SERVICE_META, useCollab, usePersona, type ServiceKind, type ServiceRequest, type Task, type TaskStatus } from '@/store/collab';

type Tab = 'requests' | 'tasks';

export default function RequestsPage() {
  const persona = usePersona();
  const [tab, setTab] = useState<Tab>('requests');
  if (!persona) return null;
  const isExporter = persona.role === 'exporter';
  return (
    <div className="scroll-quiet absolute inset-0 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1480px] px-7 pt-6 pb-12 max-md:px-4">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="plate-title text-[clamp(30px,3.4vw,46px)] text-ink">Requests &amp; tasks</h1>
            <p className="mt-2 max-w-[680px] text-[13.5px] text-muted">
              {isExporter
                ? 'Ask verified providers for a service, compare their answers side by side, award one, and the work becomes a task on the shipment.'
                : `Requests from exporters that need ${ROLES[persona.role].label.toLowerCase()} work, and the tasks assigned to your seat.`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <PanelClock />
            <NoticeBell />
            <SeatMenu />
          </div>
        </header>

        <div role="tablist" aria-label="Section" className="well mt-6 inline-flex gap-1 p-1">
          {(['requests', 'tasks'] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={clsx('relative h-9 rounded-[5px] px-4 text-[13px] font-semibold transition-colors', tab === t ? 'text-ink' : 'text-muted hover:text-ink')}
            >
              {tab === t && <motion.span layoutId="req-tab" className="absolute inset-0 rounded-[5px] bg-[var(--plate-hi)] shadow-[0_1px_2px_rgb(28_35_33/0.18),inset_0_1px_0_#fff]" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <span className="relative">{t === 'requests' ? 'Service requests' : 'Tasks'}</span>
            </button>
          ))}
        </div>

        <div className="mt-5">{tab === 'requests' ? isExporter ? <ExporterRequests /> : <PartnerInbox role={persona.role} /> : <TaskBoard />}</div>
      </div>
    </div>
  );
}

/* --- Exporter: ask, compare, award ---------------------------------------------------------- */

const SERVICES: ServiceKind[] = ['ocean_freight', 'customs_clearance', 'transport', 'warehousing', 'air_freight'];

const DEFAULTS: Record<ServiceKind, { from: string; to: string; cargo: string }> = {
  ocean_freight: { from: 'Nhava Sheva (INNSA)', to: 'Hamburg (DEHAM)', cargo: 'Forged crankshafts, 2 × 20′' },
  air_freight: { from: 'Bengaluru (INBLR)', to: 'Frankfurt (DEFRA)', cargo: 'Sensor modules, 14 cartons' },
  customs_clearance: { from: 'Nhava Sheva (INNSA)', to: 'Nhava Sheva (INNSA)', cargo: 'Auto parts, HS 8708.40' },
  transport: { from: 'Chakan MIDC (Pune)', to: 'Nhava Sheva (INNSA)', cargo: '1 × 40′ HC, 12.85 t' },
  warehousing: { from: 'Duisburg (DEDUI)', to: 'Duisburg (DEDUI)', cargo: '36 pallets, racked, 30 days' },
};

function ExporterRequests() {
  const requests = useCollab((s) => s.requests);
  const [composing, setComposing] = useState(false);
  const visible = requests.filter((r) => r.status !== 'cancelled');
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_420px] gap-5 max-xl:grid-cols-1">
      <div className="flex flex-col gap-5">
        {visible.map((r) => (
          <RequestCard key={r.id} r={r} />
        ))}
      </div>
      <div className="max-xl:order-first">
        <div className={composing ? undefined : "sticky top-4"}>
          {composing ? (
            <NewRequest onDone={() => setComposing(false)} />
          ) : (
            <Plate title="Ask the network" meta="Pick a service; we suggest verified providers who cover the lane.">
              <button onClick={() => setComposing(true)} className="lever-btn w-full">
                <Plus size={16} /> New service request
              </button>
              <ul className="mt-4 space-y-2 text-[12.5px] text-muted">
                <li className="flex gap-2"><BadgeCheck size={15} className="mt-0.5 shrink-0 text-[var(--color-emerald)]" /> Only providers with verified GSTIN, IEC or CHA licence are suggested.</li>
                <li className="flex gap-2"><Send size={15} className="mt-0.5 shrink-0 text-muted" /> Each provider sees only the fields they need. Invoice value stays with you.</li>
                <li className="flex gap-2"><Award size={15} className="mt-0.5 shrink-0 text-muted" /> Awarding opens a task for the winner and closes the rest politely.</li>
              </ul>
            </Plate>
          )}
        </div>
      </div>
    </div>
  );
}

function NewRequest({ onDone }: { onDone: () => void }) {
  const createRequest = useCollab((s) => s.createRequest);
  const [service, setService] = useState<ServiceKind>('customs_clearance');
  const [form, setForm] = useState({ ...DEFAULTS.customs_clearance, shipmentRef: 'SHP-2611-0482', weightT: 12.85, readyDate: '2026-12-16', notes: '' });
  const meta = SERVICE_META[service];
  const candidates = useMemo(
    () =>
      PROVIDERS.filter((p) => meta.provider.includes(p.category))
        .map((p) => ({ p, score: scoreProvider(p) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 6),
    [meta],
  );
  const [invited, setInvited] = useState<string[]>([]);
  const pick = (s: ServiceKind) => {
    setService(s);
    setForm((f) => ({ ...f, ...DEFAULTS[s] }));
    setInvited([]);
  };
  const toggle = (id: string) => setInvited((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  return (
    <Plate title="New service request" action={<button onClick={onDone} className="text-muted hover:text-ink" aria-label="Close"><X size={16} /></button>}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          createRequest({ service, ...form, invited, seats: meta.role ? [meta.role] : [] });
          onDone();
        }}
        className="flex flex-col gap-3"
      >
        <fieldset>
          <legend className="engraved mb-1.5 !text-[10px]">Service</legend>
          <div className="flex flex-wrap gap-1.5">
            {SERVICES.map((s) => (
              <button type="button" key={s} onClick={() => pick(s)} aria-pressed={service === s} className={clsx('h-8 rounded-[5px] px-2.5 text-[12px] font-semibold transition-colors', service === s ? 'bg-[var(--lever)] text-white shadow-[0_2px_0_#18296c]' : 'bg-[var(--enamel-deep)] text-[var(--color-ink-2)] hover:bg-[var(--enamel-well)]')}>
                {SERVICE_META[s].label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="From" value={form.from} onChange={(v) => setForm({ ...form, from: v })} />
          <Field label="To" value={form.to} onChange={(v) => setForm({ ...form, to: v })} />
        </div>
        <Field label="Cargo" value={form.cargo} onChange={(v) => setForm({ ...form, cargo: v })} />
        <div className="grid grid-cols-3 gap-2.5">
          <Field label="Shipment" value={form.shipmentRef} onChange={(v) => setForm({ ...form, shipmentRef: v })} mono />
          <Field label="Weight, t" value={String(form.weightT)} onChange={(v) => setForm({ ...form, weightT: Number(v) || 0 })} mono />
          <Field label="Ready" type="date" value={form.readyDate} onChange={(v) => setForm({ ...form, readyDate: v })} mono />
        </div>
        <label className="block">
          <span className="engraved mb-1 block !text-[10px]">Notes for providers</span>
          <textarea className="field" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Cutoff, Incoterm, special handling" />
        </label>
        <fieldset>
          <legend className="engraved mb-1.5 !text-[10px]">
            Invite providers · {meta.role ? `${PERSONA_BY_ID[meta.role].org} answers from its own seat` : 'the demo network answers'}
          </legend>
          <ul className="well divide-y divide-[var(--color-hairline)] overflow-hidden">
            {candidates.map(({ p, score }) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-white/40">
                  <input type="checkbox" checked={invited.includes(p.id)} onChange={() => toggle(p.id)} className="h-4 w-4 accent-[var(--lever)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold text-ink">{p.name}</span>
                    <span className="block truncate text-[11.5px] text-muted">{p.city} · {p.onTimePct}% on time · replies ~{p.responseHrs}h</span>
                  </span>
                  <span className="num text-[12px] font-semibold text-[var(--color-ink-2)]" title="Match score: on-time 45%, rating 20%, response 20%, fit 15%">{Math.round(score)}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[11.5px] text-subtle">Providers are fictional demo companies; their replies are simulated and labelled.</p>
        </fieldset>
        <button className="lever-btn mt-1 w-full">
          <Send size={15} /> Send to {invited.length + (meta.role ? 1 : 0)} provider{invited.length + (meta.role ? 1 : 0) === 1 ? '' : 's'}
        </button>
      </form>
    </Plate>
  );
}

function Field({ label, value, onChange, mono, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; mono?: boolean; type?: string }) {
  return (
    <label className="block min-w-0">
      <span className="engraved mb-1 block !text-[10px]">{label}</span>
      <input type={type} className={clsx('field', mono && 'num')} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function RequestCard({ r }: { r: ServiceRequest }) {
  const award = useCollab((s) => s.award);
  const cancel = useCollab((s) => s.cancelRequest);
  const quotes = r.responses.filter((x) => x.kind === 'quote');
  const best = quotes.length ? Math.min(...quotes.map((q) => q.amount ?? Infinity)) : null;
  return (
    <Plate
      title={
        <span className="flex items-center gap-2">
          <LampDot state={r.status === 'awarded' ? 'green' : quotes.length ? 'lever' : 'white'} blink={r.status === 'open' && quotes.length > 0} />
          {SERVICE_META[r.service].label} · <span className="num normal-case">{r.ref}</span>
        </span>
      }
      meta={
        <>
          {r.from === r.to ? r.from : `${r.from} → ${r.to}`} · {r.cargo} · ready <span className="num">{r.readyDate}</span>
        </>
      }
      action={
        r.status === 'awarded' ? (
          <span className="stamp" data-tone="green">Awarded</span>
        ) : (
          <button onClick={() => cancel(r.id)} className="text-[12px] font-semibold text-muted hover:text-[var(--color-crimson)]">
            Withdraw
          </button>
        )
      }
      pad={false}
    >
      {r.responses.length === 0 ? (
        <div className="flex items-center gap-3 px-5 py-5 text-[13px] text-muted">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-hairline)] border-t-[var(--lever)]" aria-hidden />
          Waiting for providers. Invited parties see it in their inbox now.
        </div>
      ) : (
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left">
              {['Provider', 'Answer', 'Transit', 'Note', ''].map((h) => (
                <th key={h} className="engraved border-b border-[var(--color-hairline)] px-5 py-2 !text-[9.5px] font-normal">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {r.responses.map((x) => {
                const isBest = x.kind === 'quote' && x.amount === best && quotes.length > 1;
                const won = r.awardedTo === x.fromName;
                return (
                  <motion.tr key={x.id} initial={{ opacity: 0, backgroundColor: 'rgba(39,71,184,0.12)' }} animate={{ opacity: 1, backgroundColor: 'rgba(39,71,184,0)' }} transition={{ duration: 1.2 }} className={clsx('border-b border-[var(--color-hairline)] last:border-0', r.status === 'awarded' && !won && 'opacity-50')}>
                    <td className="px-5 py-3 align-top">
                      <div className="font-semibold text-ink">{x.fromName}</div>
                      <div className="text-[11.5px] text-subtle">{x.simulated ? 'Simulated demo network' : 'Answered from its own seat'}</div>
                    </td>
                    <td className="px-5 py-3 align-top">
                      {x.kind === 'quote' ? (
                        <span className="num font-semibold text-ink">
                          {x.currency} {x.amount?.toLocaleString('en-IN')}
                          {isBest && <span className="stamp ml-2 align-middle !text-[9px]" data-tone="lever">Lowest</span>}
                        </span>
                      ) : x.kind === 'decline' ? (
                        <span className="stamp" data-tone="red">Declined</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-amber)]"><CircleHelp size={13} /> Question</span>
                      )}
                    </td>
                    <td className="num px-5 py-3 align-top text-[var(--color-ink-2)]">{x.transitDays ? `${x.transitDays} d` : '·'}</td>
                    <td className="max-w-[320px] px-5 py-3 align-top text-[12.5px] text-muted">{x.note}</td>
                    <td className="px-5 py-3 text-right align-top">
                      {won ? (
                        <span className="stamp" data-tone="green">Winner</span>
                      ) : r.status === 'open' && x.kind === 'quote' ? (
                        <button onClick={() => award(r.id, x.fromName)} className="key-btn !h-8 !text-[12px]">
                          <Award size={13} /> Award
                        </button>
                      ) : null}
                    </td>
                  </motion.tr>
                );
              })}
            </AnimatePresence>
          </tbody>
        </table>
      )}
    </Plate>
  );
}

/* --- Partner: inbox and answer -------------------------------------------------------------- */

function PartnerInbox({ role }: { role: Role }) {
  const requests = useCollab((s) => s.requests);
  const list = requests.filter((r) => SERVICE_META[r.service].role === role && r.status !== 'cancelled');
  if (list.length === 0)
    return (
      <Plate>
        <div className="flex flex-col items-center py-10 text-center">
          <LampDot state="off" />
          <div className="mt-3 text-[15px] font-semibold text-ink">No requests for your service yet</div>
          <p className="mt-1 max-w-[420px] text-[13px] text-muted">When an exporter asks for {ROLES[role].label.toLowerCase()} work on a lane you cover, it lands here and your lamp lights.</p>
        </div>
      </Plate>
    );
  return (
    <div className="grid grid-cols-2 gap-5 max-xl:grid-cols-1">
      {list.map((r) => (
        <PartnerRequest key={r.id} r={r} />
      ))}
    </div>
  );
}

function PartnerRequest({ r }: { r: ServiceRequest }) {
  const persona = usePersona()!;
  const respond = useCollab((s) => s.respond);
  const mine = r.responses.find((x) => x.seat === persona.id);
  const [amount, setAmount] = useState(r.service === 'customs_clearance' ? '520' : r.service === 'transport' ? '640' : '2140');
  const [days, setDays] = useState(r.service === 'ocean_freight' ? '24' : r.service === 'customs_clearance' ? '1' : '1');
  const [note, setNote] = useState('');
  const send = (kind: 'quote' | 'decline' | 'query') =>
    respond(r.id, {
      from: persona.org,
      fromName: persona.org,
      seat: persona.id,
      kind,
      amount: kind === 'quote' ? Number(amount) : undefined,
      currency: 'USD',
      transitDays: kind === 'quote' ? Number(days) : undefined,
      note: note.trim() || (kind === 'quote' ? 'Valid 72 hours. Includes documentation.' : kind === 'decline' ? 'No capacity for this date.' : 'Please confirm the HS code and Incoterm.'),
      simulated: false,
    });
  const won = r.awardedTo === persona.org;
  return (
    <Plate
      title={
        <span className="flex items-center gap-2">
          <LampDot state={won ? 'green' : mine ? 'white' : 'lever'} blink={!mine && r.status === 'open'} /> {SERVICE_META[r.service].label} · <span className="num normal-case">{r.ref}</span>
        </span>
      }
      meta={`From Deccan Precision Components · ${r.shipmentRef}`}
      action={won ? <span className="stamp" data-tone="green">You won it</span> : r.status === 'awarded' ? <span className="stamp" data-tone="ink">Closed</span> : null}
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px]">
        {[
          ['Lane', r.from === r.to ? r.from : `${r.from} → ${r.to}`],
          ['Cargo', r.cargo],
          ['Weight', `${r.weightT} t`],
          ['Ready', r.readyDate],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="engraved !text-[9.5px]">{k}</dt>
            <dd className="mt-0.5 text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      {r.notes && <p className="well mt-3 px-3 py-2 text-[12.5px] text-[var(--color-ink-2)]">{r.notes}</p>}
      <div className="mt-3 text-[11.5px] text-subtle">Not shared with you: invoice value, buyer and end user.</div>
      {mine ? (
        <div className="mt-4 flex items-center justify-between rounded-[6px] border border-dashed border-[var(--color-hairline)] px-3 py-2.5 text-[13px]">
          <span className="text-muted">
            You {mine.kind === 'quote' ? 'quoted' : mine.kind === 'decline' ? 'declined' : 'asked'}{' '}
            {mine.kind === 'quote' && <span className="num font-semibold text-ink">USD {mine.amount?.toLocaleString('en-IN')}</span>}
          </span>
          {r.status === 'open' && <span className="text-[12px] text-subtle">Waiting for the exporter</span>}
        </div>
      ) : r.status === 'open' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send('quote');
          }}
          className="mt-4 border-t border-[var(--color-hairline)] pt-4"
        >
          <div className="grid grid-cols-[1fr_110px] gap-2.5">
            <label className="block">
              <span className="engraved mb-1 block !text-[10px]">Your price, USD {SERVICE_META[r.service].unit}</span>
              <input className="field num" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
            <label className="block">
              <span className="engraved mb-1 block !text-[10px]">Days</span>
              <input className="field num" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
            </label>
          </div>
          <input className="field mt-2.5" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note to the exporter (optional)" aria-label="Note" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="lever-btn !h-10">
              <Send size={14} /> Send quote
            </button>
            <button type="button" onClick={() => send('query')} className="key-btn !h-10">
              <CircleHelp size={14} /> Ask a question
            </button>
            <button type="button" onClick={() => send('decline')} className="key-btn !h-10">
              Decline
            </button>
          </div>
        </form>
      ) : null}
    </Plate>
  );
}

/* --- Tasks board ------------------------------------------------------------------------------ */

const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: 'assigned', label: 'Assigned' },
  { id: 'acknowledged', label: 'Acknowledged' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'query', label: 'Query raised' },
  { id: 'done', label: 'Done' },
];

function TaskBoard() {
  const persona = usePersona()!;
  const tasks = useCollab((s) => s.tasks);
  const [filter, setFilter] = useState<'mine' | 'all'>('all');
  const [composing, setComposing] = useState(false);
  const list = filter === 'mine' ? tasks.filter((t) => t.assignee === persona.role) : tasks;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="well inline-flex gap-1 p-1">
          {(['all', 'mine'] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f} className={clsx('h-8 rounded-[5px] px-3 text-[12.5px] font-semibold', filter === f ? 'bg-[var(--plate-hi)] text-ink shadow-[0_1px_2px_rgb(28_35_33/0.18)]' : 'text-muted')}>
              {f === 'all' ? 'Whole shipment' : 'Assigned to me'}
            </button>
          ))}
        </div>
        <button onClick={() => setComposing((c) => !c)} className="lever-btn !h-10">
          <Plus size={15} /> Assign a task
        </button>
      </div>
      <AnimatePresence>{composing && <NewTask onDone={() => setComposing(false)} />}</AnimatePresence>
      <div className="grid grid-cols-5 gap-3 max-xl:grid-cols-3 max-lg:grid-cols-1">
        {COLUMNS.map((c) => {
          const items = list.filter((t) => t.status === c.id);
          return (
            <section key={c.id} className="well flex min-h-[220px] flex-col p-2.5">
              <h2 className="engraved flex items-center justify-between px-1.5 pt-1 pb-2 !text-[10.5px]">
                {c.label} <span className="num normal-case">{items.length}</span>
              </h2>
              <ol className="flex flex-col gap-2">
                {items.map((t) => (
                  <TaskCard key={t.id} t={t} canAct={t.assignee === persona.role} />
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function TaskCard({ t, canAct }: { t: Task; canAct: boolean }) {
  return (
    <motion.li layout className="glass rounded-[6px] px-3 [&>li]:py-2.5">
      <ul>
        <TaskRow t={t} canAct={canAct} />
      </ul>
      <div className="flex items-center justify-between border-t border-[var(--color-hairline)] py-1.5 text-[11px] text-subtle">
        <span>from {PERSONA_BY_ID[t.createdBy].org.split(' ')[0]}</span>
        <span className="num">{t.shipmentRef.slice(-4)}</span>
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
        createTask({ shipmentRef: 'SHP-2611-0482', title: title.trim(), detail: detail.trim() || 'No further detail.', assignee, createdBy: persona.id, dueAt: Date.now() + Number(hours) * 3_600_000 });
        onDone();
      }}
    >
      <Plate>
        <div className="grid grid-cols-[1.4fr_1.4fr_180px_110px_auto] items-end gap-3 max-lg:grid-cols-1">
          <label className="block">
            <span className="engraved mb-1 block !text-[10px]">Task</span>
            <input autoFocus className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Share the fumigation certificate" />
          </label>
          <label className="block">
            <span className="engraved mb-1 block !text-[10px]">Detail</span>
            <input className="field" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="What done looks like" />
          </label>
          <label className="block">
            <span className="engraved mb-1 block !text-[10px]">Assign to</span>
            <select className="field" value={assignee} onChange={(e) => setAssignee(e.target.value as Role)}>
              {ROLE_ORDER.map((r) => (
                <option key={r} value={r}>
                  {ROLES[r].label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="engraved mb-1 block !text-[10px]">Due in, h</span>
            <input className="field num" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value)} />
          </label>
          <button className="lever-btn !h-9">Assign</button>
        </div>
      </Plate>
    </motion.form>
  );
}
