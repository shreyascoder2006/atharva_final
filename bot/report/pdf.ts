/**
 * The report model as a PDF, with pdfkit in Node (no headless browser).
 *
 * DejaVu Sans is embedded from the repo (bot/report/fonts, free licence alongside): the
 * standard PDF fonts cannot draw ₹, → or ×, and Noto Sans has no → glyph. pdfkit embeds
 * only the glyphs used, so a report stays well under 1 MB. The output is deterministic:
 * the same model and the same `generatedAt` give the same bytes.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import PDFDocument from 'pdfkit';

import { DEMO_FOOTER, DEMO_LABEL, GUIDANCE_LABEL, LICENCE_FLAG, type PartnerCard, type ReportModel, type StageSection } from './model';

const FONTS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fonts');
export const FONT_FILES = { regular: path.join(FONTS, 'DejaVuSans.ttf'), bold: path.join(FONTS, 'DejaVuSans-Bold.ttf') };

const INK = '#1b1f24';
const MUTED = '#5b6470';
const LINE = '#d6dbe2';
const PANEL = '#f4f6f9';
const ACCENT = '#0b5cad';
const RAG_COLOR = { red: '#b3261e', amber: '#9a5b00', green: '#1e6b34' } as const;
const RAG_WORD = { red: 'Red: blocked until items clear', amber: 'Amber: items in progress', green: 'Green: nothing open' } as const;

type Doc = PDFKit.PDFDocument;
type TextOptions = PDFKit.Mixins.TextOptions;

/**
 * Ligatures off. DejaVu joins fi, fl and ff into one glyph, and text extracted from the
 * PDF (search, copy, screen readers, our tests) then reads "Safron" for "Saffron".
 * fontkit takes an object of feature switches; the pdfkit types only know the array form.
 */
const PLAIN = { features: { liga: false, clig: false } as unknown as TextOptions['features'] };

