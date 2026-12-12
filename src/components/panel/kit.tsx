import { useEffect, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, Check, ChevronDown, LogOut, Repeat2 } from 'lucide-react';

import { ROLES } from '@/data/shipment';
import { formatTime } from '@/lib/format';
import { viewFromPath } from '@/lib/routes';
import { noticesFor, PERSONAS, PERSONA_BY_ID, unreadFor, useCollab, usePersona, type Notice, type PersonaId } from '@/store/collab';
import { useShipment } from '@/store/shipment';
import { LampDot, type LampState } from './RoutePanel';

/* --- Plate ----------------------------------------------------------------------------- */

/** An enamel plate: the one container on the panel. Screws only where a plate is fixed. */
export function Plate({
  title,
  meta,
  action,
  children,
  className,
  pad = true,
  screws = false,
  as: Tag = 'section',
}: {
  title?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  pad?: boolean;
  screws?: boolean;
  as?: 'section' | 'div' | 'aside';
}) {
  return (
    <Tag className={clsx('glass relative rounded-[8px]', className)}>
      {screws && (
        <>
          <span className="screw absolute top-2 left-2" aria-hidden />
          <span className="screw absolute top-2 right-2" style={{ ['--screw-rot' as string]: '-20deg' }} aria-hidden />
          <span className="screw absolute bottom-2 left-2" style={{ ['--screw-rot' as string]: '70deg' }} aria-hidden />
          <span className="screw absolute right-2 bottom-2" aria-hidden />
        </>
      )}
      {(title || action) && (
        <header className={clsx('flex items-start justify-between gap-3 border-b border-[var(--color-hairline)]', pad ? 'px-5 pt-4 pb-3' : 'px-5 pt-4 pb-3')}>
          <div className="min-w-0">
            {title && <h2 className="text-[15.5px] leading-tight font-semibold text-ink">{title}</h2>}
            {meta && <p className="mt-1 text-[12.5px] text-muted">{meta}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={clsx(pad && 'p-5 max-md:p-4')}>{children}</div>
    </Tag>
  );
}

/** A row of lamps and words: the panel's way of saying status. */
export function Indicator({ lamp, blink, children, className }: { lamp: LampState; blink?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2', className)}>
      <LampDot state={lamp} blink={blink} />
      <span>{children}</span>
    </span>
  );
}

/* --- Header controls -------------------------------------------------------------------- */

export function PanelClock() {
  const nowH = useShipment((s) => s.nowH);
  return (
    <div className="well flex h-10 items-center gap-2.5 px-3 max-lg:hidden" title="Demo clock: 1 second = 1 hour for demurrage">
      <LampDot state="green" />
      <div className="leading-none">
        <div className="num text-[13px] font-semibold text-ink">{formatTime(nowH, 'Asia/Kolkata', true)}</div>
        <div className="engraved mt-0.5 !text-[9.5px]">IST · live</div>
      </div>
    </div>
  );
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('keydown', key);
    };
  }, [open, close]);
  return ref;
}

const KIND_LAMP: Record<Notice['kind'], LampState> = { exception: 'red', reminder: 'amber', request: 'lever', update: 'green' };
const KIND_LABEL: Record<Notice['kind'], string> = { exception: 'Exception', reminder: 'Reminder', request: 'Request', update: 'Update' };

