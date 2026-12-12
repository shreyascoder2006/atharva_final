/**
 * Each seat's own work: the forwarder's bookings, the broker's filings, the transporter's
 * fleet and trips, the exporter's letters of credit.
 *
 * Rows for the shared shipment (`linked`) never keep their own stage: it is read from
 * the milestone engine, and acting on them calls the engine's own actions, so a VGM filed
 * from the forwarder's bookings board is the same VGM every other seat sees. Other rows
 * are that company's private book, persisted in the browser.
 */
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { BOOKINGS, LCS, SAILINGS, TRIPS, TRUCKS, seedFilings, type Booking, type BookingStage, type Filing, type FilingStage, type LetterOfCredit, type Trip, type TripStage, type Truck } from '@/data/books';
import type { Role } from '@/data/shipment';
import { useCollab } from '@/store/collab';
import { useShipment } from '@/store/shipment';

const H = 3_600_000;

/** Why an action cannot run yet, or null when it can. */
export type Gate = string | null;

export interface WorkState {
  seededAt: number;
  bookings: Booking[];
  filings: Filing[];
  trucks: Truck[];
  trips: Trip[];
  lcs: LetterOfCredit[];
  cooUploaded: boolean;

  // Forwarder
  confirmBooking: (id: string) => Gate;
  receiveSi: (id: string) => Gate;
  fileVgm: (id: string) => Gate;
  loadOnBoard: (id: string) => Gate;
  issueBl: (id: string) => Gate;
  rollBooking: (id: string) => Gate;
  // Broker
  fileShippingBill: (id: string) => Gate;
  replyQuery: (id: string, text: string) => Gate;
  clearExamination: (id: string) => Gate;
  grantLeo: (id: string) => Gate;
  requestDocs: (id: string) => Gate;
  // Transporter
  assignTruck: (tripId: string, truckId: string) => Gate;
  generateEwb: (tripId: string) => Gate;
  dispatchTrip: (tripId: string) => Gate;
  confirmTripGateIn: (tripId: string) => Gate;
  deliverTrip: (tripId: string) => Gate;
  topUpFastag: (truckId: string, inr: number) => void;
  // Exporter
  uploadCoo: () => void;
  presentLc: (id: string) => Gate;
  resetWork: () => void;
}

function fresh() {
  const now = Date.now();
  return { seededAt: now, bookings: BOOKINGS, filings: seedFilings(now), trucks: TRUCKS, trips: TRIPS, lcs: LCS, cooUploaded: false };
}

const notify = (to: Role[], kind: 'update' | 'exception' | 'request' | 'reminder', title: string, body: string, link = '/') => useCollab.getState().notify({ kind, title, body, to, link });
const ship = () => useShipment.getState();
const toast = (title: string, body: string, tone: 'emerald' | 'cobalt' | 'amber' | 'crimson' = 'emerald') => ship().pushToast({ tone, title, body });

/* --- Linked-row stages, read from the milestone engine ------------------------------- */

export function linkedBookingStage(): BookingStage {
  const a = ship().actuals;
  if (a.ebl !== undefined) return 'bl_issued';
  if (a.loaded !== undefined) return 'on_board';
  if (a.vgm !== undefined) return 'vgm_filed';
  return 'si_received';
}

export function linkedFilingStage(stored: FilingStage): FilingStage {
  const a = ship().actuals;
  if (a.leo !== undefined) return 'leo';
  return stored;
}

export function linkedTripStage(): TripStage {
  return ship().actuals.gateIn !== undefined ? 'gated_in' : 'in_transit';
}

/** Hooks so components re-render when the engine moves. */
export function useBookingStage(b: Booking): BookingStage {
  const a = useShipment((s) => s.actuals);
  if (!b.linked) return b.stage;
  if (a.ebl !== undefined) return 'bl_issued';
  if (a.loaded !== undefined) return 'on_board';
  if (a.vgm !== undefined) return 'vgm_filed';
  return 'si_received';
}
export function useFilingStage(f: Filing): FilingStage {
  const leo = useShipment((s) => s.actuals.leo);
  return f.linked && leo !== undefined ? 'leo' : f.stage;
}
export function useTripStage(t: Trip): TripStage {
  const gateIn = useShipment((s) => s.actuals.gateIn);
  if (!t.linked) return t.stage;
  return gateIn !== undefined ? 'gated_in' : 'in_transit';
}

