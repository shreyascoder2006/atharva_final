/**
 * The seven workspaces and their URLs.
 *
 * Routing is a store field kept in step with the address bar by useRouteSync, so a
 * dashboard can be linked to or reloaded directly, and back/forward work. No router
 * library: there are no nested routes or params to justify one.
 */
export type ViewId = 'desk' | 'work' | 'command' | 'tower' | 'shipments' | 'requests' | 'documents' | 'partners' | 'comms' | 'financials' | 'integrations';

export type ViewGroup = 'Operations' | 'Trade & partners' | 'Money & impact';

export interface ViewMeta {
  id: ViewId;
  slug: string;
  label: string;
  title: string;
  /** Sidebar section and breadcrumb root. */
  group: ViewGroup;
  /** Who reaches for this workspace, and for what (the page's USE line). */
  use: string;
  /** The problem it takes away (the page's SOLVES line). */
  solves: string;
}

export const VIEWS: ViewMeta[] = [
  {
    id: 'desk',
    slug: '',
    label: 'Route panel',
    title: 'Route panel',
    group: 'Operations',
    use: 'Your seat on the shipment: the route lit to this hour, the one lever that is yours, your tasks and requests',
    solves: 'Every party keeping its own copy of the truth',
  },
  {
    id: 'work',
    slug: 'work',
    label: 'My work',
    title: 'My work',
    group: 'Operations',
    use: "Your own book of business: the forwarder's bookings, the broker's filings, the transporter's fleet and trips, the exporter's LCs",
    solves: 'Running every client and every truck from a spreadsheet beside the shipment',
  },
  {
    id: 'command',
    slug: 'command',
    label: 'Command center',
    title: 'Command center',
    group: 'Operations',
    use: 'Every shipment on one board: 3D risk terrain, six-dimension comparison, money flow',
    solves: 'Not seeing which shipment needs you first, or why',
  },
  {
    id: 'tower',
    slug: 'tower',
    label: 'Outside view',
    title: 'Outside view',
    group: 'Operations',
    use: 'Every live corridor on the globe; drop into a port or a road',
    solves: 'Nobody knowing where the box is, or who holds it',
  },
  {
    id: 'shipments',
    slug: 'shipments',
    label: 'Shipments',
    title: 'Shipments',
    group: 'Operations',
    use: 'Book, price and track every shipment; open any one on the globe',
    solves: 'Status chased over phone calls and spreadsheets',
  },
  {
    id: 'requests',
    slug: 'requests',
    label: 'Requests & tasks',
    title: 'Requests & tasks',
    group: 'Trade & partners',
    use: 'Ask providers for quotes, award the work, assign tasks and see who acknowledged',
    solves: 'Quotes and instructions lost in email and WhatsApp',
  },
  {
    id: 'documents',
    slug: 'documents',
    label: 'Documents',
    title: 'Documents',
    group: 'Trade & partners',
    use: 'Share documents with named parties and check them against each other before customs does',
    solves: 'Mismatches found at the port, after the cutoff',
  },
  {
    id: 'partners',
    slug: 'partners',
    label: 'Partner directory',
    title: 'Partner directory',
    group: 'Trade & partners',
    use: 'Find verified forwarders, brokers, transporters, lines and warehouses; compare bids',
    solves: 'Finding partners by word of mouth',
  },
  {
    id: 'comms',
    slug: 'comms',
    label: 'Messages',
    title: 'Messages',
    group: 'Trade & partners',
    use: 'One thread per shipment for exporter, forwarder, CHA and driver',
    solves: 'Decisions lost across WhatsApp groups and inboxes',
  },
  {
    id: 'financials',
    slug: 'financials',
    label: 'Money',
    title: 'Money: escrow and demurrage',
    group: 'Money & impact',
    use: 'Landed cost, demurrage clocks and escrow release per shipment',
    solves: 'Detention and demurrage discovered on the invoice',
  },
  {
    id: 'integrations',
    slug: 'integrations',
    label: 'Connections',
    title: 'Connections, ULIP and carbon',
    group: 'Money & impact',
    use: 'ERP and spreadsheet imports, ULIP feeds, and Scope 3 emissions per leg',
    solves: 'Re-keying orders and assembling carbon reports by hand',
  },
];

export const VIEW_GROUPS: ViewGroup[] = ['Operations', 'Trade & partners', 'Money & impact'];

export const VIEW_BY_ID = Object.fromEntries(VIEWS.map((v) => [v.id, v])) as Record<ViewId, ViewMeta>;

/* --- Seats --------------------------------------------------------------------------- */

export type SeatId = 'exporter' | 'forwarder' | 'broker' | 'transporter' | 'driver';

/**
 * What each seat can open. The exporter owns the shipment and sees everything; each
 * partner sees its own work, the shared shipment, and the services it sells.
 */
export const SEAT_VIEWS: Record<SeatId, ViewId[]> = {
  exporter: ['desk', 'work', 'command', 'tower', 'shipments', 'requests', 'documents', 'partners', 'comms', 'financials', 'integrations'],
  forwarder: ['desk', 'work', 'command', 'tower', 'requests', 'documents', 'comms', 'financials'],
  broker: ['desk', 'work', 'tower', 'requests', 'documents', 'comms', 'financials'],
  transporter: ['desk', 'work', 'tower', 'requests', 'documents', 'comms', 'financials'],
  driver: ['desk', 'comms'],
};

/** The workbench is named for the work it holds. */
export const WORK_LABEL: Record<SeatId, string> = { exporter: 'Orders & LCs', forwarder: 'Bookings', broker: 'Filings', transporter: 'Fleet & trips', driver: 'My trip' };

export function canSee(seat: SeatId | null | undefined, view: ViewId): boolean {
  return !seat || SEAT_VIEWS[seat].includes(view);
}

export function viewsFor(seat: SeatId | null | undefined): ViewMeta[] {
  return VIEWS.filter((v) => canSee(seat, v.id)).map((v) => (v.id === 'work' && seat ? { ...v, label: WORK_LABEL[seat], title: WORK_LABEL[seat] } : v));
}

const base = () => (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');

export function pathForView(view: ViewId): string {
  return base() + VIEW_BY_ID[view].slug;
}

export function viewFromPath(pathname: string): ViewId {
  const b = base();
  const rest = (pathname.startsWith(b) ? pathname.slice(b.length) : pathname.replace(/^\//, '')).replace(/\/+$/, '');
  return VIEWS.find((v) => v.slug === rest)?.id ?? 'desk';
}