class Layout {
  readonly left: number;
  readonly width: number;
  constructor(readonly doc: Doc) {
    this.left = doc.page.margins.left;
    this.width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  }
  get bottom() {
    return this.doc.page.height - this.doc.page.margins.bottom;
  }
  ensure(h: number) {
    if (this.doc.y + h > this.bottom) this.doc.addPage();
  }
  font(bold: boolean, size: number, color = INK) {
    this.doc.font(bold ? 'Bold' : 'Body').fontSize(size).fillColor(color);
    return this;
  }
  height(text: string, bold: boolean, size: number, width = this.width) {
    this.font(bold, size);
    return this.doc.heightOfString(text, { ...PLAIN, width, lineGap: 1.5 });
  }
  text(text: string, opts: { bold?: boolean; size?: number; color?: string; gap?: number; x?: number; width?: number } = {}) {
    const size = opts.size ?? 9.5;
    const width = opts.width ?? this.width;
    this.ensure(this.height(text, !!opts.bold, size, width));
    this.font(!!opts.bold, size, opts.color ?? INK);
    this.doc.text(text, opts.x ?? this.left, this.doc.y, { ...PLAIN, width, lineGap: 1.5 });
    this.doc.y += opts.gap ?? 2;
  }
  /** A section title. A new page only when less than `keep` points are left, so sections flow without blank half-pages. */
  h1(text: string, keep = 60) {
    if (this.doc.y > this.doc.page.margins.top + 1) this.doc.y += 14;
    this.ensure(keep);
    this.text(text, { bold: true, size: 17, gap: 4 });
  }
  h2(text: string, sub?: string, keep = 70) {
    this.ensure(keep);
    this.doc.y += 8;
    this.text(text, { bold: true, size: 13, color: ACCENT, gap: sub ? 1 : 4 });
    if (sub) this.text(sub, { size: 9, color: MUTED, gap: 5 });
  }
  /** A small heading; `keep` is the height that must fit under it, so it never ends a page alone. */
  h3(text: string, keep = 40) {
    this.ensure(keep + 22);
    this.doc.y += 4;
    this.text(text, { bold: true, size: 10.5, gap: 3 });
  }
  bullets(items: string[], size = 9.5) {
    for (const it of items) this.text(`•  ${it}`, { size, x: this.left + 6, width: this.width - 6 });
  }
  rule() {
    this.doc.moveTo(this.left, this.doc.y).lineTo(this.left + this.width, this.doc.y).lineWidth(0.6).strokeColor(LINE).stroke();
    this.doc.y += 6;
  }
  /** A chip with coloured text on a light panel, then the cursor moves below it. */
  chip(text: string, color: string) {
    this.font(true, 9, color);
    const w = this.doc.widthOfString(text, PLAIN) + 14;
    this.ensure(20);
    const y = this.doc.y;
    this.doc.roundedRect(this.left, y, w, 16, 4).fillColor(PANEL).fill();
    this.font(true, 9, color);
    this.doc.text(text, this.left + 7, y + 3.5, { ...PLAIN, lineBreak: false });
    this.doc.y = y + 21;
  }
  /** A table with a header row. Rows that would cross the bottom start on a new page, with the header again. */
  /** The whole table's height, to keep a short table on one page. */
  tableHeight(cols: { title: string; width: number; bold?: boolean }[], rows: string[][], size = 8.5, pad = 4) {
    const total = cols.reduce((a, c) => a + c.width, 0);
    const widths = cols.map((c) => (c.width / total) * this.width);
    const h = (cells: string[], bold: (i: number) => boolean) => Math.max(...cells.map((c, i) => this.height(c || ' ', bold(i), size, widths[i] - pad * 2))) + pad * 2;
    return h(cols.map((c) => c.title), () => true) + rows.reduce((a, r) => a + h(r, (i) => !!cols[i].bold), 0) + 6;
  }
  /** The height of the header and the first row: what a heading above the table must keep with it. */
  tableStart(cols: { title: string; width: number; bold?: boolean }[], rows: string[][], size = 8.5, pad = 4) {
    const total = cols.reduce((a, c) => a + c.width, 0);
    const widths = cols.map((c) => (c.width / total) * this.width);
    const h = (cells: string[], bold: (i: number) => boolean) => Math.max(...cells.map((c, i) => this.height(c || ' ', bold(i), size, widths[i] - pad * 2))) + pad * 2;
    return h(cols.map((c) => c.title), () => true) + (rows[0] ? h(rows[0], (i) => !!cols[i].bold) : 0);
  }
  table(cols: { title: string; width: number; bold?: boolean }[], rows: string[][], size = 8.5, pad = 4) {
    const total = cols.reduce((a, c) => a + c.width, 0);
    const widths = cols.map((c) => (c.width / total) * this.width);
    const rowHeight = (cells: string[], bold: (i: number) => boolean) =>
      Math.max(...cells.map((c, i) => this.height(c || ' ', bold(i), size, widths[i] - pad * 2))) + pad * 2;
    const drawRow = (cells: string[], header: boolean) => {
      const bold = (i: number) => header || !!cols[i].bold;
      const h = rowHeight(cells, bold);
      const y = this.doc.y;
      if (header) this.doc.rect(this.left, y, this.width, h).fillColor(PANEL).fill();
      let x = this.left;
      cells.forEach((c, i) => {
        this.font(bold(i), size, header ? MUTED : INK);
        this.doc.text(c || ' ', x + pad, y + pad, { ...PLAIN, width: widths[i] - pad * 2, lineGap: 1.5 });
        x += widths[i];
      });
      this.doc.moveTo(this.left, y + h).lineTo(this.left + this.width, y + h).lineWidth(0.5).strokeColor(LINE).stroke();
      this.doc.y = y + h;
    };
    const header = cols.map((c) => c.title);
    const hh = rowHeight(header, () => true);
    this.ensure(hh + rowHeight(rows[0] ?? header, () => false));
    drawRow(header, true);
    for (const r of rows) {
      const h = rowHeight(r, (i) => !!cols[i].bold);
      if (this.doc.y + h > this.bottom) {
        this.doc.addPage();
        drawRow(header, true);
      }
      drawRow(r, false);
    }
    this.doc.y += 6;
  }
  /** Label: value pairs, two to a row, so the whole brief sits on the first page. */
  static PAIR_COLS = [
    { title: 'Field', width: 1, bold: true },
    { title: 'Value', width: 1.9 },
    { title: 'Field', width: 1, bold: true },
    { title: 'Value', width: 1.9 },
  ];
  static pairRows(rows: { label: string; value: string }[]) {
    const out: string[][] = [];
    for (let i = 0; i < rows.length; i += 2) out.push([rows[i].label, rows[i].value, rows[i + 1]?.label ?? '', rows[i + 1]?.value ?? '']);
    return out;
  }
  pairs(rows: { label: string; value: string }[]) {
    this.table(Layout.PAIR_COLS, Layout.pairRows(rows), 8.5, 3.5);
  }
}

