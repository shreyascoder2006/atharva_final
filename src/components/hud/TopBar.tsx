import { motion } from 'motion/react';

import { FLEET } from '@/data/fleet';
import { ROLE_ORDER, ROLES } from '@/data/shipment';
import { batonAt } from '@/lib/schedule';
import { useSelectedSchedule, useShipment } from '@/store/shipment';
import { Dot, RoleAvatar } from './ui';

/**
 * Shared header parts: the brand mark (the rail) and the role switcher the dashboards
 * show in their headers. The Control Tower has its own command bar (CommandBar.tsx).
 */
export function Logo() {
  // One track, two stations, one lit lamp: the shipment as a set route.
  return (
    <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-[6px] bg-[#1c2321] shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_2px_0_rgb(0_0_0/0.25)]">
      <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden>
        <path d="M5 21 H13 L19 11 H27" stroke="#eff0ea" strokeWidth="2.4" fill="none" strokeLinejoin="round" />
        <rect x="3" y="18.5" width="5" height="5" rx="1" fill="#eff0ea" />
        <rect x="24" y="8.5" width="5" height="5" rx="1" fill="#eff0ea" />
        <circle cx="16" cy="16" r="3.2" fill="#4f6fe8" />
        <circle cx="15.1" cy="15.1" r="1" fill="#fff" opacity=".85" />
      </svg>
    </span>
  );
}

/* --- Role switcher (top-centre) --------------------------------------------------- */

/** `compact` shows the label for the active role only, for dashboard headers. */
export function RoleSwitcher({ compact = false }: { compact?: boolean }) {
  const role = useShipment((s) => s.role);
  const setRole = useShipment((s) => s.setRole);
  const selected = useShipment((s) => s.selected);
  const schedule = useSelectedSchedule();
  const nowH = useShipment((s) => s.nowH);
  const baton = batonAt(schedule, nowH, nowH);

  return (
    <div className="glass pointer-events-auto flex items-center gap-0.5 rounded-full p-1" role="tablist" aria-label="Stakeholder lens">
      {ROLE_ORDER.map((r, i) => {
        const active = r === role;
        const meta = ROLES[r];
        return (
          <button
            key={r}
            role="tab"
            aria-selected={active}
            onClick={() => setRole(r)}
            className="relative flex h-9 items-center gap-2 rounded-full px-3 text-[12px] font-semibold transition-colors"
            style={{ color: active ? 'var(--color-ink)' : 'var(--color-muted)' }}
            title={`${meta.label} · ${FLEET[selected].zones[r].label} (${i + 1})`}
          >
            {active && (
              <motion.span
                layoutId="role-pill"
                className="absolute inset-0 rounded-full bg-[var(--hud-raised-hover)] shadow-[0_1px_2px_rgb(15_23_42/0.08),0_6px_16px_-6px_rgb(15_23_42/0.18),inset_0_0_0_1px_var(--hud-ring)]"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative flex items-center gap-2">
              <RoleAvatar role={r} size={20} />
              <span className={compact ? (active ? 'whitespace-nowrap max-sm:hidden' : 'hidden') : 'hidden whitespace-nowrap min-[1360px]:inline'}>{meta.label}</span>
              {baton.role === r && (
                <span className="flex items-center" title="Currently holds the shipment baton">
                  <Dot tone={meta.tone} pulse size={6} />
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
