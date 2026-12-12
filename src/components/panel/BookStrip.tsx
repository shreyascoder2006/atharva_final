import { ArrowRight } from 'lucide-react';

import { Plate } from '@/components/panel/kit';
import { LampDot, type LampState } from '@/components/panel/RoutePanel';
import { SAILINGS } from '@/data/books';
import type { Role } from '@/data/shipment';
import { formatCompact } from '@/lib/money';
import { WORK_LABEL } from '@/lib/routes';
import { useShipment } from '@/store/shipment';
import { truckIssue, useNow, useWork } from '@/store/work';

type Item = { lamp: LampState; text: string };

/**
 * The seat's own book on its home screen: four figures from its own work and the
 * items in it that wait on this seat, beside the shared shipment's route panel.
 */
export function BookStrip({ role }: { role: Role }) {
  const w = useWork();
  const actuals = useShipment((s) => s.actuals);
  const docsVerified = useShipment((s) => s.docsVerified);
  const setView = useShipment((s) => s.setView);
  const now = useNow();
  const hoursTo = (relH: number) => (w.seededAt + relH * 3_600_000 - now) / 3_600_000;

  let figures: { label: string; value: string | number; hot?: boolean }[];
  let items: Item[];

  if (role === 'forwarder') {
    const requested = w.bookings.filter((b) => b.stage === 'requested');
    const siDue = w.bookings.filter((b) => b.stage === 'confirmed');
    const next = SAILINGS.map((s) => ({ s, h: hoursTo(s.siCutoffH) }))
      .filter((x) => x.h > 0)
      .sort((a, b) => a.h - b.h)[0];
    figures = [
      { label: 'Bookings', value: w.bookings.length },
      { label: 'To confirm', value: requested.length, hot: requested.length > 0 },
      { label: 'SI outstanding', value: siDue.length, hot: siDue.length > 0 },
      { label: 'Next SI cut-off', value: next ? `${Math.floor(next.h)} h` : 'none', hot: !!next && next.h < 12 },
    ];
    items = [
      ...(actuals.gateIn !== undefined && actuals.vgm === undefined ? [{ lamp: 'lever' as LampState, text: 'File VGM for Deccan Precision (shared record)' }] : []),
      ...requested.map((b) => ({ lamp: 'lever' as LampState, text: `Confirm space for ${b.client} · ${b.equipment}` })),
      ...siDue.map((b) => ({ lamp: 'amber' as LampState, text: `Chase shipping instructions from ${b.client}` })),
    ];
  } else if (role === 'broker') {
    const st = (f: (typeof w.filings)[number]) => (f.linked && actuals.leo !== undefined ? 'leo' : f.stage);
    const queries = w.filings.filter((f) => st(f) === 'query');
    const toFile = w.filings.filter((f) => st(f) === 'checklist' || st(f) === 'docs_pending');
    const ready = w.filings.filter((f) => st(f) === 'assessed' || st(f) === 'examination');
    figures = [
      { label: 'Shipping bills', value: w.filings.length },
      { label: 'Customs queries', value: queries.length, hot: queries.length > 0 },
      { label: 'To file', value: toFile.length, hot: toFile.length > 0 },
      { label: 'Incentives to claim', value: formatCompact(w.filings.reduce((a, f) => a + f.rodtepInr + f.drawbackInr, 0)) },
    ];
    items = [
      ...queries.map((f) => ({ lamp: 'red' as LampState, text: `Answer the query on ${f.sbNo} · ${f.client}` })),
      ...toFile.map((f) => ({
        lamp: (f.linked && !docsVerified ? 'red' : 'lever') as LampState,
        text: f.linked && !docsVerified ? `${f.client}: weights disagree, filing on hold` : `File the shipping bill for ${f.client}`,
      })),
      ...ready.map((f) => ({ lamp: 'lever' as LampState, text: `${f.stage === 'examination' ? 'Close examination' : 'Secure LEO'} on ${f.sbNo} · ${f.client}` })),
    ];
  } else if (role === 'transporter') {
    const unassigned = w.trips.filter((t) => t.stage === 'unassigned');
    const blocked = w.trucks.filter((t) => t.status === 'available' && truckIssue(t));
    const expiring = w.trucks.filter((t) => Math.min(t.insuranceDays, t.pucDays, t.permitDays) < 15);
    figures = [
      { label: 'Trucks ready', value: `${w.trucks.filter((t) => !truckIssue(t)).length} / ${w.trucks.length}` },
      { label: 'Trips without a truck', value: unassigned.length, hot: unassigned.length > 0 },
      { label: 'Docs expiring', value: expiring.length, hot: expiring.length > 0 },
      { label: 'On the road', value: w.trucks.filter((t) => t.status === 'on_trip').length },
    ];
    items = [
      ...(actuals.gateIn === undefined ? [{ lamp: 'lever' as LampState, text: 'MH12 TX 4471 nearing JNPT Gate 4: get the gate-in photo' }] : []),
      ...unassigned.map((t) => ({ lamp: 'amber' as LampState, text: `Assign a truck: ${t.client}, ${t.from} → ${t.to}` })),
      ...blocked.map((t) => ({ lamp: 'red' as LampState, text: `${t.id}: ${truckIssue(t)}` })),
      ...expiring
        .filter((t) => !blocked.includes(t))
        .map((t) => ({ lamp: 'amber' as LampState, text: `${t.id}: renew ${t.insuranceDays < 15 ? 'insurance' : t.pucDays < 15 ? 'PUC' : 'permit'}` })),
    ];
  } else {
    const open = w.lcs.filter((l) => l.status === 'open');
    const linked = w.lcs.find((l) => l.linked)!;
    figures = [
      { label: 'Open LCs', value: open.length },
      { label: 'LC value open', value: formatCompact(open.reduce((a, l) => a + l.amountUsd, 0), 'USD') },
      { label: 'Bookings pending', value: w.bookings.filter((b) => b.client.startsWith('Deccan') && b.stage === 'requested').length },
      { label: 'Trips without a truck', value: w.trips.filter((t) => t.client.startsWith('Deccan') && t.stage === 'unassigned').length },
    ];
    items = [
      ...(!docsVerified ? [{ lamp: 'red' as LampState, text: 'Weights disagree on SHP-2611-0482: fix in Document X-Ray' }] : []),
      ...(!w.cooUploaded ? [{ lamp: 'lever' as LampState, text: `Upload the certificate of origin for ${linked.id}` }] : []),
      ...(actuals.ebl !== undefined && actuals.lc === undefined ? [{ lamp: 'lever' as LampState, text: `Present the e-BL under ${linked.id}` }] : []),
    ];
  }

  return (
    <Plate
      className="mt-6"
      title={`Your book · ${WORK_LABEL[role]}`}
      meta="Your own work across every client. The shared shipment below is one line in it."
      action={
        <button onClick={() => setView('work')} className="key-btn !h-9 !text-[12.5px]">
          Open {WORK_LABEL[role]} <ArrowRight size={14} />
        </button>
      }
    >
      <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-6 max-lg:grid-cols-1">
        <div className="grid grid-cols-4 gap-px overflow-hidden rounded-[6px] bg-[var(--color-hairline)] max-sm:grid-cols-2">
          {figures.map((f) => (
            <div key={f.label} className="bg-[var(--hud-raised)] px-4 py-3">
              <div className="text-[11.5px] text-muted">{f.label}</div>
              <div className={`num mt-1 text-[22px] leading-none font-semibold ${f.hot ? 'text-[var(--color-amber)]' : 'text-ink'}`}>{f.value}</div>
            </div>
          ))}
        </div>
        <ul className="space-y-1.5">
          {items.slice(0, 4).map((it, i) => (
            <li key={i}>
              <button onClick={() => setView('work')} className="flex w-full items-center gap-2.5 rounded-[5px] px-2 py-1.5 text-left text-[13px] text-[var(--color-ink-2)] hover:bg-[var(--hud-raised)]">
                <LampDot state={it.lamp} blink={it.lamp === 'lever'} /> <span className="truncate">{it.text}</span>
              </button>
            </li>
          ))}
          {items.length === 0 && <li className="px-2 py-1.5 text-[13px] text-muted">Nothing in your book waits on you.</li>}
          {items.length > 4 && <li className="px-2 text-[12px] text-muted">and {items.length - 4} more</li>}
        </ul>
      </div>
    </Plate>
  );
}