function partnerLines(c: PartnerCard, appUrl: string) {
  const stats = [`On time ${c.onTimePct}%`, `Rating ${c.rating}`, `Replies in ${c.responseText}`];
  if (c.capacityText) stats.push(c.capacityText);
  stats.push(`${c.priceBand} per ${c.pricePer}`);
  if (c.timingText) stats.push(c.timingText[0].toUpperCase() + c.timingText.slice(1));
  return {
    title: `${c.name}${c.units != null ? `  ·  ${c.units} truck${c.units === 1 ? '' : 's'} allocated` : ''}`,
    meta: `${c.categoryLabel} · ${c.city}, ${c.country} · Contact: ${c.contact}`,
    // On a line of its own, so the link never wraps after "https://".
    via: `Contact through One Shipment: ${appUrl}`,
    stats: stats.join('  ·  '),
    caps: `Capabilities: ${c.capabilities.join(', ')}${c.badges.length ? `   Badges: ${c.badges.join(', ')}` : ''}`,
    why: `Score ${c.score} / 100 · Why: ${c.why}`,
  };
}

function card(L: Layout, c: PartnerCard, appUrl: string, kind: 'Recommended' | 'Alternate') {
  const d = L.doc;
  const pad = 7;
  const inner = L.width - pad * 2;
  const p = partnerLines(c, appUrl);
  const parts: { t: string; bold: boolean; size: number; color: string }[] = [
    { t: p.title, bold: true, size: 10.5, color: INK },
    { t: `${kind} · ${DEMO_LABEL}`, bold: false, size: 8, color: MUTED },
    { t: p.meta, bold: false, size: 8.5, color: MUTED },
    { t: p.via, bold: false, size: 8.5, color: ACCENT },
    { t: p.stats, bold: false, size: 9, color: INK },
    { t: p.caps, bold: false, size: 8.5, color: INK },
    { t: p.why, bold: false, size: 8.5, color: INK },
  ];
  const h = parts.reduce((a, x) => a + L.height(x.t, x.bold, x.size, inner) + 2, 0) + pad * 2;
  L.ensure(h + 6);
  const y0 = d.y;
  d.roundedRect(L.left, y0, L.width, h, 5).lineWidth(0.7).strokeColor(kind === 'Recommended' ? ACCENT : LINE).stroke();
  d.y = y0 + pad;
  for (const x of parts) {
    L.font(x.bold, x.size, x.color);
    d.text(x.t, L.left + pad, d.y, { ...PLAIN, width: inner, lineGap: 1.5 });
    d.y += 2;
  }
  d.y = y0 + h + 6;
}

