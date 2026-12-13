/**
 * The report model, the WhatsApp text and the PDF, as pure functions of a brief.
 */
import PDFDocument from 'pdfkit';
import { extractText, getDocumentProxy } from 'unpdf';
import { describe, expect, it } from 'vitest';

import { GUIDANCE_LABEL } from '../../src/autopilot/compliance/engine';
import { buildScript } from '../../src/autopilot/script';
import { PROVIDER_BY_ID } from '../../src/data/providers';
import { intentOf, newBrief, type Brief } from '../brief';
import { buildReport, refFor, reportModelFor } from '../report/build';
import { renderMessages } from '../report/message';
import { DEMO_FOOTER, DEMO_LABEL, recommendedIds } from '../report/model';
import { FONT_FILES, renderPdf } from '../report/pdf';
import { LIMITS } from '../types';

const APP = 'https://app.oneshipment.example';
const AT = new Date('2026-12-13T09:30:00Z');

/** Briefs as they stand when the questions are done: the Autopilot's answers applied. */
const BRIEFS: { name: string; brief: Brief }[] = [
  {
    name: 'defence equipment, Pune → Le Havre, storage',
    brief: { ...newBrief('1000 t defence equipment from Pune to Le Havre by sea, need a warehouse near the factory'), answers: { equipmentType: 'vehicles', cargoForm: 'container', containsExplosives: false, incoterm: 'FOB', readyDate: '15 Jan' } },
  },
  { name: 'basmati rice, Mundra → Rotterdam', brief: { ...newBrief('500 t basmati rice from Mundra to Rotterdam by sea'), answers: { cargoForm: 'container', incoterm: 'CIF' } } },
  { name: 'textiles by air, New Delhi → Hamburg', brief: { ...newBrief('New Delhi to Hamburg 20 t textiles by air'), answers: { cargoForm: 'container' } } },
  { name: 'chemicals, Hyderabad → Paris, 30 days storage', brief: { ...newBrief('300 t chemicals from Hyderabad to Paris by sea, 30 days storage near the factory'), answers: {} } },
];

async function pdfText(bytes: Uint8Array): Promise<string> {
  const doc = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(doc, { mergePages: true });
  return text.replace(/\s+/g, ' ');
}

describe.each(BRIEFS)('report: $name', ({ brief }) => {
  it('recommends exactly buildScript(intent, answers).requests, gate by gate', () => {
    const { model } = reportModelFor(brief, APP);
    const script = buildScript(intentOf(brief), brief.answers);
    const fromScript = Object.fromEntries(Object.entries(script.requests).map(([g, r]) => [g, r!.recipients.map((x) => x.id)]));
    expect(recommendedIds(model)).toEqual(fromScript);
    // Alternates never repeat a recommended partner.
    for (const s of model.stages) for (const a of s.alternates) expect(s.recommended.map((c) => c.id)).not.toContain(a.id);
  });

  it('puts every stage and every recommended partner in the message and in the PDF text', async () => {
    const r = await buildReport(brief, { appUrl: APP, generatedAt: AT });
    const message = r.messages.join('\n\n');
    const pdf = await pdfText(r.pdf);
    const partners = Object.values(r.script.requests).flatMap((q) => q!.recipients.map((x) => PROVIDER_BY_ID[x.id].name));
    expect(partners.length).toBeGreaterThan(0);
    for (const s of r.model.stages) {
      expect(message).toContain(`*${s.n}. ${s.name} · ${s.label}*`);
      expect(pdf).toContain(`${s.n}. ${s.name} · ${s.label}`);
    }
    for (const name of partners) {
      expect(message).toContain(name);
      expect(pdf).toContain(name);
    }
    // The footer on every page, and the labels.
    expect(pdf).toContain(r.ref);
    expect(pdf).toContain(DEMO_FOOTER);
    expect(pdf).toContain(GUIDANCE_LABEL);
    expect(pdf).toContain(DEMO_LABEL);
    expect(pdf).toContain(`Contact through One Shipment: ${APP}`);
  });

  it('fits WhatsApp: every message within 4,096 characters, split only between stages', async () => {
    const { model } = reportModelFor(brief, APP);
    const msgs = renderMessages(model);
    for (const m of msgs) expect(m.length).toBeLessThanOrEqual(LIMITS.textChars);
    expect(msgs[0]).toMatch(/^\*Your shipment plan\* · OS-\d{4}\n/);
    for (const m of msgs.slice(1)) expect(m).toMatch(/^\*\d+\. /);
    // A smaller limit forces more messages, still only at stage boundaries.
    const tight = renderMessages(model, 1200);
    expect(tight.length).toBeGreaterThan(msgs.length - 1);
    for (const m of tight.slice(1)) expect(m).toMatch(/^\*\d+\. |^\*Next steps:\*/);
  });

  it('is deterministic apart from the timestamp, and under 1 MB', async () => {
    const { model } = reportModelFor(brief, APP);
    const a = await renderPdf(model, { generatedAt: AT });
    const b = await renderPdf(model, { generatedAt: AT });
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
    expect(a.length).toBeLessThan(1024 * 1024);
    const later = await renderPdf(model, { generatedAt: new Date(AT.getTime() + 60_000) });
    expect(Buffer.from(later).equals(Buffer.from(a))).toBe(false);
    expect(reportModelFor(brief, APP).model).toEqual(model);
  });

  it('invents no contact details: roles only, no phone numbers or email addresses', async () => {
    const r = await buildReport(brief, { appUrl: APP, generatedAt: AT });
    const all = `${r.messages.join('\n')}\n${await pdfText(r.pdf)}`;
    expect(all).not.toMatch(/\+\d{6,}|\b\d{10,}\b/);
    expect(all).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    for (const s of r.model.stages) for (const c of [...s.recommended, ...s.alternates]) expect(c.contact).toBe(PROVIDER_BY_ID[c.id].contact);
  });
});

