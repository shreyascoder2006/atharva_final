import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { BadgeCheck, Building2, Check, Copy, Factory, Fingerprint, Handshake, Plane, RefreshCw, Ship } from 'lucide-react';

import { DashPage, Segmented, ShipmentPicker } from '@/components/dash/kit';
import { ComplianceTab } from '@/components/autopilot/ComplianceTab';
import { Clearance } from '@/components/documents/Clearance';
import { Vault } from '@/components/documents/Vault';
import { SharedDocs } from '@/components/panel/SharedDocs';
import { useAutopilotTarget } from '@/autopilot/registry';
import { useAutopilot, type DocsTab } from '@/autopilot/store';
import { T } from '@/autopilot/targets';
import { XrayStudio } from '@/components/xray/DocXrayModal';
import { FLEET } from '@/data/fleet';
import { FLAGSHIP, type Role, type ShipmentId } from '@/data/shipment';
import { formatStamp, hourToDate } from '@/lib/format';
import { sha256Hex } from '@/lib/hash';
import { TONE_HEX } from '@/lib/palette';
import { milestoneStatuses, type Schedule } from '@/lib/schedule';
import { partyOf, useScheduleFor, useShipment, type ShipmentState } from '@/store/shipment';

export default function DocumentsPage() {
  const id = useShipment((s) => s.selected);
  const setView = useShipment((s) => s.setView);
  const tab = useAutopilot((s) => s.ws.docsTab);
  const planned = useAutopilot((s) => !!s.brief.intent);
  const setTab = (v: DocsTab) => useAutopilot.getState().setWs({ docsTab: v });
  const tabRef = useAutopilotTarget<HTMLDivElement>(T.documents.tab, { select: (v) => (v === 'vault' || v === 'compliance') && setTab(v) });
  const [docId, setDocId] = useState<string | null>(null);
  // A plan made with the autopilot has its own checklist; show it first while one is open.
  const [live, setLive] = useState(false);
  const onPlan = planned && !live;
  const show = (anchor: string) => {
    setTab('vault');
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })));
  };
  return (
    <DashPage
      view="documents"
      subtitle={tab === 'vault' ? 'The papers on this shipment, checked against each other, with access set seat by seat.' : 'What each gate asks for, who owes it, and what is already proven.'}
      actions={tab === 'vault' || !onPlan ? <ShipmentPicker /> : undefined}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div ref={tabRef} className="w-fit">
          <Segmented
            id="docs-tab"
            label="Documents view"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'vault', label: 'Documents' },
              { value: 'compliance', label: 'Compliance' },
            ]}
          />
        </div>
        {tab === 'compliance' && planned && (
          <Segmented
            id="compliance-source"
            label="Compliance for"
            value={onPlan ? 'plan' : 'live'}
            onChange={(v) => setLive(v === 'live')}
            options={[
              { value: 'plan', label: 'Autopilot plan' },
              { value: 'live', label: 'Live shipment' },
            ]}
          />
        )}
      </div>
      {tab === 'compliance' ? (
        onPlan ? (
          <ComplianceTab />
        ) : (
          <Clearance
            key={id}
            id={id}
            onOpenDoc={(d) => {
              setDocId(d);
              show('vault');
            }}
            onXray={() => show('xray')}
          />
        )
      ) : (
        <div className="flex flex-col gap-5">
          <section id="xray" className="glass scroll-mt-4 overflow-hidden rounded-[8px]">
            <XrayStudio key={id} shipment={id} onContinue={() => setView('tower')} />
          </section>
          <Vault id={id} docId={docId} onPick={setDocId} />
          <ChainOfCustody id={id} />
          <SharedDocs />
        </div>
      )}
    </DashPage>
  );
}

/* --- Chain of custody ------------------------------------------------------------------- */

interface Step {
  party: 'Exporter' | 'Forwarder' | 'Carrier' | 'Consignee';
  org: string;
  action: string;
  role: Role | null;
  status: 'signed' | 'pending' | 'blocked';
  atH: number;
  note?: string;
}

