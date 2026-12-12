import { useState } from 'react';
import clsx from 'clsx';
import { motion } from 'motion/react';
import { ArrowRight, Check, Download, FileText, ScanLine, Send } from 'lucide-react';

import { LampDot, type LampState } from '@/components/panel/RoutePanel';
import { ROLES, type ShipmentId } from '@/data/shipment';
import { clearance, currentGate, type Gate, type ReqState, type Requirement } from '@/lib/clearance';
import { formatDuration, formatStamp } from '@/lib/format';
import { useCollab, usePersona } from '@/store/collab';
import { partyOf, useScheduleFor, useShipment } from '@/store/shipment';

const LAMP: Record<ReqState, LampState> = { done: 'green', open: 'white', blocked: 'red', later: 'off' };
const WORD: Record<ReqState, string> = { done: 'In place', open: 'To do', blocked: 'Blocking', later: 'Not due yet' };

const gateLamp = (g: Gate): LampState => (g.items.some((i) => i.state === 'blocked') ? 'red' : g.passed || g.items.every((i) => i.state === 'done') ? 'green' : g.items.some((i) => i.state === 'open') ? 'white' : 'off');

/** Compliance for a live shipment, as the gates the cargo has to pass. */
export function Clearance({ id, onOpenDoc, onXray }: { id: ShipmentId; onOpenDoc: (doc: string) => void; onXray: () => void }) {
  const state = useShipment();
  const schedule = useScheduleFor(id);
  const gates = clearance(id, state, schedule);
  const now = currentGate(gates);
  const [picked, setPicked] = useState<string | null>(null);
  const gate = gates.find((g) => g.id === picked) ?? now;
  const all = gates.flatMap((g) => g.items);
  const blocked = all.filter((i) => i.state === 'blocked');
  const todo = all.filter((i) => i.state === 'open');
  const at = gates.indexOf(now);

  const download = () => {
    const q = (x: string) => `"${x.replace(/"/g, '""')}"`;
    const rows = [['Gate', 'Requirement', 'Authority', 'Who', 'State', 'Evidence'], ...gates.flatMap((g) => g.items.map((i) => [g.label, i.title, i.authority, ownerName(i), WORD[i.state], i.evidence]))];
    const url = URL.createObjectURL(new Blob(['﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${id}-compliance.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-[8px] bg-[var(--graphite)] px-6 pt-5 pb-6 text-white" aria-label="Compliance gates">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="plate-title text-[26px] leading-none">{blocked.length ? (blocked.length === 1 ? 'One item is holding this shipment' : `${blocked.length} items are holding this shipment`) : todo.length ? 'Clear to the next gate' : 'Nothing outstanding'}</h2>
            <p className="mt-2 text-[13.5px] text-white/75">
              <span className="num text-white">{all.filter((i) => i.state === 'done').length}</span> of <span className="num text-white">{all.length}</span> requirements are in place.
              {now.atH > state.nowH && !now.passed && (
                <>
                  {' '}
                  {now.label} is due in <span className="num text-white">{formatDuration(now.atH - state.nowH)}</span>.
                </>
              )}
            </p>
          </div>
          <button onClick={download} className="flex h-9 items-center gap-2 rounded-[5px] bg-white/10 px-3 text-[13px] font-semibold hover:bg-white/16">
            <Download size={14} /> Checklist as CSV
          </button>
        </div>

        <div className="scroll-quiet -mx-2 mt-7 overflow-x-auto px-2">
          <ol className="relative grid min-w-[760px]" style={{ gridTemplateColumns: `repeat(${gates.length}, 1fr)` }}>
            <span className="absolute top-[21px] h-[4px] rounded-full bg-white/14" style={{ left: `${50 / gates.length}%`, right: `${50 / gates.length}%` }} />
            <motion.span
              className="absolute top-[21px] h-[4px] rounded-full bg-white/75"
              style={{ left: `${50 / gates.length}%` }}
              initial={{ width: 0 }}
              animate={{ width: `${(Math.max(0, at - 0.5) / gates.length) * 100}%` }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            />
            {gates.map((g) => {
              const on = g.id === gate.id;
              const ok = g.items.filter((i) => i.state === 'done').length;
              return (
                <li key={g.id} className="relative px-1.5">
                  <button onClick={() => setPicked(g.id)} aria-pressed={on} className={clsx('flex w-full flex-col items-center rounded-[7px] px-2 pt-2 pb-3 text-center transition-colors', on ? 'bg-white/10' : 'hover:bg-white/5')}>
                    <span className={clsx('grid h-[30px] w-[30px] place-items-center rounded-full border-2 bg-[var(--graphite)]', on ? 'border-white' : 'border-white/40')}>{g.passed ? <Check size={15} strokeWidth={2.6} /> : <LampDot state={gateLamp(g)} blink={gateLamp(g) === 'red'} />}</span>
                    <span className="mt-2.5 text-[13.5px] leading-tight font-semibold">{g.label}</span>
                    <span className="mt-1 text-[12px] text-white/70">{g.place}</span>
                    <span className="num mt-1 text-[11.5px] text-white/70">{formatStamp(g.atH).slice(4, 10)}</span>
                    <span className="mt-2 flex gap-[3px]" aria-label={`${ok} of ${g.items.length} in place`}>
                      {g.items.map((i) => (
                        <span key={i.id} className="h-[5px] w-[15px] rounded-[1px]" style={{ background: i.state === 'done' ? '#5fce92' : i.state === 'blocked' ? '#ff6a5c' : i.state === 'open' ? '#f4f1e6' : 'rgb(255 255 255 / 0.22)' }} />
                      ))}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section className="glass overflow-hidden rounded-[8px]" aria-label={`${gate.label} requirements`}>
        <header className="flex flex-wrap items-baseline justify-between gap-2 px-6 pt-5 pb-3">
          <h2 className="text-[17px] font-semibold text-ink">
            {gate.label}, {gate.place}
          </h2>
          <span className="text-[13px] text-muted">{gate.passed ? 'Passed' : gate.id === now.id ? 'Next gate' : 'Later'}</span>
        </header>
        <ol>
          {gate.items.map((i) => (
            <Row key={i.id} i={i} id={id} dueH={gate.atH} onOpenDoc={onOpenDoc} onXray={onXray} />
          ))}
        </ol>
        <p className="border-t border-[var(--color-hairline)] px-6 py-3 text-[12px] text-subtle">Guidance only. Confirm with your licensed customs broker. Registrations and filings are demo data.</p>
      </section>
    </div>
  );
}

const ownerName = (i: Requirement) => (i.owner === 'importer' ? 'Importer' : i.owner === 'bank' ? 'Bank' : ROLES[i.owner].label);

function Row({ i, id, dueH, onOpenDoc, onXray }: { i: Requirement; id: ShipmentId; dueH: number; onOpenDoc: (d: string) => void; onXray: () => void }) {
  const persona = usePersona();
  const createTask = useCollab((s) => s.createTask);
  const title = `${i.title} for ${id}`;
  const asked = useCollab((s) => s.tasks.some((t) => t.title === title && t.status !== 'done'));
  const assignments = useShipment((s) => s.assignments);
  const nowH = useShipment((s) => s.nowH);
  const role = i.owner === 'importer' || i.owner === 'bank' ? null : i.owner;
  const person = role ? partyOf(assignments, id, role).person : null;
  const pending = i.state === 'open' || i.state === 'blocked';
  const mine = persona?.role === i.owner;
  const doc = i.doc;
  return (
    <motion.li layout className="grid grid-cols-[16px_minmax(0,1.5fr)_minmax(0,1.1fr)_150px_auto] items-center gap-x-5 gap-y-2 border-t border-[var(--color-hairline)] px-6 py-4 max-lg:grid-cols-[16px_1fr]">
      <LampDot state={LAMP[i.state]} blink={i.state === 'blocked'} />
      <div className="min-w-0">
        <h3 className="text-[14px] font-semibold text-ink">{i.title}</h3>
        <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{i.why}</p>
      </div>
      <div className="min-w-0 text-[12.5px] max-lg:col-start-2">
        <div className={clsx('font-semibold', i.state === 'blocked' ? 'text-[var(--color-crimson)]' : i.state === 'done' ? 'text-[var(--color-emerald)]' : 'text-ink')}>{WORD[i.state]}</div>
        <div className="mt-0.5 leading-snug text-muted">{i.evidence}</div>
      </div>
      <div className="min-w-0 text-[12.5px] leading-snug max-lg:col-start-2">
        <div className="truncate text-ink">{person ?? ownerName(i)}</div>
        <div className="text-subtle">{i.authority}</div>
      </div>
      <div className="flex min-w-[112px] justify-end gap-2 max-lg:col-start-2 max-lg:justify-start">
        {i.fix === 'xray' ? (
          <button onClick={onXray} className="lever-btn !h-9">
            <ScanLine size={14} /> Fix it <ArrowRight size={14} />
          </button>
        ) : pending && role && !mine && persona ? (
          <button
            disabled={asked}
            onClick={() => createTask({ shipmentRef: id, title, detail: i.why, assignee: role, createdBy: persona.id, dueAt: Date.now() + Math.max(2, Math.min(48, dueH - nowH)) * 3_600_000 })}
            className="key-btn !h-9 disabled:opacity-60"
          >
            {asked ? <Check size={14} /> : <Send size={13} />} {asked ? 'Asked' : 'Ask for it'}
          </button>
        ) : doc ? (
          <button onClick={() => onOpenDoc(doc)} className="key-btn !h-9">
            <FileText size={14} /> Open
          </button>
        ) : null}
      </div>
    </motion.li>
  );
}
