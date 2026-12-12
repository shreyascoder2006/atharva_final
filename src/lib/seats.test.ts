import { beforeEach, describe, expect, it } from 'vitest';

import { canSee, SEAT_VIEWS, viewsFor } from '@/lib/routes';
import { ewbValidityH, truckIssue, useWork } from '@/store/work';

describe('seat views', () => {
  it('gives the exporter every workspace and the driver only the trip and messages', () => {
    expect(SEAT_VIEWS.exporter).toContain('partners');
    expect(SEAT_VIEWS.driver).toEqual(['desk', 'comms']);
  });

  it('keeps partner seats out of exporter-only pages', () => {
    for (const seat of ['forwarder', 'broker', 'transporter', 'driver'] as const) {
      expect(canSee(seat, 'partners')).toBe(false);
      expect(canSee(seat, 'integrations')).toBe(false);
    }
  });

  it('names the workbench for the seat', () => {
    expect(viewsFor('forwarder').find((v) => v.id === 'work')?.label).toBe('Bookings');
    expect(viewsFor('broker').find((v) => v.id === 'work')?.label).toBe('Filings');
    expect(viewsFor('transporter').find((v) => v.id === 'work')?.label).toBe('Fleet & trips');
  });
});

describe('work rules', () => {
  beforeEach(() => useWork.getState().resetWork());

  it('sizes e-Way bill validity at one day per 200 km', () => {
    expect(ewbValidityH(132)).toBe(24);
    expect(ewbValidityH(380)).toBe(48);
  });

  it('refuses a truck in the workshop and accepts a ready one', () => {
    const w = useWork.getState();
    expect(w.assignTruck('TRP-0491', 'MH12 TX 5120')).toMatch(/workshop/);
    expect(w.assignTruck('TRP-0491', 'MH14 KP 7716')).toBeNull();
    expect(truckIssue(useWork.getState().trucks.find((t) => t.id === 'MH14 KP 7716')!)).toMatch(/another trip/);
  });

  it('will not dispatch a trip without an e-Way bill', () => {
    const w = useWork.getState();
    w.assignTruck('TRP-0503', 'MH14 KP 7716');
    expect(useWork.getState().dispatchTrip('TRP-0503')).toMatch(/e-Way bill/);
    useWork.getState().generateEwb('TRP-0503');
    expect(useWork.getState().dispatchTrip('TRP-0503')).toBeNull();
    expect(useWork.getState().trips.find((t) => t.id === 'TRP-0503')!.stage).toBe('in_transit');
  });

  it('holds the shared filing until the documents are reconciled', () => {
    expect(useWork.getState().fileShippingBill('fl-0482')).toMatch(/12,400/);
  });

  it('refuses a booking that would overrun the sailing allocation', () => {
    const w = useWork.getState();
    useWork.setState({ bookings: w.bookings.map((b) => (b.id === 'AGL-047W-0503' ? { ...b, teu: 40 } : b)) });
    expect(useWork.getState().confirmBooking('AGL-047W-0503')).toMatch(/TEU left/);
  });
});