describe('report details', () => {
  it('gives the same reference for the same brief, and a different one for a different brief', () => {
    const a = BRIEFS[0].brief;
    expect(refFor(intentOf(a), a.answers)).toBe(refFor(intentOf(a), a.answers));
    expect(refFor(intentOf(a), a.answers)).not.toBe(refFor(intentOf(BRIEFS[1].brief), BRIEFS[1].brief.answers));
  });

  it('shows prices in the provider’s currency: rupees in India, euros in France, dollars at sea', () => {
    const { model } = reportModelFor(BRIEFS[0].brief, APP);
    const byGate = Object.fromEntries(model.stages.map((s) => [s.gate, s.cost?.currency]));
    expect(byGate).toMatchObject({ first_mile: 'INR', export_customs: 'INR', ocean: 'USD', import_customs: 'EUR', warehousing: 'EUR' });
    expect(model.stages.find((s) => s.gate === 'first_mile')!.recommended[0].priceBand).toMatch(/^₹/);
  });

  it('lists every compliance rule with its owner and next action, and the blocking ones first in the message', () => {
    const { model } = reportModelFor(BRIEFS[0].brief, APP);
    expect(model.compliance.rows.length).toBeGreaterThan(5);
    for (const r of model.compliance.rows) {
      expect(r.owner).toBeTruthy();
      expect(r.next).toBeTruthy();
    }
    expect(model.compliance.rag).toBe('red');
    expect(model.compliance.blockers.map((b) => b.id)).toEqual(expect.arrayContaining(['iec', 'gst', 'ad']));
    expect(renderMessages(model)[0]).toContain('SCOMET');
  });

  it('sequences who to contact: licences first, the destination side last', () => {
    const { model } = reportModelFor(BRIEFS[0].brief, APP);
    expect(model.sequence[0].title).toBe('Start the licences now');
    expect(model.sequence.at(-1)!.title).toBe('Book and dispatch');
    expect(model.nextSteps).toMatch(/^Clear the export licences, then the transporter and the export broker together/);
  });

  it('the embedded font draws every character the reports use', async () => {
    const doc = new PDFDocument({ autoFirstPage: false });
    doc.registerFont('Body', FONT_FILES.regular).registerFont('Bold', FONT_FILES.bold);
    const glyphs = (name: string) => {
      doc.font(name);
      return (doc as unknown as { _font: { font: { hasGlyphForCodePoint(cp: number): boolean } } })._font.font;
    };
    const fonts = [glyphs('Body'), glyphs('Bold')];
    const chars = new Set<string>();
    for (const { brief } of BRIEFS) {
      const r = reportModelFor(brief, APP);
      for (const ch of JSON.stringify(r.model) + renderMessages(r.model).join('')) chars.add(ch);
    }
    for (const ch of ['₹', '€', '$', '→', '×', '⚠', '–', '·', '“', '”', '’', 'é', 'ô']) chars.add(ch);
    const missing = [...chars].filter((ch) => ch >= " ").filter((ch) => fonts.some((f) => !f.hasGlyphForCodePoint(ch.codePointAt(0)!)));
    expect(missing).toEqual([]);
  });
});
