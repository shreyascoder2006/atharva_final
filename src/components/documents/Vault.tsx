import { useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Eye, EyeOff, Lock, Minus } from 'lucide-react';

import { docState } from '@/components/dash/docState';
import { LampDot, type LampState } from '@/components/panel/RoutePanel';
import { FLEET } from '@/data/fleet';
import { ROLE_ORDER, ROLES, type Access, type DocMeta, type Role, type ShipmentId } from '@/data/shipment';
import type { Tone } from '@/lib/palette';
import { milestoneStatuses } from '@/lib/schedule';
import { partyOf, useScheduleFor, useShipment } from '@/store/shipment';
import { Box, Sheet, ShaStamp, Signature } from './Sheet';
import { sheetFields } from './sheetData';

const RANK: Record<Access, number> = { none: 0, redacted: 1, view: 2, full: 3 };
const ACCESS: Record<Access, { label: string; icon: typeof Eye }> = {
  full: { label: 'Can open and download', icon: Check },
  view: { label: 'Can open', icon: Eye },
  redacted: { label: 'Prices hidden', icon: EyeOff },
  none: { label: 'No access', icon: Minus },
};
const lampOf = (t: Tone): LampState => (t === 'crimson' ? 'red' : t === 'amber' ? 'amber' : t === 'emerald' ? 'green' : t === 'cobalt' ? 'white' : 'off');
const ISSUER = { customs: 'ICEGATE', gst: 'GSTN' } as const;
const issuerOf = (d: DocMeta) => (d.issuer === 'customs' || d.issuer === 'gst' ? ISSUER[d.issuer] : ROLES[d.issuer].label);