function ago(ms: number) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h` : `${Math.round(h / 24)}d`;
}

/** The notification bell: exceptions, reminders, requests and updates for this seat. */
export function NoticeBell() {
  const persona = usePersona();
  const notices = useCollab((s) => s.notices);
  const markRead = useCollab((s) => s.markRead);
  const setView = useShipment((s) => s.setView);
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  if (!persona) return null;
  const mine = noticesFor(notices, persona.role);
  const unread = unreadFor(notices, persona.role, persona.id);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="key-btn relative !h-10 !w-10 !px-0" aria-label={`Notifications, ${unread} unread`} aria-expanded={open}>
        <Bell size={16} />
        {unread > 0 && (
          <span className="num absolute -top-1.5 -right-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[var(--lamp-red)] px-1 text-[10.5px] font-bold text-white shadow-[0_0_0_2px_var(--enamel)]">{unread}</span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, clipPath: 'inset(0 0 100% 0)' }}
            animate={{ opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)' }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="glass-strong absolute top-12 right-0 z-[60] w-[380px] overflow-hidden rounded-[8px] max-sm:fixed max-sm:inset-x-3 max-sm:top-16 max-sm:w-auto"
            style={{ boxShadow: 'var(--hud-glass-lift)' }}
          >
            <div className="flex items-center justify-between border-b border-[var(--color-hairline)] px-4 py-3">
              <span className="engraved !text-[11px] !text-[var(--color-ink-2)]">Signals for {ROLES[persona.role].label}</span>
              <button onClick={() => markRead(mine.map((n) => n.id))} className="text-[12px] font-semibold text-[var(--lever)] hover:underline">
                Mark all read
              </button>
            </div>
            <ol className="scroll-quiet max-h-[420px] overflow-y-auto">
              {mine.length === 0 && <li className="px-4 py-8 text-center text-[13px] text-muted">Nothing for this seat yet.</li>}
              {mine.slice(0, 30).map((n) => {
                const read = n.readBy.includes(persona.id);
                return (
                  <li key={n.id}>
                    <button
                      onClick={() => {
                        markRead([n.id]);
                        if (n.link) setView(viewFromPath(n.link));
                        setOpen(false);
                      }}
                      className={clsx('flex w-full gap-3 border-b border-[var(--color-hairline)] px-4 py-3 text-left transition-colors hover:bg-white/60', read && 'opacity-60')}
                    >
                      <LampDot state={KIND_LAMP[n.kind]} blink={!read && n.kind === 'exception'} className="mt-1" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="engraved !text-[9.5px]">{KIND_LABEL[n.kind]}</span>
                          <span className="num text-[11px] text-subtle">{ago(n.at)}</span>
                        </span>
                        <span className="mt-0.5 block text-[13px] leading-snug font-semibold text-ink">{n.title}</span>
                        <span className="mt-0.5 line-clamp-2 block text-[12px] leading-snug text-muted">{n.body}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Who is signed in; switch seat or sign out. */
export function SeatMenu({ wide = true }: { wide?: boolean }) {
  const persona = usePersona();
  const signIn = useCollab((s) => s.signIn);
  const signOut = useCollab((s) => s.signOut);
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  if (!persona) return null;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="key-btn !h-10 gap-2.5 !pr-2.5 !pl-1.5" aria-expanded={open} aria-haspopup="menu">
        <SeatBadge id={persona.id} size={28} />
        {wide && (
          <span className="text-left leading-tight max-xl:hidden">
            <span className="block text-[12.5px] font-semibold">{persona.person}</span>
            <span className="block text-[11px] font-medium text-muted">{ROLES[persona.role].label}{persona.id === 'driver' ? ' · driver' : ''}</span>
          </span>
        )}
        <ChevronDown size={14} className="text-muted" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="glass-strong absolute top-12 right-0 z-[60] w-[300px] overflow-hidden rounded-[8px] p-1.5"
            style={{ boxShadow: 'var(--hud-glass-lift)' }}
          >
            <div className="engraved flex items-center gap-1.5 px-2.5 pt-1.5 pb-2 !text-[10px]">
              <Repeat2 size={12} /> Switch seat on the same shipment
            </div>
            {PERSONAS.map((p) => (
              <button
                key={p.id}
                role="menuitemradio"
                aria-checked={p.id === persona.id}
                onClick={() => {
                  signIn(p.id);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-left hover:bg-white/70"
              >
                <SeatBadge id={p.id} size={26} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block text-[12.5px] font-semibold text-ink">{p.person}</span>
                  <span className="block truncate text-[11px] text-muted">{p.org}</span>
                </span>
                {p.id === persona.id && <Check size={14} className="text-[var(--lever)]" />}
              </button>
            ))}
            <div className="my-1 h-px bg-[var(--color-hairline)]" />
            <button onClick={() => signOut()} className="flex w-full items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-left text-[12.5px] font-semibold text-ink hover:bg-white/70">
              <LogOut size={14} className="text-muted" /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const SEAT_HUE: Record<PersonaId, string> = {
  exporter: '#2747b8',
  forwarder: '#3a4aa6',
  broker: '#1f7a47',
  transporter: '#5b3f9e',
  driver: '#7a4f12',
};

/** A seat's enamel badge: initials struck into a coloured plate. */
export function SeatBadge({ id, size = 32 }: { id: PersonaId; size?: number }) {
  const p = PERSONA_BY_ID[id];
  return (
    <span
      className="grid shrink-0 place-items-center rounded-[5px] font-bold text-white"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        fontFamily: 'var(--font-plate)',
        fontStretch: '80%',
        background: `linear-gradient(${SEAT_HUE[id]}, color-mix(in oklab, ${SEAT_HUE[id]} 78%, #000))`,
        boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.25), 0 1px 0 rgb(0 0 0 / 0.2)',
      }}
      aria-hidden
    >
      {p.initials}
    </span>
  );
}

export { SEAT_HUE };
