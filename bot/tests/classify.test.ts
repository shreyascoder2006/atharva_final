import { describe, expect, it } from 'vitest';

import type { ShipmentIntent } from '../../src/autopilot/types';
import { applyAnswer, intentOf, mergeClaude, newBrief, pendingAsks, rulesIntent } from '../brief';
import { classifyRules } from '../classify';
import { MAX_INPUT_CHARS } from '../pipeline';
import { FIXTURES } from './fixtures';

describe('fixtures', () => {
  it('has at least 25 realistic messages, ids unique', () => {
    expect(FIXTURES.length).toBeGreaterThanOrEqual(25);
    expect(new Set(FIXTURES.map((f) => f.id)).size).toBe(FIXTURES.length);
  });
});

describe('rules-first classification', () => {
  for (const f of FIXTURES) {
    it(`${f.id}: ${f.kind} → ${f.label}`, () => {
      const capped = f.text.slice(0, MAX_INPUT_CHARS);
      // No rule placing a message means out_of_scope once Claude (if any) has also passed.
      expect(classifyRules(capped, { waiting: !!f.waiting }) ?? 'out_of_scope').toBe(f.label);
    });
  }
});

describe('what the rules read from each brief', () => {
  for (const f of FIXTURES.filter((x) => x.expect)) {
    it(`${f.id}: ${f.kind}`, () => {
      const e = f.expect!;
      const b = newBrief(f.text.slice(0, MAX_INPUT_CHARS));
      const i = intentOf(b);
      if (e.commodity !== undefined) expect(i.commodity).toBe(e.commodity);
      if (e.tonnes !== undefined) expect(i.quantity?.value).toBe(e.tonnes);
      if (e.origin !== undefined) expect(i.origin?.name).toBe(e.origin);
      if (e.destination !== undefined) expect(i.destination?.name).toBe(e.destination);
      if (e.mode !== undefined) expect(i.mainMode).toBe(e.mode);
      if (e.incoterm !== undefined) expect(b.answers.incoterm).toBe(e.incoterm);
      if (e.readyDate !== undefined) expect(b.answers.readyDate).toBe(e.readyDate);
      if (e.firstAsk !== undefined) expect(pendingAsks(b, i)[0]?.key ?? null).toBe(e.firstAsk);
    });
  }

  it('reads containers as tonnes and says so', () => {
    const b = newBrief('50 containers basmati rice Mundra to Rotterdam');
    expect(b.notes.join(' ')).toMatch(/50 containers read as 1,000 t, at 20 t per 20ft container \(assumed/);
  });

  it('never treats "New Delhi" as "new"', () => {
    expect(classifyRules('new delhi to hamburg 20 t textiles', { waiting: false })).toBe('shipment_query');
    expect(classifyRules('New', { waiting: true })).toBe('new');
  });
});

describe('answers to follow-up questions', () => {
  const start = () => {
    const b = newBrief('1000 t defence equipment from Pune to Le Havre by sea');
    return { b, asks: pendingAsks(b, intentOf(b)) };
  };

  it('accepts the chip label, its number, or words people type', () => {
    const { b, asks } = start();
    const kind = asks.find((a) => a.key === 'equipmentType')!;
    expect(applyAnswer(b, kind, 'Vehicles').brief.answers.equipmentType).toBe('vehicles');
    expect(applyAnswer(b, kind, '2').brief.answers.equipmentType).toBe('electronics');
    expect(applyAnswer(b, kind, 'armoured trucks').brief.answers.equipmentType).toBe('vehicles');
    const ex = asks.find((a) => a.key === 'containsExplosives')!;
    expect(applyAnswer(b, ex, 'no').brief.answers.containsExplosives).toBe(false);
    expect(applyAnswer(b, ex, 'nahi').brief.answers.containsExplosives).toBe(false);
    expect(applyAnswer(b, ex, 'yes, some ammunition').brief.answers.containsExplosives).toBe(true);
  });

  it('reads a typed ready date and Incoterm together, keeping the capitals', () => {
    const { b, asks } = start();
    const r = applyAnswer(b, asks.find((a) => a.key === 'readyIncoterm')!, 'FOB, ready 15 Jan');
    expect(r.status).toBe('ok');
    expect(r.brief.answers).toMatchObject({ incoterm: 'FOB', readyDate: '15 Jan' });
  });

  it('skips one question, or all the rest, but never an essential', () => {
    const { b, asks } = start();
    const kind = asks.find((a) => a.key === 'equipmentType')!;
    const one = applyAnswer(b, kind, 'skip');
    expect(one.status).toBe('skip');
    expect(pendingAsks(one.brief, intentOf(one.brief)).map((a) => a.key)).not.toContain('equipmentType');
    const all = applyAnswer(b, kind, 'report');
    expect(all.status).toBe('skip_all');
    expect(pendingAsks(all.brief, intentOf(all.brief))).toEqual([]);

    const noOrigin = newBrief('export 300 t chemicals to Hamburg');
    const origin = pendingAsks(noOrigin, intentOf(noOrigin))[0];
    expect(origin.key).toBe('origin');
    expect(applyAnswer(noOrigin, origin, 'skip').status).toBe('cannot_skip');
  });

  it('fills a missing place, and says when a place is outside the network', () => {
    const b = newBrief('export 300 t chemicals to Hamburg');
    const origin = pendingAsks(b, intentOf(b))[0];
    const ok = applyAnswer(b, origin, 'Hyderabad');
    expect(ok.status).toBe('ok');
    expect(intentOf(ok.brief).origin?.name).toBe('Hyderabad');
    expect(applyAnswer(b, origin, 'Kathmandu').status).toBe('unresolved');
  });

  it('reads a bare number as tonnes, with a note', () => {
    const b = newBrief('I want to export mangoes');
    const q = pendingAsks(b, intentOf(b))[0];
    expect(q.key).toBe('quantity');
    const r = applyAnswer(b, q, '120');
    expect(intentOf(r.brief).quantity?.value).toBe(120);
    expect(r.brief.notes.join(' ')).toMatch(/Read "120" as 120 tonnes/);
    expect(applyAnswer(b, q, 'a lot').status).toBe('not_understood');
  });

  it('remembers answers without mutating the brief it was given', () => {
    const { b, asks } = start();
    applyAnswer(b, asks[0], 'Vehicles');
    expect(b.answers).toEqual({});
    expect(b.answered).toBe(0);
  });
});

describe('Claude fields merge only into what the rules left empty', () => {
  const rules = rulesIntent(newBrief('export 300 t chemicals to Hamburg'));
  const claude: ShipmentIntent = {
    ...rules,
    commodity: 'industrial solvents',
    quantity: { value: 999, unit: 't' },
    origin: { name: 'Hyderabad', region: 'Telangana', country: 'IN', kind: 'city', locode: null, assumed: false },
  };

  it('fills the origin, keeps the rules commodity and quantity, and notes it in the bot’s words', () => {
    const merged = mergeClaude(rules, claude);
    expect(merged.origin?.name).toBe('Hyderabad');
    expect(merged.commodity).toBe('chemicals');
    expect(merged.quantity?.value).toBe(300);
    expect(merged.notes.at(-1)).toBe('Read with Claude from your message: origin. Check these in the brief below.');
  });

  it('changes nothing when Claude adds nothing', () => {
    expect(mergeClaude(rules, null)).toBe(rules);
    expect(mergeClaude(rules, { ...rules })).toBe(rules);
  });
});
