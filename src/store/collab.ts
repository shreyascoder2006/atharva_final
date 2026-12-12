/**
 * The collaboration layer: who is signed in, what they asked each other for, what they
 * were assigned, what they shared, and what they have not read yet.
 *
 * This is the part of PS1 the shipment engine does not cover: service requests and
 * quotes between an exporter and providers, tasks a party acknowledges and closes,
 * documents shared with named parties and an access log, reminders and exception
 * notifications, and orders imported from an ERP or a spreadsheet.
 *
 * It persists to localStorage, so a reload (or a second tab signed in as another seat)
 * keeps the same record. `CollabTransport` below is the seam for a real API.
 */
import { initialSeat, rememberSeat } from '@/lib/session';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { PROVIDERS, providerCurrency } from '@/data/providers';
import { ROLES, type Role } from '@/data/shipment';
import { usdIn, type Currency } from '@/lib/money';

/* --- Personas ------------------------------------------------------------------------ */

export type PersonaId = Role | 'driver';

export interface Persona {
  id: PersonaId;
  /** The shipment role this seat acts as. */
  role: Role;
  person: string;
  org: string;
  title: string;
  initials: string;
  /** One line: what this seat is for. */
  seat: string;
  /** What only this seat can do. */
  levers: string[];
}

export const PERSONAS: Persona[] = [
  {
    id: 'exporter',
    role: 'exporter',
    person: ROLES.exporter.person,
    org: ROLES.exporter.org,
    title: ROLES.exporter.title,
    initials: ROLES.exporter.initials,
    seat: 'Owns the shipment record. Requests services, awards partners, approves documents.',
    levers: ['Request quotes', 'Award partners', 'Fix documents', 'Present the LC'],
  },
  {
    id: 'forwarder',
    role: 'forwarder',
    person: ROLES.forwarder.person,
    org: ROLES.forwarder.org,
    title: ROLES.forwarder.title,
    initials: ROLES.forwarder.initials,
    seat: 'Books the ocean leg. Quotes freight, files VGM, issues the e-BL.',
    levers: ['Quote freight', 'Submit VGM', 'Issue e-BL'],
  },
  {
    id: 'broker',
    role: 'broker',
    person: ROLES.broker.person,
    org: ROLES.broker.org,
    title: ROLES.broker.title,
    initials: ROLES.broker.initials,
    seat: 'Clears export customs at JNPT. Files the shipping bill and secures LEO.',
    levers: ['Quote clearance', 'File shipping bill', 'Secure LEO'],
  },
  {
    id: 'transporter',
    role: 'transporter',
    person: 'Sunil Jadhav',
    org: ROLES.transporter.org,
    title: 'Fleet Dispatcher · Chakan',
    initials: 'SJ',
    seat: 'Runs the first mile. Quotes trucks, dispatches, proves gate-in.',
    levers: ['Quote trucks', 'Dispatch', 'Prove gate-in'],
  },
  {
    id: 'driver',
    role: 'transporter',
    person: ROLES.transporter.person,
    org: ROLES.transporter.org,
    title: ROLES.transporter.title,
    initials: ROLES.transporter.initials,
    seat: 'On the road with the box. No app to install: one magic link.',
    levers: ['Confirm pickup', 'Report a hazard', 'Confirm gate-in'],
  },
];

export const PERSONA_BY_ID = Object.fromEntries(PERSONAS.map((p) => [p.id, p])) as Record<PersonaId, Persona>;

/* --- Service requests ---------------------------------------------------------------- */

export type ServiceKind = 'ocean_freight' | 'air_freight' | 'customs_clearance' | 'transport' | 'warehousing';

export const SERVICE_META: Record<ServiceKind, { label: string; role: Role | null; provider: string[]; unit: string }> = {
  ocean_freight: { label: 'Ocean freight', role: 'forwarder', provider: ['forwarder', 'shipping_line'], unit: 'per container' },
  air_freight: { label: 'Air freight', role: 'forwarder', provider: ['forwarder'], unit: 'per shipment' },
  customs_clearance: { label: 'Export customs clearance', role: 'broker', provider: ['customs_broker'], unit: 'per shipment' },
  transport: { label: 'Road transport', role: 'transporter', provider: ['transporter'], unit: 'per truck' },
  warehousing: { label: 'Warehousing', role: null, provider: ['warehouse'], unit: 'per tonne-month' },
};