/** e-Way bill validity under the GST rules: one day per 200 km for normal cargo. */
export const ewbValidityH = (km: number) => Math.max(1, Math.ceil(km / 200)) * 24;

const truckIssue = (t: Truck): string | null => {
  if (t.status === 'maintenance') return `${t.id} is in the workshop.`;
  if (t.status === 'on_trip') return `${t.id} is on another trip.`;
  if (t.insuranceDays < 0) return `${t.id}'s insurance has lapsed.`;
  if (t.pucDays < 0) return `${t.id}'s PUC certificate has lapsed.`;
  if (t.fastagInr < 500) return `${t.id}'s FASTag balance is below ₹500.`;
  return null;
};
export { truckIssue };

export const useWork = create<WorkState>()(
  persist(
    (set, get) => {
      const patchBooking = (id: string, p: Partial<Booking>) => set((s) => ({ bookings: s.bookings.map((b) => (b.id === id ? { ...b, ...p } : b)) }));
      const patchFiling = (id: string, p: Partial<Filing> | ((f: Filing) => Partial<Filing>)) =>
        set((s) => ({ filings: s.filings.map((f) => (f.id === id ? { ...f, ...(typeof p === 'function' ? p(f) : p) } : f)) }));
      const patchTrip = (id: string, p: Partial<Trip>) => set((s) => ({ trips: s.trips.map((t) => (t.id === id ? { ...t, ...p } : t)) }));
      const patchTruck = (id: string, p: Partial<Truck>) => set((s) => ({ trucks: s.trucks.map((t) => (t.id === id ? { ...t, ...p } : t)) }));
      const msg = (id: string, text: string, tone: 'info' | 'ok' | 'warn') => patchFiling(id, (f) => ({ msgs: [...f.msgs, { at: Date.now(), text, tone }] }));
      const booking = (id: string) => get().bookings.find((b) => b.id === id)!;
      const filing = (id: string) => get().filings.find((f) => f.id === id)!;
      const trip = (id: string) => get().trips.find((t) => t.id === id)!;

      return {
        ...fresh(),

        /* Forwarder ---------------------------------------------------------------- */
        confirmBooking: (id) => {
          const b = booking(id);
          const sailing = SAILINGS.find((x) => x.id === b.sailingId)!;
          const used = get().bookings.filter((x) => x.sailingId === b.sailingId && x.stage !== 'requested').reduce((a, x) => a + x.teu, 0);
          if (used + b.teu > sailing.allocationTeu) return `${sailing.vessel} ${sailing.voyage} has ${sailing.allocationTeu - used} TEU left; this booking needs ${b.teu}. Roll it to a later sailing.`;
          patchBooking(id, { stage: 'confirmed' });
          notify(['exporter'], 'update', `Booking ${b.id} confirmed`, `${b.equipment} on ${sailing.vessel} ${sailing.voyage} to ${sailing.pod}. Send shipping instructions before the SI cut-off.`, '/requests');
          return null;
        },
        receiveSi: (id) => {
          patchBooking(id, { stage: 'si_received' });
          return null;
        },
        fileVgm: (id) => {
          const b = booking(id);
          if (b.linked) {
            if (ship().actuals.gateIn === undefined) return 'The terminal accepts VGM once the box has gated in at JNPT. Waiting on the transporter.';
            ship().submitVgm();
            return null;
          }
          const kg = Math.round(b.weightKg * 1.13 + 3800 * b.teu / 2);
          patchBooking(id, { stage: 'vgm_filed', vgmKg: kg });
          toast('VGM filed', `${b.id} · ${kg.toLocaleString('en-IN')} kg (SOLAS VI/2, method 1).`, 'cobalt');
          return null;
        },
        loadOnBoard: (id) => {
          const b = booking(id);
          if (b.linked) return 'Loading on the shared shipment is confirmed by the terminal feed after LEO.';
          patchBooking(id, { stage: 'on_board' });
          return null;
        },
        issueBl: (id) => {
          const b = booking(id);
          if (b.linked) {
            const s = ship();
            if (!s.docsVerified) return 'Documents still disagree on gross weight. The exporter has to reconcile them in Document X-Ray.';
            if (s.actuals.leo === undefined) return 'No Let Export Order yet. The B/L can only be issued after customs clears the box.';
            s.issueEbl();
            return null;
          }
          const no = `AGLMUM${b.id.slice(-4)}${String(Date.now()).slice(-3)}`;
          patchBooking(id, { stage: 'bl_issued', blNo: no });
          notify(['exporter'], 'update', `B/L ${no} issued`, `${b.client} · ${b.commodity}. Released to the shipper.`);
          toast('B/L issued', `${no} for ${b.client}.`);
          return null;
        },
        rollBooking: (id) => {
          const b = booking(id);
          const cur = SAILINGS.find((x) => x.id === b.sailingId)!;
          const next = SAILINGS.filter((x) => x.etdH > cur.etdH).sort((a, c) => a.etdH - c.etdH)[0];
          if (!next) return 'No later sailing in the schedule.';
          patchBooking(id, { sailingId: next.id, stage: 'requested' });
          notify(['exporter'], 'exception', `${b.id} rolled to ${next.vessel} ${next.voyage}`, `No space on ${cur.vessel} ${cur.voyage}. New ETD in ${Math.round(next.etdH / 24)} days.`);
          return null;
        },

        /* Broker -------------------------------------------------------------------- */
        fileShippingBill: (id) => {
          const f = filing(id);
          if (f.linked && !ship().docsVerified) return 'Invoice says 12,400 kg, packing list 12,850 kg. Filing would draw a query: ask the exporter to reconcile in Document X-Ray first.';
          const sbNo = f.sbNo ?? `SB ${4471900 + Math.floor(Math.random() * 99)}`;
          patchFiling(id, { stage: 'filed', checklistApproved: true, sbNo });
          msg(id, `${sbNo} filed on ICEGATE`, 'info');
          notify(['exporter'], 'update', `${sbNo} filed for ${f.shipmentRef}`, `${f.description}. FOB ₹${f.fobInr.toLocaleString('en-IN')}.`, '/documents');
          // Customs' risk system answers after a moment.
          setTimeout(() => {
            const cur = get().filings.find((x) => x.id === id);
            if (!cur || cur.stage !== 'filed') return;
            patchFiling(id, { stage: 'assessed' });
            msg(id, 'Assessed by the risk management system, facilitated', 'ok');
          }, 2600);
          return null;
        },
        replyQuery: (id, text) => {
          const f = filing(id);
          patchFiling(id, { stage: 'filed', query: undefined });
          msg(id, `Reply filed: ${text}`, 'info');
          notify(['exporter'], 'update', `Customs query answered on ${f.sbNo}`, text, '/documents');
          setTimeout(() => {
            const cur = get().filings.find((x) => x.id === id);
            if (!cur || cur.stage !== 'filed') return;
            patchFiling(id, { stage: 'assessed' });
            msg(id, 'Query closed, assessed', 'ok');
          }, 2600);
          return null;
        },
        clearExamination: (id) => {
          patchFiling(id, { stage: 'assessed' });
          msg(id, 'Examination report uploaded: goods as declared', 'ok');
          return null;
        },
        grantLeo: (id) => {
          const f = filing(id);
          if (f.linked) {
            const s = ship();
            if (!s.docsVerified) return 'Documents are not reconciled yet.';
            if (s.actuals.gateIn === undefined) return 'Customs grants LEO once the box is at the port. It has not gated in yet.';
            // The stage itself is read from the engine; only the ICEGATE log is kept here.
            s.clearCustoms();
            msg(id, `LEO granted on ${f.sbNo}`, 'ok');
            return null;
          }
          patchFiling(id, { stage: 'leo' });
          msg(id, `LEO granted on ${f.sbNo}, out of charge`, 'ok');
          notify(['exporter', 'forwarder'], 'update', `LEO granted on ${f.sbNo}`, `${f.client} · ${f.shipmentRef}. Cleared for loading.`);
          toast('LEO granted', `${f.sbNo} · ${f.client}.`);
          return null;
        },
        requestDocs: (id) => {
          const f = filing(id);
          notify(['exporter'], 'request', `Documents needed for ${f.shipmentRef}`, `${f.client}: invoice, packing list and the IEC copy, so the checklist can be drafted.`, '/documents');
          patchFiling(id, { stage: 'checklist' });
          msg(id, 'Checklist drafted from the documents received', 'info');
          return null;
        },

        /* Transporter --------------------------------------------------------------- */
        assignTruck: (tripId, truckId) => {
          const truck = get().trucks.find((t) => t.id === truckId)!;
          const issue = truckIssue(truck);
          if (issue) return issue;
          patchTrip(tripId, { truckId, stage: 'assigned' });
          patchTruck(truckId, { status: 'on_trip' });
          return null;
        },
        generateEwb: (tripId) => {
          const t = trip(tripId);
          if (!t.truckId) return 'Assign a truck first: Part B of the e-Way bill needs the vehicle number.';
          const no = `EWB 3710 ${String(4400 + Math.floor(Math.random() * 99))} ${String(1000 + Math.floor(Math.random() * 8999))}`;
          patchTrip(tripId, { stage: 'ewb', ewb: { no, validH: ewbValidityH(t.km) } });
          toast('e-Way bill generated', `${no} · valid ${ewbValidityH(t.km) / 24} day(s) for ${t.km} km.`, 'cobalt');
          return null;
        },
        dispatchTrip: (tripId) => {
          const t = trip(tripId);
          if (!t.ewb) return 'No e-Way bill. The truck cannot leave without one for cargo above ₹50,000.';
          patchTrip(tripId, { stage: 'in_transit' });
          notify(['exporter'], 'update', `${t.truckId} dispatched for ${t.shipmentRef}`, `${t.from} → ${t.to}, ${t.km} km. Gate slot in ${Math.max(0, Math.round(t.slotH))} h.`);
          return null;
        },
        confirmTripGateIn: (tripId) => {
          const t = trip(tripId);
          if (t.linked) {
            ship().confirmGateIn();
            return null;
          }
          patchTrip(tripId, { stage: 'gated_in' });
          notify(['exporter', 'broker'], 'update', `${t.container} gated in at ${t.to}`, `${t.client} · ${t.shipmentRef}.`);
          return null;
        },
        deliverTrip: (tripId) => {
          const t = trip(tripId);
          patchTrip(tripId, { stage: 'pod' });
          if (t.truckId) patchTruck(t.truckId, { status: 'available' });
          return null;
        },
        topUpFastag: (truckId, inr) => patchTruck(truckId, { fastagInr: get().trucks.find((t) => t.id === truckId)!.fastagInr + inr }),

        /* Exporter ------------------------------------------------------------------ */
        uploadCoo: () => {
          set({ cooUploaded: true });
          notify(['broker'], 'update', 'Certificate of origin uploaded', 'Non-preferential CoO for SHP-2611-0482 from the export promotion council.', '/documents');
        },
        presentLc: (id) => {
          const lc = get().lcs.find((l) => l.id === id)!;
          if (lc.linked) {
            const s = ship();
            if (s.actuals.ebl === undefined) return 'The bank needs the clean on-board e-BL. The forwarder issues it after LEO and loading.';
            if (!get().cooUploaded) return 'The LC calls for a certificate of origin. Upload it first.';
            s.presentLc();
            set((st) => ({ lcs: st.lcs.map((l) => (l.id === id ? { ...l, status: 'paid' } : l)) }));
            return null;
          }
          if (lc.docs.some((d) => !d.ok)) return 'Some documents the LC calls for are missing.';
          set((st) => ({ lcs: st.lcs.map((l) => (l.id === id ? { ...l, status: 'presented' } : l)) }));
          return null;
        },
        resetWork: () => set(fresh()),
      };
    },
    {
      name: 'one-shipment.work.v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ seededAt: s.seededAt, bookings: s.bookings, filings: s.filings, trucks: s.trucks, trips: s.trips, lcs: s.lcs, cooUploaded: s.cooUploaded }),
    },
  ),
);

/** The wall clock, ticking every 30 s, so deadlines count down without impure renders. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Hours left until a deadline stored relative to when the book was seeded. */
export function useHoursLeft(relH: number): number {
  const seededAt = useWork((s) => s.seededAt);
  const now = useNow();
  return (seededAt + relH * H - now) / H;
}
