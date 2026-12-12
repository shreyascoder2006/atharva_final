import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, Lock, ScanLine, TriangleAlert, X } from 'lucide-react';

import { FLEET } from '@/data/fleet';
import { FLAGSHIP, XRAY_FIELDS, XRAY_FIX, type Access, type ShipmentId, type XrayFieldKey } from '@/data/shipment';
import { XRAY_SETS, type XrayDocSpec } from '@/data/xray';
import { formatStamp } from '@/lib/format';
import { useShipment } from '@/store/shipment';
import { Barcode, Redacted, ShaStamp } from '@/components/documents/Sheet';
import { LampDot } from '@/components/panel/RoutePanel';

type DocKey = XrayDocSpec['id'];

interface Link {
  key: string;
  field: XrayFieldKey;
  d: string;
  ok: boolean;
}

export function DocXrayModal() {
  const open = useShipment((s) => s.xrayOpen);
  const setXray = useShipment((s) => s.setXray);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/55" onClick={() => setXray(false)} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="AI Document X-Ray"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="glass-strong relative flex max-h-[calc(100vh-32px)] w-[1180px] max-w-full flex-col overflow-hidden rounded-[8px]"
          >
            <XrayStudio shipment={FLAGSHIP} onClose={() => setXray(false)} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Field-level reconciliation of a shipment's three trade documents, with live bezier
 * connectors between matching fields. Used as the X-Ray modal on the Control Tower
 * and full-page in the Document Vault (`onClose` omitted).
 */
export function XrayStudio({ shipment, onClose, onContinue }: { shipment: ShipmentId; onClose?: () => void; onContinue?: () => void }) {
  const page = !onClose;
  const role = useShipment((s) => s.role);
  const flagshipVerified = useShipment((s) => s.docsVerified);
  const eblHash = useShipment((s) => s.eblHash);
  const resolveDocs = useShipment((s) => s.resolveDocs);
  const setRole = useShipment((s) => s.setRole);
  const [scanning, setScanning] = useState(false);
  const [scan, setScan] = useState<'idle' | 'running' | 'done'>('idle');
  // The field under the pointer: its twins in the other documents and its connectors light up.
  const [hover, setHover] = useState<XrayFieldKey | null>(null);
  const pushToast = useShipment((s) => s.pushToast);

  const stage = useRef<HTMLDivElement>(null);
  const rows = useRef(new Map<string, HTMLElement>());
  const [links, setLinks] = useState<Link[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const set = XRAY_SETS[shipment];
  const ORDER = set.docs.map((d) => d.id);
  // Only the flagship carries the seeded discrepancy; the others reconcile cleanly.
  const seeded = shipment === FLAGSHIP;
  const docsVerified = seeded ? flagshipVerified : true;
  const specOf = (id: DocKey) => set.docs.find((d) => d.id === id)!;
  const access = (id: DocKey): Access => FLEET[shipment].documents.find((d) => d.id === id)?.access[role] ?? 'full';
  const restrictionOf = (id: DocKey) => FLEET[shipment].documents.find((d) => d.id === id)?.restriction;
  const canAmend = role === 'exporter' || role === 'broker';
  const mismatches = docsVerified ? 0 : 1;

  const valueOf = (doc: DocKey, field: XrayFieldKey) =>
    seeded && docsVerified && doc === XRAY_FIX.doc && field === XRAY_FIX.field ? XRAY_FIX.to : specOf(doc).values[field];

  // Connectors are measured from the live DOM so they track the cards through the open
  // animation, window resizes and scrolling.
  const measure = useCallback(() => {
    const root = stage.current;
    if (!root) return;
    const box = root.getBoundingClientRect();
    setSize({ w: box.width, h: root.scrollHeight });
    if (box.width < 860) {
      setLinks([]);
      return;
    }
    const out: Link[] = [];
    for (let i = 0; i < ORDER.length - 1; i++) {
      const a = ORDER[i];
      const b = ORDER[i + 1];
      if (access(a) === 'none' || access(b) === 'none') continue;
      for (const f of XRAY_FIELDS) {
        const ra = rows.current.get(`${a}:${f.key}`)?.getBoundingClientRect();
        const rb = rows.current.get(`${b}:${f.key}`)?.getBoundingClientRect();
        if (!ra || !rb) continue;
        const x1 = ra.right - box.left + 2;
        const y1 = ra.top + ra.height / 2 - box.top + root.scrollTop;
        const x2 = rb.left - box.left - 2;
        const y2 = rb.top + rb.height / 2 - box.top + root.scrollTop;
        const dx = (x2 - x1) * 0.55;
        out.push({
          key: `${a}-${b}-${f.key}`,
          field: f.key,
          d: `M${x1} ${y1} C${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
          ok: valueOf(a, f.key) === valueOf(b, f.key),
        });
      }
    }
    setLinks(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, docsVerified, shipment]);

  useLayoutEffect(() => {
    measure();
    const root = stage.current;
    if (!root) return;
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    window.addEventListener('resize', measure);
    // Follow the modal's entrance animation for its first half-second.
    let raf = 0;
    const until = performance.now() + 700;
    const follow = () => {
      measure();
      if (performance.now() < until) raf = requestAnimationFrame(follow);
    };
    raf = requestAnimationFrame(follow);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      cancelAnimationFrame(raf);
    };
  }, [measure]);

  const register = (doc: DocKey, field: XrayFieldKey) => (el: HTMLElement | null) => {
    const k = `${doc}:${field}`;
    if (el) rows.current.set(k, el);
    else rows.current.delete(k);
  };

  const resolve = async () => {
    setScanning(true);
    await new Promise((r) => setTimeout(r, 1400));
    await resolveDocs();
    setScanning(false);
  };

  const fieldCount = XRAY_FIELDS.length * set.docs.length;
  const runScan = async () => {
    setScan('running');
    await new Promise((r) => setTimeout(r, 1500));
    setScan('done');
    pushToast(
      mismatches
        ? {
            tone: 'crimson',
            title: `AI scan · ${mismatches} discrepancy in ${fieldCount} fields`,
            body: `Gross Weight: ${XRAY_FIX.from} on the invoice against ${XRAY_FIX.to} on the Packing List · ${Math.round(XRAY_FIX.confidence * 100)}% confidence.`,
          }
        : { tone: 'emerald', title: `AI scan · all ${fieldCount} fields reconcile`, body: `${set.docs.map((d) => d.title).join(', ')} agree on consignee, HS code, weight and equipment.` },
      4200,
    );
  };

  return (
    <>
      <header className="flex flex-wrap items-center gap-4 px-6 py-4 max-md:px-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-semibold text-ink">{mismatches ? 'One figure does not match' : 'All three papers agree'}</h2>
          <p className="mt-0.5 text-[13px] text-muted">{set.docs.map((d) => d.title).join(', ')}. Hover a field to trace it across.</p>
        </div>
        <span className="flex items-center gap-2 text-[13px] text-ink">
          <LampDot state={mismatches ? 'red' : 'green'} blink={!!mismatches} />
          <span className="num">{fieldCount - (mismatches ? 1 : 0)}</span> of <span className="num">{fieldCount}</span> fields agree
        </span>
        <button onClick={runScan} disabled={scan === 'running' || scanning} className="key-btn !h-9 disabled:opacity-60 max-sm:hidden">
          <ScanLine size={14} /> {scan === 'running' ? 'Scanning…' : 'Scan again'}
        </button>
        {onClose && (
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-[5px] text-muted hover:bg-black/5 hover:text-ink" aria-label="Close">
            <X size={17} />
          </button>
        )}
      </header>

      <div
        ref={stage}
        className={`light-table scroll-quiet relative px-7 py-8 max-md:px-4 ${page ? '' : 'min-h-0 flex-1 overflow-y-auto'}`}
      >
        <svg className="pointer-events-none absolute top-0 left-0 z-10" width={size.w} height={size.h} aria-hidden>
          <defs>
            <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" />
            </filter>
          </defs>
          {links.map((l) => {
            const color = l.ok ? '#6f8a7d' : '#ff6a5c';
            const dim = hover !== null && l.field !== hover;
            return (
              <g key={l.key} style={{ opacity: dim ? 0.15 : 1, transition: 'opacity 180ms ease' }}>
                <motion.path
                  d={l.d}
                  stroke={color}
                  strokeWidth={l.ok ? 4 : 7}
                  fill="none"
                  opacity={0}
                  filter="url(#glow)"
                  initial={false}
                  animate={{ opacity: l.ok ? 0 : [0.15, 0.5, 0.15] }}
                  transition={l.ok ? { duration: 0.4 } : { duration: 1.4, repeat: Infinity }}
                />
                <motion.path
                  d={l.d}
                  stroke={color}
                  strokeWidth={(l.ok ? 1.4 : 2.4) + (hover === l.field ? 1.2 : 0)}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={l.ok ? '0' : '6 5'}
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1, strokeDashoffset: l.ok ? 0 : [0, -22] }}
                  transition={{ pathLength: { duration: 0.6, ease: 'easeOut' }, strokeDashoffset: { duration: 0.8, repeat: Infinity, ease: 'linear' } }}
                />
              </g>
            );
          })}
        </svg>

        <AnimatePresence>
          {(scanning || scan === 'running') && (
            <motion.div
              key={scanning ? 'resolve' : 'scan'}
              className="pointer-events-none absolute inset-y-0 z-20 w-40 bg-gradient-to-r from-transparent to-white/20 after:absolute after:inset-y-0 after:right-0 after:w-[2px] after:bg-white after:shadow-[0_0_22px_5px_rgb(255_255_255/0.5)]"
              initial={{ left: '-10%' }}
              animate={{ left: '100%' }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.3, ease: 'easeInOut' }}
            />
          )}
        </AnimatePresence>

        <div className="relative grid grid-cols-1 gap-6 min-[860px]:grid-cols-3 min-[860px]:gap-[72px]">
          {set.docs.map((d) => {
            const a = access(d.id);
            return (
              <PaperCard
                key={d.id}
                title={d.title}
                refNo={d.ref}
                issuer={d.issuer}
                access={a}
                restriction={restrictionOf(d.id)}
                                stamp={seeded && d.id === 'ebl' && docsVerified && eblHash ? <ShaStamp hash={eblHash} /> : null}
              >
                <KeyFields doc={d} labels={set.fieldLabels} register={register} valueOf={valueOf} seeded={seeded} docsVerified={docsVerified} hover={hover} onHover={setHover} />
                {d.extras.map((x) => (
                  <Extra key={x.label} label={x.label} value={x.value} redacted={x.pricing && a === 'redacted'} />
                ))}
              </PaperCard>
            );
          })}
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={`${seeded}-${docsVerified}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="flex min-w-0 flex-1 items-start gap-3">
            {docsVerified ? <Check size={18} className="mt-0.5 shrink-0 text-[var(--color-emerald)]" /> : <TriangleAlert size={18} className="mt-0.5 shrink-0 text-[var(--color-crimson)]" />}
            <div className="max-w-[78ch] min-w-0 text-[13px] leading-snug">
              {!seeded ? (
                <>
                  <p className="font-semibold text-ink">Nothing for the broker to amend.</p>
                  <p className="mt-0.5 text-muted">Consignee, HS code, weight and equipment match on all three papers.</p>
                </>
              ) : docsVerified ? (
                <>
                  <p className="font-semibold text-ink">The invoice is amended and customs can proceed.</p>
                  <p className="num mt-0.5 text-[12px] text-muted">
                    e-BL fingerprint {eblHash?.slice(0, 20)}…, {formatStamp(useShipment.getState().nowH)}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-ink">
                    Change the invoice from <span className="num text-[var(--color-crimson)]">{XRAY_FIX.from}</span> to <span className="num">{XRAY_FIX.to}</span>
                  </p>
                  <p className="mt-0.5 text-muted">{XRAY_FIX.rationale}</p>
                  <p className="mt-0.5 text-[11.5px] text-subtle">Scripted demo result: the figures are fixed sample data, not a live document read.</p>
                </>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
        {!seeded ? null : !docsVerified ? (
          canAmend ? (
            <button onClick={resolve} disabled={scanning} className="lever-btn disabled:opacity-60">
              <ScanLine size={15} className={scanning ? 'animate-pulse' : ''} /> {scanning ? 'Amending…' : 'Amend the invoice'}
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <span className="max-w-[24ch] text-[12.5px] leading-snug text-muted">Only the exporter or customs broker can amend the invoice.</span>
              <button onClick={() => setRole('broker')} className="key-btn">
                View as broker <ArrowRight size={14} />
              </button>
            </div>
          )
        ) : (
          <button
            className="lever-btn"
            onClick={() => {
              setRole('broker');
              onClose?.();
              onContinue?.();
            }}
          >
            Continue to customs <ArrowRight size={15} />
          </button>
        )}
      </footer>
    </>
  );
}

function PaperCard({ title, refNo, issuer, access, restriction, stamp, children }: { title: string; refNo: string; issuer: string; access: Access; restriction?: string; stamp?: ReactNode; children: ReactNode }) {
  if (access === 'none')
    return (
      <div className="grid min-h-[420px] place-items-center rounded-[4px] border border-dashed border-white/25 p-6 text-center text-white">
        <div>
          <Lock size={20} className="mx-auto text-white/70" />
          <div className="mt-3 text-[14px] font-semibold">{title}</div>
          <div className="mt-1 max-w-[240px] text-[12.5px] leading-snug text-white/70">{restriction ?? 'Not shared with your seat.'}</div>
        </div>
      </div>
    );
  return (
    <div className="sheet relative text-[#23282a]">
      <div className="px-5 pt-5 pb-6">
        <div className="text-[12px] leading-snug text-[#5b6264]">{issuer}</div>
        <div className="mt-1 flex items-end justify-between gap-3">
          <div className="plate-title text-[21px] leading-[1.05] text-[#171b1c]">{title}</div>
          <Barcode value={refNo} width={64} height={20} />
        </div>
        <div className="num mt-1.5 text-[12px]">{refNo}</div>
        {access === 'redacted' && <div className="mt-1 text-[12px] text-[#7a5200]">Prices are hidden for your seat.</div>}
        <div className="mt-3 border-t-2 border-[#23282a] pt-2">{children}</div>
      </div>
      {stamp}
    </div>
  );
}

function KeyFields({
  doc,
  labels,
  register,
  valueOf,
  seeded,
  docsVerified,
  hover,
  onHover,
}: {
  doc: XrayDocSpec;
  labels: Record<XrayFieldKey, string>;
  register: (d: DocKey, f: XrayFieldKey) => (el: HTMLElement | null) => void;
  valueOf: (d: DocKey, f: XrayFieldKey) => string;
  seeded: boolean;
  docsVerified: boolean;
  hover: XrayFieldKey | null;
  onHover: (k: XrayFieldKey | null) => void;
}) {
  return (
    <div className="mb-3 space-y-1">
      {doc.order.map((key) => {
        const value = valueOf(doc.id, key);
        const bad = seeded && !docsVerified && key === XRAY_FIX.field && (doc.id === 'ci' || doc.id === 'pl');
        const fixed = seeded && docsVerified && doc.id === XRAY_FIX.doc && key === XRAY_FIX.field;
        return (
          <motion.div
            key={key}
            ref={register(doc.id, key)}
            onMouseEnter={() => onHover(key)}
            onMouseLeave={() => onHover(null)}
            style={{
              opacity: hover !== null && hover !== key ? 0.5 : 1,
              outline: hover === key ? '2px solid #23282a' : '2px solid transparent',
              outlineOffset: 2,
              transition: 'opacity 160ms ease, outline-color 160ms ease',
            }}
            className="relative cursor-default rounded-[2px] px-2.5 py-2"
            animate={{
              backgroundColor: bad ? 'rgba(220,38,38,0.07)' : fixed ? 'rgba(5,150,105,0.08)' : 'rgba(35,40,42,0.035)',
              boxShadow: bad
                ? ['inset 0 0 0 1px rgba(220,38,38,0.3), 0 0 0 0px rgba(220,38,38,0)', 'inset 0 0 0 1px rgba(220,38,38,0.55), 0 0 0 4px rgba(220,38,38,0.10)', 'inset 0 0 0 1px rgba(220,38,38,0.3), 0 0 0 0px rgba(220,38,38,0)']
                : fixed
                  ? 'inset 0 0 0 1px rgba(5,150,105,0.35)'
                  : 'inset 0 0 0 1px rgba(35,40,42,0.14)',
            }}
            transition={bad ? { boxShadow: { duration: 1.6, repeat: Infinity }, backgroundColor: { duration: 0.4 } } : { duration: 0.4 }}
          >
            <div className="text-[11px] text-[#5b6264]">{labels[key]}</div>
            <div className={`truncate mt-0.5 text-[13px] font-semibold ${key === 'consignee' ? '' : 'num'}`} style={{ color: bad ? '#b3261c' : '#171b1c' }}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={value}
                  initial={{ opacity: 0, y: 8, filter: 'blur(3px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -8 }}
                  className="inline-block"
                >
                  {value}
                </motion.span>
              </AnimatePresence>
              {fixed && <span className="num ml-2 text-[11.5px] font-medium text-[#5b6264] line-through">{XRAY_FIX.from}</span>}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

function Extra({ label, value, redacted }: { label: string; value: string; redacted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[#23282a]/20 px-1 py-1.5 text-[12px]">
      <span className="text-[#5b6264]">{label}</span>
      {redacted ? <Redacted /> : <span className="num truncate font-medium">{value}</span>}
    </div>
  );
}
