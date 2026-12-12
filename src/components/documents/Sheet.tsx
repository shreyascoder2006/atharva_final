import type { ReactNode } from 'react';
import clsx from 'clsx';
import { motion } from 'motion/react';
import { BadgeCheck, Lock } from 'lucide-react';

/**
 * A trade document as paper: letterhead, ruled form boxes, barcode and signature.
 * Used on the X-Ray light table and in the vault viewer.
 */
export function Sheet({ title, refNo, issuer, children, foot, stamp, className }: { title: string; refNo: string; issuer: string; children: ReactNode; foot?: ReactNode; stamp?: ReactNode; className?: string }) {
  return (
    <div className={clsx('sheet relative flex flex-col text-[#23282a]', className)}>
      <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
        <div className="min-w-0">
          <div className="text-[12px] leading-snug text-[#5b6264]">{issuer}</div>
          <div className="plate-title mt-1 text-[21px] leading-[1.05] text-[#171b1c]">{title}</div>
        </div>
        <div className="shrink-0 text-right">
          <Barcode value={refNo} />
          <div className="num mt-1 text-[10.5px] text-[#23282a]">{refNo}</div>
        </div>
      </div>
      <div className="mx-5 flex-1 border-t-2 border-[#23282a]">{children}</div>
      {foot && <div className="px-5 pt-4 pb-5">{foot}</div>}
      {stamp}
    </div>
  );
}

/** Bars derived from the reference, so each document carries its own. Decorative, not scannable. */
export function Barcode({ value, width = 92, height = 24 }: { value: string; width?: number; height?: number }) {
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  for (const ch of value) {
    const c = ch.charCodeAt(0);
    for (let b = 0; b < 3; b++) {
      const w = 1 + ((c >> (b * 2)) & 3) * 0.6;
      bars.push({ x, w });
      x += w + 1 + ((c >> b) & 1);
    }
  }
  return (
    <svg width={width} height={height} viewBox={`0 0 ${x} 24`} preserveAspectRatio="none" aria-hidden className="ml-auto block">
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={24} fill="#23282a" />
      ))}
    </svg>
  );
}

/** A printed form box: small caption, typed value. */
export function Box({ label, value, redacted, wide, children }: { label: string; value?: string; redacted?: boolean; wide?: boolean; children?: ReactNode }) {
  return (
    <div className={clsx('min-w-0 border-b border-[#23282a]/25 px-2 py-2', wide && 'col-span-2')}>
      <div className="text-[11px] leading-none text-[#5b6264]">{label}</div>
      <div className="num mt-1.5 text-[12.5px] leading-snug font-medium break-words">{redacted ? <Redacted /> : (value ?? children)}</div>
    </div>
  );
}

export function Redacted() {
  return (
    <span className="inline-flex h-[17px] w-28 items-center gap-1 bg-[#171b1c] px-1.5 text-[10px] text-white/80" aria-label="Hidden for this seat">
      <Lock size={9} /> hidden
    </span>
  );
}

/** A signature line. The stroke is drawn from the name, so people sign differently. */
export function Signature({ name, caption, signed = true }: { name: string; caption: string; signed?: boolean }) {
  let seed = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  let d = 'M4 26';
  for (let i = 0; i < 9; i++) {
    const x = 4 + i * 13;
    const up = i % 2 === 0;
    d += ` C${x + 3} ${up ? 4 + rnd() * 8 : 34}, ${x + 9 + rnd() * 5} ${up ? 2 + rnd() * 10 : 30}, ${x + 13} ${18 + rnd() * 10}`;
  }
  return (
    <div className="w-[160px]">
      <svg viewBox="0 0 130 38" className="h-9 w-full" aria-hidden>
        {signed && <path d={d} fill="none" stroke="#1d3a8f" strokeWidth={1.3} strokeLinecap="round" />}
      </svg>
      <div className="border-t border-[#23282a]/50 pt-1 text-[11px] leading-tight text-[#5b6264]">
        <span className="text-[#23282a]">{name}</span>
        <br />
        {caption}
      </div>
    </div>
  );
}

export function ShaStamp({ hash }: { hash: string }) {
  return (
    <motion.div
      initial={{ scale: 1.8, opacity: 0, rotate: -18 }}
      animate={{ scale: 1, opacity: 0.92, rotate: -7 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="absolute right-5 bottom-5 rounded-[4px] border-2 border-[#1c6b45] px-2.5 py-1.5 text-[#1c6b45]"
    >
      <div className="flex items-center gap-1 text-[12px] font-bold">
        <BadgeCheck size={13} /> Sealed
      </div>
      <div className="num mt-0.5 text-[10.5px]">
        {hash.slice(0, 10)}…{hash.slice(-6)}
      </div>
    </motion.div>
  );
}
