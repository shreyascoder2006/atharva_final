import { useAutopilotTarget } from '@/autopilot/registry';
import { T } from '@/autopilot/targets';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Ship,
  Truck,
  Earth,
  LayoutPanelTop,
  BriefcaseBusiness,
  Radar,
  Inbox,
  FileCheck2,
  Handshake,
  Leaf,
  MessagesSquare,
  Package,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

import { Logo } from '@/components/hud/TopBar';
import { Dot, Kbd, RoleAvatar } from '@/components/hud/ui';
import { LIVE_VIEWS } from '@/data/liveViews';
import { PARTNERS } from '@/data/partners';
import { WATCHLIST } from '@/data/portfolio';
import { DOCUMENTS, ROLE_ORDER, ROLES, SHIPMENT_IDS } from '@/data/shipment';
import { VIEW_GROUPS, VIEWS, viewsFor, type ViewId } from '@/lib/routes';
import { TONE_HEX, type Tone } from '@/lib/palette';
import { SeatBadge } from '@/components/panel/kit';
import { PERSONAS, useCollab, usePersona } from '@/store/collab';
import { partyOf, unreadCount, useShipment } from '@/store/shipment';
import { RAIL_COLLAPSED, RAIL_EXPANDED, useIsMobile } from './layout';

const ICON: Record<ViewId, LucideIcon> = {
  desk: LayoutPanelTop,
  work: BriefcaseBusiness,
  command: Radar,
  requests: Inbox,
  tower: Earth,
  shipments: Package,
  documents: FileCheck2,
  partners: Handshake,
  comms: MessagesSquare,
  financials: Wallet,
  integrations: Leaf,
};

type Badge = { kind: 'dot'; tone: Tone; pulse?: boolean; label: string } | { kind: 'count'; n: number; label: string };

/** Live badges, straight from the store so every dashboard agrees with the rail. */
function useBadges(onTower: boolean): Partial<Record<ViewId, Badge>> {
  const disruption = useShipment((s) => s.disruption);
  const hold = useShipment((s) => s.hold0494 === 'active');
  const docsVerified = useShipment((s) => s.docsVerified);
  const unread = useShipment((s) => unreadCount(s));
  const out: Partial<Record<ViewId, Badge>> = {};
  if (disruption) out.tower = { kind: 'dot', tone: 'crimson', pulse: true, label: 'Disruption live' };
  // On the Control Tower the command bar and the Next step card already say it.
  if (!docsVerified && !onTower) out.documents = { kind: 'dot', tone: 'crimson', pulse: true, label: '1 document mismatch' };
  if (unread) out.comms = { kind: 'count', n: unread, label: `${unread} unread` };
  if (disruption || hold) out.financials = { kind: 'dot', tone: 'amber', label: 'Demurrage accruing' };
  return out;
}

/**
 * The persistent navigation rail: 72px of icons, or 248px with grouped, counted sections.
 * The person you are acting as sits at the top; live views of ports and roads have their
 * own section. On phones the workspaces become a bottom tab bar.
 */
