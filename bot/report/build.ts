/**
 * From a finished brief to everything the sender receives: the stage-by-stage messages
 * and the PDF. The recommendation is buildScript(intent, answers).requests, the same
 * call the Autopilot makes for the same brief.
 */
import { evaluate } from '../../src/autopilot/compliance/engine';
import { buildScript, type Script } from '../../src/autopilot/script';
import { hashSeed } from '../../src/autopilot/transport';
import type { Answers, ShipmentIntent } from '../../src/autopilot/types';
import { intentOf, type Brief } from '../brief';
import type { Reply } from '../types';
import { renderMessages } from './message';
import { buildReportModel, type ReportModel } from './model';
import { renderPdf } from './pdf';

/** A short reference, the same for the same brief: "OS-4821". */
export function refFor(intent: ShipmentIntent, answers: Answers): string {
  const key = JSON.stringify({ ...intent, notes: [] }) + JSON.stringify(answers);
  return `OS-${1000 + (hashSeed(key) % 9000)}`;
}

export interface BuiltReport {
  ref: string;
  intent: ShipmentIntent;
  script: Script;
  model: ReportModel;
  messages: string[];
  pdf: Uint8Array;
}

export function reportModelFor(brief: Brief, appUrl: string): { ref: string; intent: ShipmentIntent; script: Script; model: ReportModel } {
  const intent = intentOf(brief);
  const script = buildScript(intent, brief.answers);
  const ref = refFor(intent, brief.answers);
  const model = buildReportModel({ ref, query: brief.raw, script, compliance: evaluate(intent, brief.answers), answers: brief.answers, appUrl });
  return { ref, intent, script, model };
}

export async function buildReport(brief: Brief, opts: { appUrl: string; generatedAt: Date }): Promise<BuiltReport> {
  const { ref, intent, script, model } = reportModelFor(brief, opts.appUrl);
  return { ref, intent, script, model, messages: renderMessages(model), pdf: await renderPdf(model, { generatedAt: opts.generatedAt }) };
}

export function documentReply(ref: string, pdf: Uint8Array): Reply {
  return { type: 'document', filename: `OneShipment-${ref}.pdf`, caption: `Full report: partners, contacts, documents and compliance for ${ref}`, mime: 'application/pdf', bytes: pdf };
}
