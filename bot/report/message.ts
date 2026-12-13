/**
 * The report model as WhatsApp messages: *bold*, _italic_, short lines, no tables.
 * One block per stage, in the order the stages happen. When the whole plan runs past
 * WhatsApp's 4,096 characters it is split into several messages, only between blocks.
 */
import { LIMITS } from '../types';
import { DEMO_LABEL, LICENCE_FLAG, type PartnerCard, type ReportModel, type StageSection } from './model';

export const CLOSING = 'Full report attached. Partners are from the demo network (fictional). Compliance is guidance only; confirm with your licensed customs broker.';

const per = (c: PartnerCard) => (c.pricePer === 'tonne-month' ? 'tonne a month' : c.pricePer);

function stats(c: PartnerCard): string {
  const parts: string[] = [];
  if (c.units != null) parts.push(`${c.units} truck${c.units === 1 ? '' : 's'}`);
  else if (c.capacityText) parts.push(c.capacityText);
  parts.push(`${c.onTimePct}% on time`, `replies in ${c.responseText}`);
  if (c.timingText) parts.push(c.timingText);
  parts.push(`est. ${c.priceBand} per ${per(c)}`);
  return parts.join(' · ');
}

const labelList = (xs: string[]) => xs.map((x) => x.toLowerCase()).join(', ');

export function stageBlock(s: StageSection, appUrl: string): string {
  const lines = [`*${s.n}. ${s.name} · ${s.label}* (${s.leg})`];
  if (!s.covered) {
    lines.push('No partner in the demo network covers this leg yet, so nothing is recommended for it.');
    lines.push(`Ask through One Shipment: ${appUrl}`);
    return lines.join('\n');
  }
  const [lead, ...rest] = s.recommended;
  lines.push(`Contact *${lead.name}*, ${lead.contact}, ${lead.city}`);
  lines.push(`_${DEMO_LABEL}_`);
  lines.push(stats(lead));
  lines.push(`Why: ${lead.why}`);
  if (rest.length) {
    const verb = rest.some((c) => c.units != null) ? 'Also book' : 'Also ask';
    lines.push(`${verb}: ${rest.map((c) => `*${c.name}*${c.units != null ? ` (${c.units} trucks)` : ''}, ${c.contact}, ${c.city}`).join('; ')}`);
  }
  if (s.alternates.length) lines.push(`Also good: ${s.alternates.map((c) => c.name).join(', ')}`);
  const share = s.shared.map((x) => x.label);
  lines.push(`Share: ${labelList(share)}.${s.withheld.length ? ` Not shared: ${labelList(s.withheld)}` : ''}`);
  if (s.licenceFlag) lines.push(`⚠ ${LICENCE_FLAG}`);
  lines.push(`Contact through One Shipment: ${appUrl}`);
  return lines.join('\n');
}

export function headerBlock(m: ReportModel): string {
  const lines = [`*Your shipment plan* · ${m.ref}`, m.headline];
  for (const n of m.notes.slice(0, 4)) lines.push(`_${n}_`);
  if (m.compliance.blockers.length) {
    lines.push('⚠ *Before anyone moves:*');
    for (const b of m.compliance.blockers) lines.push(`• ${b.title} (${b.authority}): ${b.display.toLowerCase()}`);
  } else lines.push('Compliance: nothing blocking on the rules we check.');
  return lines.join('\n');
}

export function footerBlock(m: ReportModel): string {
  return [`*Next steps:* ${m.nextSteps}`, CLOSING].join('\n');
}

/** Join blocks into messages of at most `limit` characters, breaking only between blocks. */
export function splitBlocks(blocks: string[], limit: number = LIMITS.textChars): string[] {
  const out: string[] = [];
  let cur = '';
  const flush = () => {
    if (cur) out.push(cur);
    cur = '';
  };
  for (const block of blocks) {
    if (block.length > limit) {
      // Only a pathological block is longer than a whole message: then, and only then, break it at lines.
      flush();
      let part = '';
      for (const line of block.split('\n')) {
        const next = part ? `${part}\n${line}` : line;
        if (next.length > limit) {
          if (part) out.push(part);
          part = line.slice(0, limit);
        } else part = next;
      }
      if (part) out.push(part);
      continue;
    }
    const next = cur ? `${cur}\n\n${block}` : block;
    if (next.length > limit) {
      flush();
      cur = block;
    } else cur = next;
  }
  flush();
  return out;
}

export function renderMessages(m: ReportModel, limit: number = LIMITS.textChars): string[] {
  return splitBlocks([headerBlock(m), ...m.stages.map((s) => stageBlock(s, m.appUrl)), footerBlock(m)], limit);
}

/** "more options for <stage>": every other matching partner, best first. */
export function renderMoreOptions(m: ReportModel, s: StageSection, cards: PartnerCard[]): string[] {
  if (!cards.length) return [`*${s.name} · ${s.label}* (${s.leg})\nThat is everyone in the demo network for this stage: no other partner matches it.`];
  const blocks = [`*More options · ${s.name} · ${s.label}* (${s.leg})\nRanked the same way as the plan for ${m.ref}. _${DEMO_LABEL}._`];
  cards.forEach((c, i) => blocks.push([`${i + 1}. *${c.name}*, ${c.contact}, ${c.city}`, stats(c), `Why: ${c.why}`].join('\n')));
  blocks.push(`Contact through One Shipment: ${m.appUrl}`);
  return splitBlocks(blocks);
}