/** The currency a service is bought in on this desk. */
export const SERVICE_CURRENCY: Record<ServiceKind, Currency> = { ocean_freight: 'USD', air_freight: 'USD', customs_clearance: 'INR', transport: 'INR', warehousing: 'EUR' };

export type ResponseKind = 'quote' | 'decline' | 'query';

export interface RequestResponse {
  id: string;
  /** A provider id from data/providers, or the org of a signed-in seat. */
  from: string;
  fromName: string;
  /** Set when a signed-in seat answered (not the simulated network). */
  seat?: PersonaId;
  kind: ResponseKind;
  amount?: number;
  currency?: Currency;
  transitDays?: number;
  note: string;
  at: number;
  simulated: boolean;
}

export interface ServiceRequest {
  id: string;
  ref: string;
  shipmentRef: string;
  service: ServiceKind;
  from: string;
  to: string;
  cargo: string;
  weightT: number;
  readyDate: string;
  notes: string;
  createdAt: number;
  /** Providers invited from the directory. */
  invited: string[];
  /** Which signed-in seats can answer it. */
  seats: PersonaId[];
  status: 'open' | 'awarded' | 'cancelled';
  awardedTo?: string;
  responses: RequestResponse[];
}

/* --- Tasks --------------------------------------------------------------------------- */

export type TaskStatus = 'assigned' | 'acknowledged' | 'in_progress' | 'done' | 'query';

export interface TaskNote {
  by: PersonaId;
  text: string;
  at: number;
}

export interface Task {
  id: string;
  shipmentRef: string;
  title: string;
  detail: string;
  assignee: Role;
  createdBy: PersonaId;
  createdAt: number;
  dueAt: number;
  status: TaskStatus;
  notes: TaskNote[];
}

/* --- Shared documents ---------------------------------------------------------------- */

export type DocKind = 'Commercial invoice' | 'Packing list' | 'Shipping instructions' | 'Shipping bill' | 'Transport document' | 'Certificate of origin' | 'Other';
export const DOC_KINDS: DocKind[] = ['Commercial invoice', 'Packing list', 'Shipping instructions', 'Shipping bill', 'Transport document', 'Certificate of origin', 'Other'];

export interface AccessEntry {
  by: PersonaId;
  action: 'uploaded' | 'viewed' | 'downloaded' | 'shared' | 'revoked';
  at: number;
  detail?: string;
}

export interface SharedDoc {
  id: string;
  name: string;
  kind: DocKind;
  sizeBytes: number;
  mime: string;
  shipmentRef: string;
  uploadedBy: PersonaId;
  sharedWith: Role[];
  at: number;
  sha256: string;
  /** Kept only for small files, so localStorage does not overflow. */
  dataUrl?: string;
  log: AccessEntry[];
}

/* --- Notifications ------------------------------------------------------------------- */

export type NoteKind = 'exception' | 'reminder' | 'request' | 'update';

export interface Notice {
  id: string;
  at: number;
  kind: NoteKind;
  title: string;
  body: string;
  /** Seats that should see it; empty means everyone. */
  to: Role[];
  link?: string;
  readBy: PersonaId[];
}

/* --- ERP and spreadsheet imports ----------------------------------------------------- */

export interface ImportedOrder {
  id: string;
  po: string;
  buyer: string;
  product: string;
  hs: string;
  qty: number;
  weightKg: number;
  value: number;
  currency: string;
  destination: string;
  readyDate: string;
  source: string;
  at: number;
  requested?: boolean;
}

export interface Connector {
  id: string;
  name: string;
  kind: 'ERP' | 'Accounting' | 'TMS' | 'Carrier' | 'Spreadsheet';
  method: string;
  /** `proposed`: designed but not built; shown with a link to its design, never "connected". */
  status: 'connected' | 'available' | 'syncing' | 'proposed';
  doc?: string;
  lastSync?: number;
  records?: number;
}

