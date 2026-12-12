import { describe, expect, it } from 'vitest';
import { seatOnOpen } from './session';

describe('where the app starts', () => {
  it('opens on the landing page, even for a returning visitor', () => {
    expect(seatOnOpen('/', '', null)).toBeNull();
    expect(seatOnOpen('/', '', 'exporter')).toBeNull();
    expect(seatOnOpen('/no-such-page', '', 'exporter')).toBeNull();
  });
  it('keeps the seat when an inner page is refreshed', () => {
    expect(seatOnOpen('/documents', '', 'broker')).toBe('broker');
  });
  it('sends a first visit to an inner page through the landing page', () => {
    expect(seatOnOpen('/documents', '', null)).toBeNull();
    expect(seatOnOpen('/documents', '', 'someone')).toBeNull();
  });
  it('goes straight to the demo and live links', () => {
    expect(seatOnOpen('/', '?autopilot=demo', null)).toBe('exporter');
    expect(seatOnOpen('/', '?live=jnpt', 'forwarder')).toBe('forwarder');
  });
});