function stageSection(L: Layout, s: StageSection, appUrl: string) {
  L.h2(`${s.n}. ${s.name} · ${s.label}`, s.leg);
  if (!s.covered) {
    L.text('No partner in the demo network covers this leg yet, so nothing is recommended for it. Ask through One Shipment to source one.', { gap: 6 });
    return;
  }
  if (s.rag) L.chip(`Stage status: ${RAG_WORD[s.rag]}${s.licenceFlag ? ` · ${LICENCE_FLAG}` : ''}`, RAG_COLOR[s.rag]);
  if (s.allocationText) L.text(`Allocation: ${s.allocationText}.`, { bold: true, gap: 4 });
  // A heading keeps roughly one partner card under it.
  L.h3(s.recommended.length > 1 ? `Recommended (${s.recommended.length})` : 'Recommended', 120);
  for (const c of s.recommended) card(L, c, appUrl, 'Recommended');
  L.h3(s.alternates.length ? `Alternates (${s.alternates.length})` : 'Alternates', s.alternates.length ? 120 : 20);
  if (s.alternates.length) for (const c of s.alternates) card(L, c, appUrl, 'Alternate');
  else L.text('No other partner in the demo network matches this stage.', { color: MUTED });
  L.h3('What to share, and what is withheld', 60);
  L.bullets(s.shared.map((x) => `${x.label}: ${x.value}`));
  if (s.withheld.length) L.text(`Not shared with this party: ${s.withheld.join('; ')}.`, { color: MUTED, gap: 4 });
  const docCols = [
    { title: 'Document', width: 2.2, bold: true },
    { title: 'Authority', width: 1.6 },
    { title: 'Status', width: 1.4 },
    { title: 'Who provides it', width: 1.3 },
  ];
  const docRows = s.documents.map((d) => [`${d.title}${d.blocking ? ' (blocking)' : ''}`, d.authority, d.status, d.owner]);
  L.h3('Documents to have ready', docRows.length ? L.tableStart(docCols, docRows) : 20);
  if (docRows.length) L.table(docCols, docRows);
  else L.text('Nothing extra for this stage beyond the documents in the earlier stages.', { color: MUTED });
  if (s.cost) L.text(`Indicative cost: ${s.cost.low} – ${s.cost.high}, priced ${s.cost.basis}.`, { gap: 4 });
}

