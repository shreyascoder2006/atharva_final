import { useRef, useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Eye, FileUp, History, Lock, Trash2 } from 'lucide-react';

import { ROLE_ORDER, ROLES, type Role } from '@/data/shipment';
import { DOC_KINDS, PERSONA_BY_ID, sha256Hex, useCollab, usePersona, type DocKind, type SharedDoc } from '@/store/collab';
import { Plate } from './kit';

const MAX_INLINE = 1_500_000;

function size(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function stamp(ms: number) {
  return new Date(ms).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}

/**
 * Shared documents: upload a real file, fingerprint it with SHA-256 in the browser, and
 * decide which seats may open it. Every view, download and change of access is logged.
 */
export function SharedDocs() {
  const persona = usePersona();
  const docs = useCollab((s) => s.docs);
  const addDoc = useCollab((s) => s.addDoc);
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<DocKind>('Certificate of origin');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  if (!persona) return null;
  const role = persona.role;
  const visible = docs.filter((d) => d.uploadedBy === persona.id || PERSONA_BY_ID[d.uploadedBy].role === role || d.sharedWith.includes(role));
  const hidden = docs.length - visible.length;

  const ingest = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    for (const f of Array.from(files)) {
      const buf = await f.arrayBuffer();
      const hash = await sha256Hex(buf);
      let dataUrl: string | undefined;
      if (f.size <= MAX_INLINE) {
        dataUrl = await new Promise<string>((res) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result));
          r.readAsDataURL(f);
        });
      }
      addDoc({ name: f.name, kind, sizeBytes: f.size, mime: f.type || 'application/octet-stream', shipmentRef: 'SHP-2611-0482', uploadedBy: persona.id, sharedWith: [role], sha256: hash, dataUrl });
    }
    setBusy(false);
  };

  return (
    <Plate
      title="Shared files"
      meta="Upload once. Choose who may open it. Every open and download is logged on the record."
      pad={false}
      action={
        <span className="flex items-center gap-1.5 text-[12px] text-muted">
          <Lock size={13} /> Fingerprinted in your browser
        </span>
      }
    >
      <div className="grid grid-cols-[300px_minmax(0,1fr)] max-lg:grid-cols-1">
        <div className="border-r border-[var(--color-hairline)] p-5 max-lg:border-r-0 max-lg:border-b">
          <label className="block">
            <span className="mb-1 block text-[12px] text-muted">Document type</span>
            <select className="field" value={kind} onChange={(e) => setKind(e.target.value as DocKind)}>
              {DOC_KINDS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              void ingest(e.dataTransfer.files);
            }}
            className={clsx('well mt-3 flex w-full flex-col items-center justify-center gap-2 px-4 py-8 text-center transition-colors', drag && '!bg-[color-mix(in_oklab,var(--lever)_10%,var(--enamel-well))]')}
          >
            <FileUp size={22} className="text-[var(--lever)]" />
            <span className="text-[13px] font-semibold text-ink">{busy ? 'Fingerprinting…' : 'Drop a file or choose one'}</span>
            <span className="text-[12px] text-muted">PDF, image or spreadsheet. Kept in this browser for the demo.</span>
          </button>
          <input ref={input} type="file" multiple className="sr-only" onChange={(e) => void ingest(e.target.files).then(() => e.target && (e.target.value = ''))} />
          {hidden > 0 && (
            <p className="mt-3 text-[12px] text-subtle">
              {hidden} file{hidden === 1 ? '' : 's'} on this shipment {hidden === 1 ? 'is' : 'are'} not shared with your seat.
            </p>
          )}
        </div>
        <div className="min-w-0">
          {visible.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13px] text-muted">No shared files yet. Upload the certificate of origin to close the broker’s task.</div>
          ) : (
            <ul className="divide-y divide-[var(--color-hairline)]">
              {visible.map((d) => (
                <DocRow key={d.id} d={d} mine={d.uploadedBy === persona.id} open={open === d.id} onToggle={() => setOpen((o) => (o === d.id ? null : d.id))} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </Plate>
  );
}

function DocRow({ d, mine, open, onToggle }: { d: SharedDoc; mine: boolean; open: boolean; onToggle: () => void }) {
  const shareDoc = useCollab((s) => s.shareDoc);
  const logAccess = useCollab((s) => s.logAccess);
  const removeDoc = useCollab((s) => s.removeDoc);
  const toggle = (r: Role) => shareDoc(d.id, d.sharedWith.includes(r) ? d.sharedWith.filter((x) => x !== r) : [...d.sharedWith, r]);
  const owner = PERSONA_BY_ID[d.uploadedBy];
  return (
    <li className="px-5 py-3.5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-9 shrink-0 place-items-center rounded-[3px] bg-[var(--plate-hi)] text-[10px] font-bold text-muted shadow-[inset_0_0_0_1px_var(--color-hairline)]">
          {(d.name.split('.').pop() ?? 'FILE').slice(0, 4).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="truncate text-[13.5px] font-semibold text-ink">{d.name}</span>
            <span className="text-[12px] text-muted">{d.kind}</span>
          </div>
          <div className="num mt-0.5 text-[12px] text-subtle">
            {size(d.sizeBytes)} · {owner.org.split(' ')[0]} · {stamp(d.at)} · sha256 {d.sha256.slice(0, 12)}…
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[12px] text-muted">Shared with</span>
            {ROLE_ORDER.map((r) => {
              const on = d.sharedWith.includes(r) || owner.role === r;
              return (
                <button
                  key={r}
                  disabled={!mine || owner.role === r}
                  onClick={() => toggle(r)}
                  aria-pressed={on}
                  className={clsx(
                    'h-6 rounded-[3px] px-2 text-[12px] font-semibold transition-colors disabled:cursor-default',
                    on ? 'bg-[var(--color-ink)] text-white' : 'bg-[var(--enamel-deep)] text-muted',
                    mine && owner.role !== r && 'hover:ring-1 hover:ring-[var(--lever)]',
                  )}
                  title={mine ? `${on ? 'Revoke' : 'Grant'} access for the ${ROLES[r].label}` : undefined}
                >
                  {ROLES[r].label.replace('Freight ', '').replace('Customs ', '')}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {d.dataUrl && (
            <>
              <a href={d.dataUrl} target="_blank" rel="noreferrer" onClick={() => logAccess(d.id, 'viewed')} className="key-btn !h-8 !w-8 !px-0" aria-label={`Open ${d.name}`}>
                <Eye size={14} />
              </a>
              <a href={d.dataUrl} download={d.name} onClick={() => logAccess(d.id, 'downloaded')} className="key-btn !h-8 !w-8 !px-0" aria-label={`Download ${d.name}`}>
                <Download size={14} />
              </a>
            </>
          )}
          <button onClick={onToggle} className="key-btn !h-8 !w-8 !px-0" aria-label="Access log" aria-expanded={open}>
            <History size={14} />
          </button>
          {mine && (
            <button onClick={() => removeDoc(d.id)} className="key-btn !h-8 !w-8 !px-0 hover:!text-[var(--color-crimson)]" aria-label={`Remove ${d.name}`}>
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.ol initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="well mt-3 ml-12 overflow-hidden">
            {[...d.log].reverse().map((e, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 border-b border-[var(--color-hairline)] px-3 py-1.5 text-[12px] last:border-0">
                <span>
                  <strong className="font-semibold text-ink">{PERSONA_BY_ID[e.by].person}</strong> <span className="text-muted">{e.action}</span>
                  {e.detail && <span className="text-muted"> · {e.detail}</span>}
                </span>
                <span className="num shrink-0 text-[12px] text-subtle">{stamp(e.at)}</span>
              </li>
            ))}
          </motion.ol>
        )}
      </AnimatePresence>
    </li>
  );
}
