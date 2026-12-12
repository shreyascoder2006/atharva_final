import { viewFromPath, type SeatId } from '@/lib/routes';

/**
 * Who is signed in, for this tab only.
 *
 * Opening the site always starts on the landing page, however often the browser has been
 * here before. Refreshing an inner page keeps the seat, so a reload does not interrupt work.
 * Links that start something (`?autopilot=demo`, `?live=<id>`) go straight to it.
 */
const KEY = 'one-shipment.seat';
const SEATS: SeatId[] = ['exporter', 'forwarder', 'broker', 'transporter', 'driver'];

/** The seat to start with, or null for the landing page. Pure, so the rule can be tested. */
export function seatOnOpen(pathname: string, search: string, saved: string | null): SeatId | null {
  const seat = SEATS.find((s) => s === saved) ?? null;
  const q = new URLSearchParams(search);
  if (q.has('autopilot') || q.has('live')) return seat ?? 'exporter';
  return viewFromPath(pathname) === 'desk' ? null : seat;
}

export function initialSeat(): SeatId | null {
  if (typeof window === 'undefined') return null;
  let saved: string | null = null;
  try {
    saved = window.sessionStorage.getItem(KEY);
  } catch {
    // Storage can be blocked; the landing page is the right start then too.
  }
  return seatOnOpen(window.location.pathname, window.location.search, saved);
}

export function rememberSeat(seat: SeatId | null) {
  if (typeof window === 'undefined') return;
  try {
    if (seat) window.sessionStorage.setItem(KEY, seat);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Not remembered: a refresh goes back to the landing page.
  }
}