const CONNECTORS: Connector[] = [
  { id: 'tally', name: 'Tally Prime', kind: 'Accounting', method: 'XML over ODBC bridge', status: 'connected', lastSync: Date.now() - 42 * 60_000, records: 128 },
  { id: 'sapb1', name: 'SAP Business One', kind: 'ERP', method: 'Service Layer REST', status: 'available' },
  { id: 'zoho', name: 'Zoho Books', kind: 'Accounting', method: 'OAuth 2.0 REST', status: 'available' },
  { id: 'odoo', name: 'Odoo', kind: 'ERP', method: 'JSON-RPC', status: 'available' },
  { id: 'dcsa', name: 'Carrier track & trace', kind: 'Carrier', method: 'DCSA T&T 2.2 webhooks', status: 'connected', lastSync: Date.now() - 6 * 60_000, records: 31 },
  { id: 'csv', name: 'Excel / CSV upload', kind: 'Spreadsheet', method: 'Assisted import with column mapping', status: 'available' },
  // Proposed, not built: see docs/strategy/INTEGRATION-BLUEPRINT.md. API scope is to be confirmed with Softlink.
  { id: 'logisys', name: 'Logi-Sys (Softlink Global)', kind: 'TMS', method: 'Shared jobs by file exchange, then API', status: 'proposed', doc: 'https://github.com/vizsh/OneShipment/blob/main/docs/strategy/SOFTLINK-GLOBAL.md' },
];

/* --- Store --------------------------------------------------------------------------- */

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
const H = 3_600_000;

function seedRequests(now: number): ServiceRequest[] {
  return [
    {
      id: 'req_seed_ocean',
      ref: 'RFQ-0482-OF',
      shipmentRef: 'SHP-2611-0482',
      service: 'ocean_freight',
      from: 'Nhava Sheva (INNSA)',
      to: 'Rotterdam (NLRTM)',
      cargo: 'Transmission shafts, 36 pallets, 1 × 40′ HC',
      weightT: 12.85,
      readyDate: '2026-12-14',
      notes: 'Cutoff for MV Konkan Meridian 047W. CIF Rotterdam.',
      createdAt: now - 30 * H,
      invited: ['fw-arabian', 'fw-coastline', 'fw-meridian'],
      seats: ['forwarder'],
      status: 'awarded',
      awardedTo: 'Arabian Gateway Logistics',
      responses: [
        { id: 'rs1', from: 'Arabian Gateway Logistics', fromName: 'Arabian Gateway Logistics', seat: 'forwarder', kind: 'quote', amount: 2140, currency: 'USD', transitDays: 24, note: 'Space confirmed on 047W, free time 7 days at POD.', at: now - 27 * H, simulated: false },
        { id: 'rs2', from: 'fw-coastline', fromName: 'Coastline Cargo Movers', kind: 'quote', amount: 2390, currency: 'USD', transitDays: 26, note: 'Simulated partner response · via Colombo transhipment.', at: now - 26 * H, simulated: true },
      ],
    },
    {
      id: 'req_seed_wh',
      ref: 'RFQ-0482-WH',
      shipmentRef: 'SHP-2611-0482',
      service: 'warehousing',
      from: 'Duisburg (DEDUI)',
      to: 'Duisburg (DEDUI)',
      cargo: '36 pallets, racked, 30 days',
      weightT: 12.85,
      readyDate: '2027-01-02',
      notes: 'Bonded not required. Cross-dock to consignee DC.',
      createdAt: now - 4 * H,
      invited: [],
      seats: [],
      status: 'open',
      responses: [],
    },
  ];
}

function seedTasks(now: number): Task[] {
  return [
    { id: 'tsk_vgm', shipmentRef: 'SHP-2611-0482', title: 'Submit VGM before the vessel cutoff', detail: 'Weighbridge WB-03 read 12,846 kg. Method 1 certificate attached to the e-BL draft.', assignee: 'forwarder', createdBy: 'exporter', createdAt: now - 20 * H, dueAt: now + 30 * H, status: 'acknowledged', notes: [{ by: 'forwarder', text: 'Acknowledged. Will file once the box gates in.', at: now - 19 * H }] },
    { id: 'tsk_sb', shipmentRef: 'SHP-2611-0482', title: 'File the shipping bill on ICEGATE', detail: 'Use the reconciled invoice (12,850 kg). HS 8708.40, CIF Rotterdam.', assignee: 'broker', createdBy: 'exporter', createdAt: now - 18 * H, dueAt: now + 6 * H, status: 'assigned', notes: [] },
    { id: 'tsk_eway', shipmentRef: 'SHP-2611-0482', title: 'Generate the e-Way bill for MH12 TX 4471', detail: 'Invoice value above ₹50,000. Part B with the vehicle number.', assignee: 'transporter', createdBy: 'exporter', createdAt: now - 26 * H, dueAt: now - 22 * H, status: 'done', notes: [{ by: 'transporter', text: 'EWB generated, valid 3 days.', at: now - 23 * H }] },
    { id: 'tsk_coo', shipmentRef: 'SHP-2611-0482', title: 'Upload the certificate of origin', detail: 'Non-preferential, from the export promotion council.', assignee: 'exporter', createdBy: 'broker', createdAt: now - 8 * H, dueAt: now + 18 * H, status: 'assigned', notes: [] },
  ];
}