export function Sidebar() {
  const seatViews = viewsFor(useCollab((st) => st.persona));
  const view = useShipment((s) => s.view);
  const setView = useShipment((s) => s.setView);
  const collapsed = useShipment((s) => s.navCollapsed);
  const toggle = useShipment((s) => s.toggleNav);
  const live = useShipment((s) => s.live);
  const enterLive = useShipment((s) => s.enterLive);
  const exitLive = useShipment((s) => s.exitLive);
  const custom = useShipment((s) => s.customShipments.length);
  const mobile = useIsMobile();
  const onTower = view === 'tower';
  const badges = useBadges(onTower);
  const expanded = !collapsed;
  const width = expanded ? RAIL_EXPANDED : RAIL_COLLAPSED;
  const [liveOpen, setLiveOpen] = useState(true);
  const counts: Partial<Record<ViewId, number>> = {
    shipments: SHIPMENT_IDS.length + WATCHLIST.length + custom,
    documents: DOCUMENTS.length,
    partners: Object.keys(PARTNERS).length,
  };

  if (mobile) return <TabBar view={view} onPick={setView} badges={badges} dark={false} />;

  return (
    <motion.nav
      aria-label="Workspaces"
      className={`absolute inset-y-0 left-0 z-50 flex flex-col border-r border-[var(--color-hairline)] py-3 backdrop-blur-xl ${
        'bg-[var(--enamel-deep)] shadow-[inset_-1px_0_0_rgb(255_255_255/0.6)]'
      }`}
      initial={false}
      animate={{ width }}
      transition={{ type: 'spring', stiffness: 380, damping: 38 }}
    >
      {/* Brand. */}
      <div className="flex h-11 items-center gap-2.5 overflow-hidden px-[14px]">
        <span className="shrink-0 [&>span]:h-10 [&>span]:w-10 [&>span]:rounded-[5px]">
          <Logo />
        </span>
        <Reveal show={expanded}>
          <div className="leading-tight whitespace-nowrap">
            <div className="plate-title text-[15px] text-ink">One Shipment</div>
            <div className="text-[10.5px] text-muted">Shared export workspace</div>
          </div>
        </Reveal>
      </div>

      {/* Who you are acting as. */}
      <div className="mx-3 mt-3 rounded-[5px] px-0.5 py-0.5 shadow-[inset_0_0_0_1px_var(--hud-ring)]">
        <SeatIndicator expanded={expanded} />
      </div>

      <div className="scroll-quiet mt-2 flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-3 pb-2">
        {VIEW_GROUPS.map((g, gi) => (
          <div key={g} className="mt-2">
            {expanded ? (
              <div className="eyebrow px-2 pt-2 pb-1.5 text-[9.5px] whitespace-nowrap text-subtle">{g}</div>
            ) : (
              gi > 0 && <div className="mx-2 my-2 h-px bg-[var(--color-hairline)]" />
            )}
            <ul className="flex flex-col gap-0.5">
              {seatViews.filter((v) => v.group === g).map((v) => (
                <li key={v.id}>
                  <NavItem
                    icon={ICON[v.id]}
                    label={v.label}
                    active={view === v.id && !live}
                    expanded={expanded}
                    badge={badges[v.id]}
                    count={counts[v.id]}
                    hint={`⌥${seatViews.indexOf(v) + 1}`}
                    target={T.nav(v.id)}
                    onClick={() => {
                      if (live) exitLive();
                      setView(v.id);
                    }}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}

        {/* Live views: street-level 3D of the ports and roads the shipments pass through. */}
        <div className={seatViews.some((v) => v.id === 'tower') ? 'mt-2' : 'hidden'}>
          {expanded ? (
            <button
              onClick={() => setLiveOpen((o) => !o)}
              className="eyebrow flex w-full items-center justify-between px-2 pt-2 pb-1.5 text-[9.5px] whitespace-nowrap text-subtle hover:text-ink"
              aria-expanded={liveOpen}
            >
              <span className="flex items-center gap-1.5">
                Live views <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold" aria-hidden />
              </span>
              <span className="flex items-center gap-1">
                <span className="num normal-case">{LIVE_VIEWS.length}</span>
                <ChevronDown size={12} className={`transition-transform ${liveOpen ? '' : '-rotate-90'}`} aria-hidden />
              </span>
            </button>
          ) : (
            <div className="mx-2 my-2 h-px bg-[var(--color-hairline)]" />
          )}
          {(liveOpen || !expanded) && (
            <ul className="flex flex-col gap-0.5">
              {(expanded ? LIVE_VIEWS : LIVE_VIEWS.filter((v) => v.id === 'jnpt' || v.id === 'expressway')).map((v) => (
                <li key={v.id}>
                  <NavItem
                    icon={v.kind === 'port' ? Ship : Truck}
                    label={v.name.split('·')[0].trim()}
                    sub={v.kind === 'port' ? 'Terminal' : 'Highway'}
                    active={live === v.id}
                    expanded={expanded}
                    small
                    onClick={() => enterLive(v.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 px-3 pt-2">
        <div className="h-px bg-[var(--color-hairline)]" />
        <button
          onClick={toggle}
          className="group flex h-9 items-center gap-3 rounded-[5px] px-3 text-[12px] font-medium text-muted transition-colors hover:bg-white/60 hover:text-ink"
          aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
          aria-expanded={expanded}
          title={expanded ? 'Collapse sidebar ( [ )' : 'Expand sidebar ( [ )'}
        >
          <span className="grid w-6 shrink-0 place-items-center">{expanded ? <ChevronsLeft size={16} /> : <ChevronsRight size={16} />}</span>
          <Reveal show={expanded}>
            <span className="flex flex-1 items-center justify-between whitespace-nowrap">
              Collapse <Kbd>[</Kbd>
            </span>
          </Reveal>
        </button>
      </div>
    </motion.nav>
  );
}

/** Short names for the phone tab bar, where seven labels share 390px. */
const TAB_LABEL: Record<ViewId, string> = {
  desk: 'Panel',
  work: 'Work',
  command: 'Command',
  requests: 'Requests',
  tower: 'Globe',
  shipments: 'Shipments',
  documents: 'Docs',
  partners: 'Partners',
  comms: 'Comms',
  financials: 'Finance',
  integrations: 'Carbon',
};

/** Phones: the workspaces as a bottom tab bar, so every page keeps the full width. */
function TabBar({ view, onPick, badges, dark }: { view: ViewId; onPick: (v: ViewId) => void; badges: Partial<Record<ViewId, Badge>>; dark: boolean }) {
  const seatViews = viewsFor(useCollab((st) => st.persona));
  return (
    <nav
      aria-label="Workspaces"
      data-stage={dark ? 'dark' : undefined}
      className={`absolute inset-x-0 bottom-0 z-50 flex h-[var(--navb)] items-stretch border-t border-[var(--color-hairline)] px-0.5 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl transition-[background-color,border-color] duration-300 ${
        dark ? 'bg-[var(--hud-glass-strong)]' : 'bg-[var(--enamel-deep)]'
      }`}
    >
      {seatViews.map((v) => (
        <TabItem key={v.id} v={v} active={view === v.id} badge={badges[v.id]} onPick={onPick} />
      ))}
    </nav>
  );
}

/** Content that only exists while the rail is wide: fades in after the rail opens. */
function TabItem({ v, active, badge, onPick }: { v: (typeof VIEWS)[number]; active: boolean; badge?: Badge; onPick: (v: ViewId) => void }) {
  const Icon = ICON[v.id];
  const ref = useAutopilotTarget<HTMLButtonElement>(T.nav(v.id), { click: () => onPick(v.id) });
  return (
    <button
      ref={ref}
      onClick={() => onPick(v.id)}
      aria-current={active ? 'page' : undefined}
      aria-label={badge ? `${v.label} · ${badge.label}` : v.label}
      className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors"
      style={{ color: active ? 'var(--color-ink)' : 'var(--color-muted)' }}
    >
      {active && (
        <motion.span
          layoutId="tab-pill"
          className="absolute inset-x-1 top-1.5 h-[30px] rounded-[5px] bg-[var(--plate-hi)] shadow-[0_1px_2px_rgb(28_35_33/0.16)]"
          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
        />
      )}
      <span className="relative mt-0.5 grid place-items-center" style={{ color: active ? 'var(--color-gold)' : undefined }}>
        <Icon size={18} strokeWidth={active ? 2.2 : 1.9} />
        {badge && <IconBadge badge={badge} />}
      </span>
      <span className="relative max-w-full truncate px-px tracking-[-0.01em]">{TAB_LABEL[v.id]}</span>
    </button>
  );
}

function Reveal({ show, children, className = 'min-w-0 flex-1' }: { show: boolean; children: ReactNode; className?: string }) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          className={`overflow-hidden ${className}`}
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0, transition: { delay: 0.08, duration: 0.22 } }}
          exit={{ opacity: 0, x: -6, transition: { duration: 0.1 } }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function NavItem({
  icon: Icon,
  label,
  sub,
  active,
  expanded,
  badge,
  count,
  hint,
  small,
  target,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  sub?: string;
  active: boolean;
  expanded: boolean;
  badge?: Badge;
  count?: number;
  hint?: string;
  small?: boolean;
  /** Registers the item as an autopilot target. */
  target?: string;
  onClick: () => void;
}) {
  const ref = useAutopilotTarget<HTMLButtonElement>(target ?? null, { click: onClick });
  return (
    <button
      ref={ref}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      aria-label={badge ? `${label} · ${badge.label}` : label}
      className={`group relative flex w-full items-center gap-3 rounded-[5px] px-3 text-left font-medium transition-colors ${small ? 'h-8 text-[12px]' : 'h-9 text-[12.5px]'}`}
      style={{ color: active ? 'var(--color-ink)' : 'var(--color-muted)' }}
    >
      {active && (
        <motion.span
          layoutId="nav-pill"
          className="absolute inset-0 rounded-[5px] bg-[var(--plate-hi)] shadow-[0_1px_2px_rgb(28_35_33/0.16),inset_0_1px_0_#fff]"
          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
        >
        </motion.span>
      )}
      {!active && <span className="absolute inset-0 rounded-[5px] transition-colors group-hover:bg-white/50" />}

      <span className="relative grid w-6 shrink-0 place-items-center" style={{ color: active ? 'var(--color-gold)' : undefined }}>
        <Icon size={small ? 15 : 17} strokeWidth={active ? 2.2 : 1.9} />
        {badge && !expanded && <IconBadge badge={badge} />}
      </span>

      <Reveal show={expanded}>
        <span className="relative flex items-center justify-between gap-2 whitespace-nowrap">
          <span className="truncate">
            {label}
            {sub && <span className="ml-1.5 text-[10.5px] text-subtle">{sub}</span>}
          </span>
          {badge ? (
            <RowBadge badge={badge} />
          ) : count !== undefined ? (
            <span className="num rounded-md px-1.5 text-[10.5px] text-subtle shadow-[inset_0_0_0_1px_var(--hud-ring)]">{count}</span>
          ) : hint ? (
            <span className="num text-[10px] text-subtle opacity-0 transition-opacity group-hover:opacity-100">{hint}</span>
          ) : (
            <ChevronRight size={13} className="text-subtle opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
          )}
        </span>
      </Reveal>

      {/* Tooltip for the icon rail. */}
      {!expanded && (
        <span className="glass-strong pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-y-1/2 translate-x-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold whitespace-nowrap text-ink opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 max-md:hidden">
          {label}
          {sub && <span className="ml-1.5 font-medium text-muted">· {sub}</span>}
          {badge && <span className="ml-1.5 font-medium text-muted">· {badge.label}</span>}
        </span>
      )}
    </button>
  );
}

function IconBadge({ badge }: { badge: Badge }) {
  if (badge.kind === 'count')
    return (
      <span className="absolute -top-2 -right-2.5 grid">
        <span className="absolute inset-0 animate-ping rounded-full bg-crimson opacity-40" />
        <span className="num relative grid h-[16px] min-w-[16px] place-items-center rounded-full bg-crimson px-1 text-[9.5px] font-bold text-white shadow-[0_0_0_2px_var(--badge-ring)]">
          {badge.n > 9 ? '9+' : badge.n}
        </span>
      </span>
    );
  return (
    <span className="absolute -top-1 -right-1 rounded-full shadow-[0_0_0_2px_var(--badge-ring)]">
      <Dot tone={badge.tone} pulse={badge.pulse} size={7} />
    </span>
  );
}

function RowBadge({ badge }: { badge: Badge }) {
  if (badge.kind === 'count')
    return (
      <span className="relative grid">
        <span className="absolute inset-0 animate-ping rounded-full bg-crimson opacity-30" />
        <span className="num relative grid h-[18px] min-w-[18px] place-items-center rounded-full bg-crimson px-1.5 text-[10px] font-bold text-white">
          {badge.n}
        </span>
      </span>
    );
  return (
    <span className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: TONE_HEX[badge.tone] }}>
      <Dot tone={badge.tone} pulse={badge.pulse} size={6} />
    </span>
  );
}

/** Who the user is acting as. Clicking opens a role menu; 1–4 also switch. */
function RoleIndicator({ expanded }: { expanded: boolean }) {
  const role = useShipment((s) => s.role);
  const setRole = useShipment((s) => s.setRole);
  // Select a primitive: partyOf builds a new object for reassigned forwarders.
  const person = useShipment((s) => partyOf(s.assignments, s.selected, s.role).person);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2.5 rounded-[5px] px-[7px] py-1.5 text-left transition-colors hover:bg-white/60"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Acting as ${ROLES[role].label}. Switch role`}
        title={`Acting as ${ROLES[role].label}`}
      >
        <RoleAvatar role={role} size={32} ring />
        <Reveal show={expanded}>
          <span className="block leading-tight whitespace-nowrap">
            <span className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
              {ROLES[role].label}
              <span
                className="rounded px-1 text-[9px] font-bold"
                style={{ color: TONE_HEX[ROLES[role].tone], background: `color-mix(in oklab, ${TONE_HEX[ROLES[role].tone]} 10%, transparent)` }}
              >
                {ROLES[role].short}
              </span>
            </span>
            <span className="block truncate text-[10.5px] text-muted">{person}</span>
          </span>
        </Reveal>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, x: -6, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -6, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="glass-strong absolute top-0 left-full z-50 ml-3 w-[250px] origin-top-left rounded-[8px] p-1.5"
          >
            <div className="eyebrow px-2.5 pt-1.5 pb-1">Act as</div>
            {ROLE_ORDER.map((r, i) => (
              <button
                key={r}
                role="menuitemradio"
                aria-checked={r === role}
                onClick={() => {
                  setRole(r);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-left transition-colors hover:bg-white/60"
              >
                <RoleAvatar role={r} size={26} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block text-[12px] font-semibold text-ink">{ROLES[r].label}</span>
                  <span className="block truncate text-[10.5px] text-muted">{ROLES[r].short} · role lens</span>
                </span>
                {r === role ? <Dot tone={ROLES[r].tone} size={7} /> : <Kbd>{i + 1}</Kbd>}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The signed-in seat. Clicking lists the other seats on the same shipment. */
function SeatIndicator({ expanded }: { expanded: boolean }) {
  const persona = usePersona();
  const signIn = useCollab((s) => s.signIn);
  const signOut = useCollab((s) => s.signOut);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);
  if (!persona) return <RoleIndicator expanded={expanded} />;
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2.5 rounded-[5px] px-[5px] py-1.5 text-left transition-colors hover:bg-white/60"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Signed in as ${persona.person}, ${ROLES[persona.role].label}. Switch seat`}
        title={`${persona.person} · ${persona.org}`}
      >
        <SeatBadge id={persona.id} size={34} />
        <Reveal show={expanded}>
          <span className="block leading-tight whitespace-nowrap">
            <span className="block text-[12.5px] font-semibold text-ink">{persona.person}</span>
            <span className="block truncate text-[10.5px] text-muted">{persona.id === 'driver' ? 'Driver' : ROLES[persona.role].label}</span>
          </span>
        </Reveal>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: 0.16 }}
            className="glass-strong absolute top-0 left-full z-50 ml-3 w-[270px] rounded-[8px] p-1.5"
          >
            <div className="engraved px-2.5 pt-1.5 pb-1.5 !text-[10px]">Switch seat</div>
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
              </button>
            ))}
            <div className="my-1 h-px bg-[var(--color-hairline)]" />
            <button onClick={() => signOut()} className="w-full rounded-[5px] px-2.5 py-2 text-left text-[12.5px] font-semibold text-ink hover:bg-white/70">
              Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