const STEP_ICON = { Exporter: Factory, Forwarder: Handshake, Carrier: Ship, Consignee: Building2 } as const;

function custodySteps(id: ShipmentId, s: ShipmentState, schedule: Schedule): { doc: string; steps: Step[] } {
  const st = milestoneStatuses(schedule, s.nowH, s.nowH);
  const at = (m: string) => schedule.byId[m]?.actualH ?? schedule.byId[m]?.plannedH ?? s.nowH;
  const done = (m: string) => st[m] === 'done';
  const ff = partyOf(s.assignments, id, 'forwarder').org;
  const exp = FLEET[id].parties.exporter.org;

  if (id === FLAGSHIP) {
    const ebl = s.actuals.ebl;
    return {
      doc: 'e-BL KMOL-047W-0482',
      steps: [
        { party: 'Exporter', org: exp, action: 'Shipping instructions signed', role: 'exporter', status: 'signed', atH: -40 },
        {
          party: 'Forwarder',
          org: ff,
          action: 'e-BL issued as agent',
          role: 'forwarder',
          status: ebl !== undefined ? 'signed' : s.docsVerified ? 'pending' : 'blocked',
          atH: ebl ?? at('ebl'),
          note: ebl !== undefined ? undefined : !s.docsVerified ? 'Blocked by the gross weight mismatch' : s.actuals.leo === undefined ? 'Waits for LEO' : 'Ready to issue',
        },
        { party: 'Carrier', org: 'Konkan Ocean Lines', action: 'Shipped on board · master signature', role: null, status: done('loaded') ? 'signed' : 'pending', atH: at('loaded') },
        { party: 'Consignee', org: 'Rhein-Ruhr Antriebstechnik GmbH', action: 'Endorsed & surrendered at Rotterdam', role: null, status: done('ata') ? 'signed' : 'pending', atH: at('ata') },
      ],
    };
  }
  if (id === 'SHP-2611-0494') {
    const held = s.hold0494 === 'active';
    return {
      doc: 'e-BL KPL-112E-0494',
      steps: [
        { party: 'Exporter', org: exp, action: 'Shipping instructions signed', role: 'exporter', status: 'signed', atH: -30 },
        {
          party: 'Forwarder',
          org: ff,
          action: 'e-BL issued as agent',
          role: 'forwarder',
          status: done('loaded') ? 'signed' : held ? 'blocked' : 'pending',
          atH: at('loaded') + 1,
          note: held ? 'Blocked by the RMS hold at Mundra' : undefined,
        },
        { party: 'Carrier', org: 'Kutch Shipping Co.', action: 'Shipped on board · master signature', role: null, status: done('loaded') ? 'signed' : 'pending', atH: at('loaded') },
        { party: 'Consignee', org: 'Al Noor Textile Trading LLC', action: 'Surrendered at Jebel Ali', role: null, status: done('delivered') ? 'signed' : 'pending', atH: at('delivered') },
      ],
    };
  }
  return {
    doc: 'e-AWB AGL-HAWB-BLR-0519',
    steps: [
      { party: 'Exporter', org: exp, action: "Shipper's letter of instruction signed", role: 'exporter', status: 'signed', atH: -14 },
      { party: 'Forwarder', org: ff, action: 'House air waybill issued', role: 'forwarder', status: done('uld') ? 'signed' : 'pending', atH: at('uld') },
      { party: 'Carrier', org: 'Skybridge Cargo', action: 'MAWB executed · SKB 761 departed', role: null, status: done('atd') ? 'signed' : 'pending', atH: at('atd') },
      { party: 'Consignee', org: 'Rhein-Main Pharma Distribution', action: 'Released at FRA cargo', role: null, status: done('release') ? 'signed' : 'pending', atH: at('release') },
    ],
  };
}