function seedNotices(now: number): Notice[] {
  return [
    { id: 'n1', at: now - 2 * H, kind: 'exception', title: 'Gross weight mismatch on SHP-2611-0482', body: 'Invoice 12,400 kg against packing list 12,850 kg. Customs filing is blocked until it is reconciled.', to: ['exporter', 'broker'], link: '/documents', readBy: [] },
    { id: 'n2', at: now - 1 * H, kind: 'reminder', title: 'Shipping bill due in 6 hours', body: 'Nhava Sheva Clearing House has not acknowledged the filing task yet.', to: ['broker', 'exporter'], link: '/requests', readBy: [] },
    { id: 'n3', at: now - 3.5 * H, kind: 'request', title: 'New request: warehousing at Duisburg', body: 'Deccan Precision is asking for 30 days of racked space for 36 pallets.', to: ['exporter'], link: '/requests', readBy: [] },
    { id: 'n4', at: now - 5 * H, kind: 'update', title: 'Truck departed Chakan', body: 'MH12 TX 4471 left the factory at 06:10 IST. FASTag read at Talegaon toll.', to: [], link: '/', readBy: [] },
  ];
}

export interface CollabState {
  persona: PersonaId | null;
  tourStep: number | null;
  requests: ServiceRequest[];
  tasks: Task[];
  docs: SharedDoc[];
  notices: Notice[];
  orders: ImportedOrder[];
  connectors: Connector[];

  signIn: (p: PersonaId) => void;
  signOut: () => void;
  setTour: (step: number | null) => void;

  createRequest: (r: Omit<ServiceRequest, 'id' | 'ref' | 'createdAt' | 'status' | 'responses'>) => string;
  respond: (requestId: string, r: Omit<RequestResponse, 'id' | 'at'>) => void;
  award: (requestId: string, from: string) => void;
  cancelRequest: (requestId: string) => void;

  createTask: (t: Omit<Task, 'id' | 'createdAt' | 'status' | 'notes'>) => void;
  setTaskStatus: (id: string, status: TaskStatus, note?: string) => void;
  noteTask: (id: string, text: string) => void;

  addDoc: (d: Omit<SharedDoc, 'id' | 'at' | 'log'>) => void;
  shareDoc: (id: string, roles: Role[]) => void;
  logAccess: (id: string, action: AccessEntry['action']) => void;
  removeDoc: (id: string) => void;

  notify: (n: Omit<Notice, 'id' | 'at' | 'readBy'>) => void;
  markRead: (ids?: string[]) => void;

  importOrders: (rows: Omit<ImportedOrder, 'id' | 'at'>[]) => number;
  markOrderRequested: (id: string) => void;
  setConnector: (id: string, patch: Partial<Connector>) => void;
  resetCollab: () => void;
}

function fresh() {
  const now = Date.now();
  return {
    requests: seedRequests(now),
    tasks: seedTasks(now),
    docs: [] as SharedDoc[],
    notices: seedNotices(now),
    orders: [] as ImportedOrder[],
    connectors: CONNECTORS,
  };
}

/** Pick a plausible simulated quote from a provider's own (demo) price band. */
function simulatedQuote(providerId: string, service: ServiceKind): RequestResponse | null {
  const p = PROVIDERS.find((x) => x.id === providerId);
  if (!p) return null;
  const roll = (p.id.charCodeAt(p.id.length - 1) % 7) / 7;
  const declined = roll > 0.82;
  return {
    id: uid('rs'),
    from: p.id,
    fromName: p.name,
    kind: declined ? 'decline' : 'quote',
    amount: declined ? undefined : Math.round(usdIn(p.price.low + (p.price.high - p.price.low) * roll, providerCurrency(p))),
    currency: providerCurrency(p),
    transitDays: declined ? undefined : p.transitDays,
    note: declined ? 'Simulated partner response · no capacity for this date.' : `Simulated partner response · ${SERVICE_META[service].unit}, indicative.`,
    at: Date.now(),
    simulated: true,
  };
}