/** Every document on the shipment, who may read it, and the paper itself. */
export function Vault({ id, docId, onPick }: { id: ShipmentId; docId: string | null; onPick: (d: string) => void }) {
  const def = FLEET[id];
  const role = useShipment((s) => s.role);
  const state = useShipment();
  const schedule = useScheduleFor(id);
  const statuses = milestoneStatuses(schedule, state.nowH, state.nowH);
  const doc = def.documents.find((d) => d.id === docId) ?? def.documents[0];
  const visible = def.documents.filter((d) => d.access[role] !== 'none').length;
  return (
    <section id="vault" className="glass grid scroll-mt-4 grid-cols-[minmax(0,1.25fr)_minmax(400px,1fr)] overflow-hidden rounded-[8px] max-[1180px]:grid-cols-1" aria-label="Documents on this shipment">
      <div className="min-w-0">
        <header className="px-6 pt-5 pb-4">
          <h2 className="text-[17px] font-semibold text-ink">
            {def.documents.length} documents, {visible} open to you
          </h2>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-muted">
            {(Object.keys(ACCESS) as Access[]).map((a) => {
              const I = ACCESS[a].icon;
              return (
                <span key={a} className="flex items-center gap-1.5">
                  <AccessMark access={a} /> {ACCESS[a].label}
                  <I className="hidden" />
                </span>
              );
            })}
          </div>
        </header>
        <div className="scroll-quiet overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left">
            <thead>
              <tr className="border-y border-[var(--color-hairline)] text-[12px] text-muted">
                <th className="py-2 pl-6 font-medium">Document</th>
                <th className="py-2 font-medium">Standing</th>
                {ROLE_ORDER.map((r) => (
                  <th key={r} className={clsx('w-[74px] py-2 text-center font-medium', r === role && 'text-ink')}>
                    {r === role ? 'You' : ROLES[r].label.replace('Freight ', '').replace('Customs ', '')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {def.documents.map((d) => {
                const st = docState(id, d, state, statuses);
                const on = d.id === doc.id;
                const locked = d.access[role] === 'none';
                return (
                  <tr key={d.id} onClick={() => onPick(d.id)} className={clsx('cursor-pointer border-b border-[var(--color-hairline)] transition-colors last:border-0', on ? 'bg-white' : 'hover:bg-white/60')}>
                    <td className="py-3 pl-6">
                      <button aria-pressed={on} className="text-left">
                        <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
                          {d.name} {locked && <Lock size={12} className="text-subtle" />}
                        </span>
                        <span className="num mt-0.5 block text-[11.5px] text-subtle">{locked ? `From ${issuerOf(d)}` : d.ref}</span>
                      </button>
                    </td>
                    <td className="py-3 pr-2">
                      <span className="flex items-center gap-2 text-[12.5px] text-ink">
                        <LampDot state={lampOf(st.tone)} blink={st.pulse} />
                        {st.label.replace(' · ', ', ')}
                      </span>
                    </td>
                    {ROLE_ORDER.map((r) => (
                      <td key={r} className={clsx('py-3 text-center', r === role && 'bg-[rgb(28_35_33/0.035)]')} title={`${ROLES[r].label}: ${ACCESS[d.access[r]].label}`}>
                        <span className="inline-flex">
                          <AccessMark access={d.access[r]} />
                        </span>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <Viewer key={`${id}-${doc.id}`} id={id} doc={doc} role={role} label={docState(id, doc, state, statuses).label} />
    </section>
  );
}

function AccessMark({ access }: { access: Access }) {
  const I = ACCESS[access].icon;
  return (
    <span
      className={clsx(
        'grid h-[22px] w-[22px] place-items-center rounded-[4px]',
        access === 'full' ? 'bg-[var(--graphite)] text-white' : access === 'view' ? 'bg-white text-ink shadow-[inset_0_0_0_1px_rgb(28_35_33/0.4)]' : access === 'redacted' ? 'bg-[#f3dfae] text-[#5f4300]' : 'text-[#8a918b]',
      )}
      aria-label={ACCESS[access].label}
    >
      <I size={12} strokeWidth={2.4} />
    </span>
  );
}

/** The paper on a dark table. "Seen by" previews what another seat gets, never more than you may see. */
function Viewer({ id, doc, role, label }: { id: ShipmentId; doc: DocMeta; role: Role; label: string }) {
  const [as, setAs] = useState<Role>(role);
  const verified = useShipment((s) => s.docsVerified);
  const hash = useShipment((s) => s.eblHash);
  const assignments = useShipment((s) => s.assignments);
  const lens = doc.access[as];
  const access = RANK[lens] <= RANK[doc.access[role]] ? lens : doc.access[role];
  const issuerRole: Role = doc.issuer === 'customs' ? 'broker' : doc.issuer === 'gst' ? 'transporter' : doc.issuer;
  const signer = partyOf(assignments, id, issuerRole);
  return (
    <div className="light-table flex min-w-0 flex-col px-6 pt-4 pb-7">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-white/75">
        <span>Seen by</span>
        <div className="flex gap-0.5 rounded-[6px] bg-black/30 p-0.5" role="radiogroup" aria-label="Preview as">
          {ROLE_ORDER.map((r) => (
            <button key={r} role="radio" aria-checked={as === r} onClick={() => setAs(r)} className={clsx('h-7 rounded-[4px] px-2.5 text-[12px] font-semibold transition-colors', as === r ? 'bg-white text-[#1c2321]' : 'text-white/75 hover:text-white')}>
              {r === role ? 'You' : ROLES[r].label.replace('Freight ', '').replace('Customs ', '')}
            </button>
          ))}
        </div>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {access === 'none' ? (
          <motion.div key="locked" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="grid min-h-[420px] flex-1 place-items-center text-center text-white">
            <div>
              <Lock size={24} className="mx-auto text-white/70" />
              <p className="mt-3 text-[15px] font-semibold">{as === role ? `${doc.name} is closed to you` : `The ${ROLES[as].label.toLowerCase()} cannot open this`}</p>
              <p className="mx-auto mt-1 max-w-[34ch] text-[13px] text-white/70">{doc.restriction ?? 'Not shared with this seat.'}</p>
            </div>
          </motion.div>
        ) : (
          <motion.div key="sheet" initial={{ opacity: 0, y: 14, rotate: 0.6 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }} className="mt-4">
            <Sheet
              title={doc.name}
              refNo={doc.ref}
              issuer={doc.issuer === 'customs' ? 'Indian Customs, ICEGATE' : doc.issuer === 'gst' ? 'Goods and Services Tax Network' : signer.org}
              foot={
                <div className="flex items-end justify-between gap-4">
                  <Signature name={signer.person} caption={label.replace(' · ', ', ')} signed={!/draft|await|mismatch/i.test(label)} />
                  <span className="pb-1 text-[11px] text-[#5b6264]">Demo document</span>
                </div>
              }
              stamp={doc.id === 'ebl' && hash && id === 'SHP-2611-0482' ? <ShaStamp hash={hash} /> : null}
            >
              <div className="grid grid-cols-2">
                {sheetFields(id, doc.id, verified).map((f) => (
                  <Box key={f.label} label={f.label} value={f.value} wide={f.wide} redacted={f.pricing && access === 'redacted'} />
                ))}
              </div>
            </Sheet>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