const iso = (h: number) => hourToDate(h).toISOString().slice(0, 16) + 'Z';

/** The canonical record each signature hashes. Linking `prev` makes it a chain. */
function payloadOf(doc: string, i: number, step: Step, prev: string) {
  return { doc, seq: i + 1, party: step.party, org: step.org, action: step.action, signedAt: iso(step.atH), prev };
}

const GENESIS = '0'.repeat(64);

function ChainOfCustody({ id }: { id: ShipmentId }) {
  const state = useShipment();
  const schedule = useScheduleFor(id);
  const { doc, steps } = custodySteps(id, state, schedule);
  const signature = steps.map((s) => `${s.status}|${s.org}|${s.atH.toFixed(2)}`).join('/');
  const [hashes, setHashes] = useState<{ key: string; list: (string | null)[] }>({ key: '', list: [] });
  const [open, setOpen] = useState<number | null>(null);
  const key = `${doc}/${signature}`;

  // Real SHA-256 over each signature record, each linked to the one before it.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const list: (string | null)[] = [];
      let prev = GENESIS;
      for (let i = 0; i < steps.length; i++) {
        if (steps[i].status !== 'signed') {
          list.push(null);
          continue;
        }
        const h = await sha256Hex(JSON.stringify(payloadOf(doc, i, steps[i], prev)));
        list.push(h);
        prev = h;
      }
      if (!cancelled) setHashes({ key, list });
    })();
    return () => {
      cancelled = true;
    };
    // `key` captures every input to the chain.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const list = hashes.key === key ? hashes.list : [];
  const signed = steps.filter((s) => s.status === 'signed').length;

  return (
    <section className="glass rounded-[8px] px-6 pt-5 pb-6" aria-label="Who signed the title document">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-semibold text-ink">
          Who has signed <span className="num text-[15px]">{doc.replace('e-BL ', '').replace('e-AWB ', '')}</span>
        </h2>
        <span className="text-[13px] text-muted">
          <span className="num text-ink">{signed}</span> of <span className="num text-ink">{steps.length}</span> signatures. Select a fingerprint to check it.
        </span>
      </header>
      <ol className="mt-6 grid grid-cols-4 max-md:grid-cols-1 max-md:gap-5">
        {steps.map((s, i) => {
          const Icon = s.party === 'Carrier' && id === 'SHP-2611-0519' ? Plane : STEP_ICON[s.party];
          const ok = s.status === 'signed';
          const hash = list[i];
          return (
            <li key={s.party} className="relative pr-6">
              {i < steps.length - 1 && <span className={clsx('absolute top-[19px] right-2 left-[50px] max-md:hidden', ok && steps[i + 1].status === 'signed' ? 'h-[3px] rounded-full bg-[var(--graphite)]' : 'border-t-2 border-dashed border-[#a9b0a9]')} />}
              <span className={clsx('relative grid h-10 w-10 place-items-center rounded-[7px]', ok ? 'bg-[var(--graphite)] text-white' : s.status === 'blocked' ? 'bg-white text-[var(--color-crimson)] shadow-[inset_0_0_0_2px_var(--color-crimson)]' : 'bg-white text-muted shadow-[inset_0_0_0_1px_rgb(28_35_33/0.3)]')}>
                <Icon size={17} />
                {ok && (
                  <span className="absolute -right-1 -bottom-1 grid h-4 w-4 place-items-center rounded-full bg-[#1c6b45] text-white">
                    <Check size={10} strokeWidth={3} />
                  </span>
                )}
              </span>
              <h3 className="mt-3 text-[13.5px] font-semibold text-ink">{s.org}</h3>
              <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{s.action.replace(' · ', ', ')}</p>
              <p className={clsx('mt-1.5 text-[12.5px]', s.status === 'blocked' ? 'font-semibold text-[var(--color-crimson)]' : 'text-ink')}>{ok ? <span className="num">{formatStamp(s.atH).slice(4, 16)}</span> : (s.note ?? `Due ${formatStamp(s.atH).slice(4, 10)}`)}</p>
              {hash && (
                <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} aria-label={`Check the ${s.party} signature`} className={clsx('num mt-2 inline-flex h-7 items-center gap-1.5 rounded-[4px] px-2 text-[11.5px] text-ink transition-colors', open === i ? 'bg-white shadow-[inset_0_0_0_1.5px_var(--graphite)]' : 'bg-[rgb(28_35_33/0.07)] hover:bg-[rgb(28_35_33/0.12)]')}>
                  <Fingerprint size={12} /> {hash.slice(0, 6)}…{hash.slice(-4)}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <AnimatePresence initial={false}>
        {open !== null && list[open] && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <Verifier doc={doc} steps={steps} hashes={list} index={open} />
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function Verifier({ doc, steps, hashes, index }: { doc: string; steps: Step[]; hashes: (string | null)[]; index: number }) {
  const hash = hashes[index]!;
  const prev = useMemo(() => {
    for (let i = index - 1; i >= 0; i--) if (hashes[i]) return hashes[i]!;
    return GENESIS;
  }, [hashes, index]);
  const payload = payloadOf(doc, index, steps[index], prev);
  const [result, setResult] = useState<{ ok: boolean; at: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const pushToast = useShipment((s) => s.pushToast);

  const copy = async () => {
    let ok: boolean;
    try {
      await navigator.clipboard.writeText(hash);
      ok = true;
    } catch {
      // Clipboard API refused (insecure context or permissions): fall back to a selection copy.
      const ta = document.createElement('textarea');
      ta.value = hash;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    }
    setCopied(ok);
    setTimeout(() => setCopied(false), 1400);
    pushToast(
      ok
        ? { tone: 'emerald', title: 'SHA-256 copied to clipboard', body: `${steps[index].party} signature on ${doc} · ${hash.slice(0, 16)}…${hash.slice(-8)}` }
        : { tone: 'amber', title: 'Copy blocked by the browser', body: 'Select the hash in the panel and copy it manually.' },
      3200,
    );
  };

  const verify = async () => {
    setBusy(true);
    const again = await sha256Hex(JSON.stringify(payload));
    await new Promise((r) => setTimeout(r, 350));
    setResult({ ok: again === hash, at: new Date().toLocaleTimeString('en-GB') });
    setBusy(false);
  };

  return (
    <div className="well mt-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[13.5px] font-semibold text-ink">Signature {index + 1}, {steps[index].org}</div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => void copy()}
            aria-label="Copy SHA-256 hash"
            className="key-btn !h-8"
          >
            {copied ? <Check size={12} className="text-emerald" /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            onClick={verify}
            disabled={busy}
            className="key-btn !h-8 disabled:opacity-60"
          >
            <RefreshCw size={12} className={busy ? 'animate-spin' : ''} /> Check again
          </button>
        </div>
      </div>
      <div className="num mt-2 grid grid-cols-4 gap-x-2 text-[12.5px] font-semibold break-all text-ink max-sm:grid-cols-2">
        {[0, 1, 2, 3].map((q) => (
          <span key={q}>{hash.slice(q * 16, q * 16 + 16)}</span>
        ))}
      </div>
      <pre className="num scroll-quiet mt-3 max-h-[170px] overflow-auto rounded-[5px] bg-[#fbfbf8] p-3 text-[12px] leading-relaxed text-muted">
        {JSON.stringify(payload, null, 2)}
      </pre>
      <AnimatePresence>
        {result && (
          <motion.div
            key={result.at}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-2.5 flex items-center gap-1.5 text-[13px] font-semibold"
            style={{ color: result.ok ? TONE_HEX.emerald : TONE_HEX.crimson }}
          >
            <BadgeCheck size={14} />
            {result.ok ? `Fingerprint matches. The chain is intact, checked at ${result.at}.` : 'Fingerprint does not match. The record was changed.'}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