export const useCollab = create<CollabState>()(
  persist(
    (set, get) => ({
      persona: initialSeat(),
      tourStep: null,
      ...fresh(),

      signIn: (p) => set({ persona: p }),
      signOut: () => set({ persona: null, tourStep: null }),
      setTour: (step) => set({ tourStep: step }),

      createRequest: (r) => {
        const id = uid('req');
        const n = get().requests.length + 1;
        const ref = `RFQ-${String(1000 + n).slice(-4)}-${r.service === 'customs_clearance' ? 'CH' : r.service === 'transport' ? 'TR' : r.service === 'warehousing' ? 'WH' : r.service === 'air_freight' ? 'AF' : 'OF'}`;
        set((s) => ({
          requests: [{ ...r, id, ref, createdAt: Date.now(), status: 'open', responses: [] }, ...s.requests],
        }));
        const role = SERVICE_META[r.service].role;
        get().notify({ kind: 'request', title: `New request ${ref}: ${SERVICE_META[r.service].label}`, body: `${r.from} → ${r.to} · ${r.cargo}`, to: role ? [role] : [], link: '/requests' });
        // The simulated network answers over the next few seconds, one invitee at a time.
        r.invited.forEach((pid, i) => {
          setTimeout(() => {
            const q = simulatedQuote(pid, r.service);
            if (q && get().requests.find((x) => x.id === id)?.status === 'open') {
              set((s) => ({ requests: s.requests.map((x) => (x.id === id ? { ...x, responses: [...x.responses, q] } : x)) }));
            }
          }, 2200 + i * 1700);
        });
        return id;
      },

      respond: (requestId, r) => {
        const req = get().requests.find((x) => x.id === requestId);
        set((s) => ({
          requests: s.requests.map((x) => (x.id === requestId ? { ...x, responses: [...x.responses.filter((y) => !(r.seat && y.seat === r.seat)), { ...r, id: uid('rs'), at: Date.now() }] } : x)),
        }));
        if (req) get().notify({ kind: 'request', title: `${r.fromName} ${r.kind === 'quote' ? 'quoted' : r.kind === 'decline' ? 'declined' : 'asked a question on'} ${req.ref}`, body: r.kind === 'quote' && r.amount ? `${r.currency} ${r.amount.toLocaleString('en-IN')}${r.transitDays ? ` · ${r.transitDays} days` : ''}. ${r.note}` : r.note, to: ['exporter'], link: '/requests' });
      },

      award: (requestId, from) => {
        const req = get().requests.find((x) => x.id === requestId);
        set((s) => ({ requests: s.requests.map((x) => (x.id === requestId ? { ...x, status: 'awarded', awardedTo: from } : x)) }));
        if (req) {
          const role = SERVICE_META[req.service].role;
          get().notify({ kind: 'update', title: `${req.ref} awarded to ${from}`, body: `${SERVICE_META[req.service].label} for ${req.shipmentRef}. A task was opened for the awarded party.`, to: [], link: '/requests' });
          if (role)
            get().createTask({ shipmentRef: req.shipmentRef, title: `Confirm booking for ${req.ref}`, detail: `${SERVICE_META[req.service].label}, ${req.from} → ${req.to}. Ready ${req.readyDate}.`, assignee: role, createdBy: 'exporter', dueAt: Date.now() + 24 * H });
        }
      },

      cancelRequest: (requestId) => set((s) => ({ requests: s.requests.map((x) => (x.id === requestId ? { ...x, status: 'cancelled' } : x)) })),

      createTask: (t) => {
        set((s) => ({ tasks: [{ ...t, id: uid('tsk'), createdAt: Date.now(), status: 'assigned', notes: [] }, ...s.tasks] }));
        get().notify({ kind: 'reminder', title: `Task for ${ROLES[t.assignee].label}: ${t.title}`, body: t.detail, to: [t.assignee], link: '/requests' });
      },
      setTaskStatus: (id, status, note) => {
        const persona = get().persona ?? 'exporter';
        const task = get().tasks.find((t) => t.id === id);
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, status, notes: note ? [...t.notes, { by: persona, text: note, at: Date.now() }] : t.notes } : t)),
        }));
        if (task && (status === 'query' || status === 'done'))
          get().notify({ kind: status === 'query' ? 'exception' : 'update', title: `${status === 'query' ? 'Query raised' : 'Done'}: ${task.title}`, body: note ?? `${PERSONA_BY_ID[persona].org} marked it ${status}.`, to: [task.createdBy === 'driver' ? 'transporter' : task.createdBy], link: '/requests' });
      },
      noteTask: (id, text) => {
        const persona = get().persona ?? 'exporter';
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, notes: [...t.notes, { by: persona, text, at: Date.now() }] } : t)) }));
      },

      addDoc: (d) => {
        const by = get().persona ?? 'exporter';
        set((s) => ({ docs: [{ ...d, id: uid('doc'), at: Date.now(), log: [{ by, action: 'uploaded', at: Date.now() }] }, ...s.docs] }));
        get().notify({ kind: 'update', title: `${d.kind} shared on ${d.shipmentRef}`, body: `${d.name} from ${PERSONA_BY_ID[by].org}. Shared with ${d.sharedWith.map((r) => ROLES[r].label).join(', ') || 'nobody yet'}.`, to: d.sharedWith, link: '/documents' });
      },
      shareDoc: (id, roles) => {
        const by = get().persona ?? 'exporter';
        set((s) => ({
          docs: s.docs.map((d) =>
            d.id === id ? { ...d, sharedWith: roles, log: [...d.log, { by, action: 'shared', at: Date.now(), detail: roles.map((r) => ROLES[r].short).join(', ') || 'nobody' }] } : d,
          ),
        }));
      },
      logAccess: (id, action) => {
        const by = get().persona ?? 'exporter';
        set((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...d, log: [...d.log, { by, action, at: Date.now() }] } : d)) }));
      },
      removeDoc: (id) => set((s) => ({ docs: s.docs.filter((d) => d.id !== id) })),

      notify: (n) => set((s) => ({ notices: [{ ...n, id: uid('n'), at: Date.now(), readBy: [] }, ...s.notices].slice(0, 80) })),
      markRead: (ids) => {
        const p = get().persona;
        if (!p) return;
        set((s) => ({ notices: s.notices.map((n) => ((!ids || ids.includes(n.id)) && !n.readBy.includes(p) ? { ...n, readBy: [...n.readBy, p] } : n)) }));
      },

      importOrders: (rows) => {
        const at = Date.now();
        set((s) => ({ orders: [...rows.map((r) => ({ ...r, id: uid('po'), at })), ...s.orders] }));
        get().notify({ kind: 'update', title: `${rows.length} orders imported`, body: `From ${rows[0]?.source ?? 'a file'}. Each can become a service request in one click.`, to: ['exporter'], link: '/integrations' });
        return rows.length;
      },
      markOrderRequested: (id) => set((s) => ({ orders: s.orders.map((o) => (o.id === id ? { ...o, requested: true } : o)) })),
      setConnector: (id, patch) => set((s) => ({ connectors: s.connectors.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
      resetCollab: () => set({ ...fresh(), tourStep: null }),
    }),
    {
      name: 'one-shipment.collab.v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ requests: s.requests, tasks: s.tasks, docs: s.docs, notices: s.notices, orders: s.orders, connectors: s.connectors }),
      // Connectors added after a browser first saved its state still appear.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<typeof current>;
        const saved = p.connectors ?? current.connectors;
        const proposed = CONNECTORS.filter((c) => c.status === 'proposed');
        const kept = saved.map((c) => proposed.find((x) => x.id === c.id) ?? c);
        // The seat belongs to the tab (lib/session.ts), never to saved work.
        return { ...current, ...p, persona: current.persona, connectors: [...kept, ...CONNECTORS.filter((c) => !kept.some((x) => x.id === c.id))] };
      },
    },
  ),
);

useCollab.subscribe((s, prev) => {
  if (s.persona !== prev.persona) rememberSeat(s.persona);
});

/** The seat that is signed in, or null on the sign-in screen. */
export function usePersona(): Persona | null {
  const id = useCollab((s) => s.persona);
  return id ? PERSONA_BY_ID[id] : null;
}

/** Notices addressed to a role (or to everyone), newest first. */
export function noticesFor(notices: Notice[], role: Role): Notice[] {
  return notices.filter((n) => n.to.length === 0 || n.to.includes(role));
}

export function unreadFor(notices: Notice[], role: Role, persona: PersonaId): number {
  return noticesFor(notices, role).filter((n) => !n.readBy.includes(persona)).length;
}

export async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The seam for a real backend: swap persistence for these calls. */
export interface CollabTransport {
  pull(): Promise<Partial<CollabState>>;
  push(patch: Partial<CollabState>): Promise<void>;
}