export function generatedLabel(at: Date): string {
  return `${at.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export async function renderPdf(m: ReportModel, opts: { generatedAt: Date }): Promise<Uint8Array> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 54, bottom: 62, left: 46, right: 46 },
    bufferPages: true,
    compress: true,
    info: {
      Title: `One Shipment report ${m.ref}`,
      Author: 'One Shipment',
      Subject: 'Partners, contacts, documents and compliance (demo network)',
      Creator: 'One Shipment WhatsApp bot',
      Producer: 'One Shipment',
      CreationDate: opts.generatedAt,
      ModDate: opts.generatedAt,
    },
  });
  doc.registerFont('Body', FONT_FILES.regular);
  doc.registerFont('Bold', FONT_FILES.bold);
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<void>((resolve, reject) => {
    doc.on('end', () => resolve());
    doc.on('error', reject);
  });

  const L = new Layout(doc);

  /* Page 1: summary ------------------------------------------------------------------- */
  L.h1(`Shipment report · ${m.ref}`);
  L.text('Who to contact at each stage of this export, the documents to have ready, and the compliance items that gate dispatch.', { color: MUTED, gap: 8 });
  L.h3('Your message, as received');
  L.text(`“${m.query}”`, { gap: 6 });
  L.h3('The brief, as understood', L.tableStart(Layout.PAIR_COLS, Layout.pairRows(m.brief), 8.5, 3.5));
  L.pairs(m.brief);
  L.h3('Assumptions');
  if (m.notes.length) L.bullets(m.notes);
  else L.text('None: everything above was in your message or your answers.', { color: MUTED });
  L.text(`Units: ${m.units}.`, { gap: 4 });
  L.h3('Route');
  L.bullets(m.route.length ? m.route.map((r, i) => `${i + 1}. ${r.mode === 'Storage' ? `Storage: ${r.from}, ${r.to}` : `${r.from} → ${r.to} · ${r.mode}`}`) : ['Not enough places to draw a route.']);
  L.h3('Compliance status');
  L.chip(`${RAG_WORD[m.compliance.rag]} · ${m.compliance.blockers.length} blocking item${m.compliance.blockers.length === 1 ? '' : 's'}`, RAG_COLOR[m.compliance.rag]);
  L.text(m.compliance.canBook ? 'Nothing blocks booking on the rules checked.' : `Booking and dispatch wait until the blocking items clear. Requests for quotes can still go out, marked “${LICENCE_FLAG}” where a licence is pending.`, { gap: 2 });
  L.text(GUIDANCE_LABEL + '.', { color: MUTED, size: 8.5, gap: 6 });
  const glanceCols = [
    { title: '#', width: 0.25 },
    { title: 'Stage', width: 2.2, bold: true },
    { title: 'Recommended partner(s)', width: 2.9 },
    { title: 'Indicative cost', width: 1.55 },
  ];
  const glanceRows = m.stages.map((s) => [
    String(s.n),
    `${s.name} · ${s.label}\n${s.leg}`,
    s.covered ? s.recommended.map((c) => `${c.name}${c.units != null ? ` (${c.units})` : ''}`).join(', ') : 'No partner in the demo network yet',
    s.cost ? `${s.cost.low} – ${s.cost.high}` : '–',
  ]);
  L.h3('Stages at a glance', L.tableStart(glanceCols, glanceRows, 8.5, 3.5));
  L.table(glanceCols, glanceRows, 8.5, 3.5);

  /* One section per stage --------------------------------------------------------------- */
  L.h1('Stage by stage', 300);
  L.text(`Partners are picked exactly as the One Shipment Autopilot picks them for this brief. Contact fields are roles at fictional demo companies: no names, phone numbers or emails. Contact every partner through One Shipment: ${m.appUrl}`, { color: MUTED, gap: 4 });
  for (const s of m.stages) stageSection(L, s, m.appUrl);

  /* Compliance ------------------------------------------------------------------------- */
  L.h1('Compliance', 300);
  L.chip(GUIDANCE_LABEL, MUTED);
  L.text('Every rule that applies to this shipment, where it stands, who provides it, and the next action. Registrations count as missing until they are on file in your One Shipment profile; a licence stays pending until the document itself is uploaded. Stage status in the sections above is the Autopilot’s rating for each request, which assumes your registrations are on file.', { gap: 6 });
  L.table(
    [
      { title: 'Rule', width: 2, bold: true },
      { title: 'Authority', width: 1.4 },
      { title: 'Status', width: 1.2 },
      { title: 'Owner', width: 1.1 },
      { title: 'Next action', width: 2.6 },
    ],
    m.compliance.rows.map((r) => [`${r.title}${r.blocking ? '\nBlocking' : ''}${r.verify ? '\nConfirm with your broker' : ''}`, r.authority, `${r.status}\n${r.display}`, r.owner, r.next]),
    8,
  );

  /* Sequence ---------------------------------------------------------------------------- */
  L.h2('Sequence', 'Who to contact first, then next.');
  for (const st of m.sequence) {
    L.text(`${st.n}. ${st.title}`, { bold: true, gap: 1 });
    L.text(st.detail, { x: L.left + 14, width: L.width - 14, gap: st.after ? 1 : 5 });
    if (st.after) L.text(`After: ${st.after}`, { x: L.left + 14, width: L.width - 14, color: MUTED, size: 8.5, gap: 5 });
  }

  /* Indicative costs --------------------------------------------------------------------- */
  const costCols = [
    { title: 'Stage', width: 1.6, bold: true },
    { title: 'Low', width: 1 },
    { title: 'High', width: 1 },
    { title: 'Basis', width: 2.6 },
  ];
  const costRows = m.stages.filter((s) => s.cost).map((s) => [`${s.n}. ${s.name}`, s.cost!.low, s.cost!.high, s.cost!.basis]);
  L.h2('Indicative costs', 'Indicative demo price bands in each provider’s currency, from the demo network. Not quotes.', L.tableHeight(costCols, costRows) + 50);
  L.table(costCols, costRows);

  /* Footer on every page ------------------------------------------------------------------ */
  const range = doc.bufferedPageRange();
  const footer = `${m.ref} · Generated ${generatedLabel(opts.generatedAt)} · ${DEMO_FOOTER} · ${GUIDANCE_LABEL}`;
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 44;
    doc.moveTo(L.left, y - 6).lineTo(L.left + L.width, y - 6).lineWidth(0.5).strokeColor(LINE).stroke();
    doc.font('Body').fontSize(7.5).fillColor(MUTED);
    doc.text(footer, L.left, y, { ...PLAIN, width: L.width - 60, lineGap: 1 });
    doc.text(`Page ${i - range.start + 1} of ${range.count}`, L.left + L.width - 60, y, { ...PLAIN, width: 60, align: 'right' });
    doc.page.margins.bottom = bottom;
  }

  doc.end();
  await done;
  return new Uint8Array(Buffer.concat(chunks));
}
