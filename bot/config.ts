/**
 * Configuration, read once from the environment (and .env, loaded by main.ts).
 *
 * No key is ever written here or logged: the values below are read from process.env
 * and only `hasWhatsApp` / `hasClaude`-style booleans leave this module in logs.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The Graph API version for every WhatsApp Cloud API call. Change it here, or with WHATSAPP_API_VERSION. */
export const GRAPH_API_VERSION = 'v23.0';

export const BOT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_DIR = path.resolve(BOT_DIR, '..');

export interface WhatsAppConfig {
  token: string;
  phoneNumberId: string;
  verifyToken: string;
  appSecret: string;
  apiVersion: string;
}

export type TransportName = 'cloud' | 'mock' | 'baileys';

export interface BotConfig {
  transport: TransportName;
  port: number;
  /** Where users reach the partners: shown in every reply and report. */
  appUrl: string;
  production: boolean;
  whatsapp: WhatsAppConfig | null;
  /** Claude is optional: off, the bot uses the rules-only parser. */
  claude: boolean;
  /** Mock transport output (transcript and PDFs). */
  outDir: string;
  /** Baileys only: the numbers (country code + number, digits) the bot may answer, or "anyone" (BOT_ALLOWED_SENDERS=*). Empty refuses to start. */
  allowedSenders: string[] | 'anyone';
  /** Baileys only: the linked-device session. Anyone holding this folder can use the WhatsApp account. */
  baileysAuthDir: string;
}

/** "+91 98000 00001, 919800000002" → ["919800000001", "919800000002"]. Spaces and + are fine; separate numbers with commas. */
/** BOT_ALLOWED_SENDERS=* (or "anyone"): answer anyone who writes to the account directly. */
export function readAllowedSenders(raw: string | undefined): string[] | 'anyone' {
  return (raw ?? '').split(/[,;\n]+/).some((s) => /^\s*(\*|anyone)\s*$/i.test(s)) ? 'anyone' : parseAllowedSenders(raw);
}

export function parseAllowedSenders(raw: string | undefined): string[] {
  return [...new Set((raw ?? '').split(/[,;\n]+/).map((s) => s.replace(/\D/g, '')).filter((s) => s.length >= 8 && s.length <= 15))];
}

export const WHATSAPP_KEYS = ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET'] as const;

export function missingWhatsAppKeys(env: NodeJS.ProcessEnv = process.env): string[] {
  return WHATSAPP_KEYS.filter((k) => !env[k]);
}

export function readConfig(env: NodeJS.ProcessEnv = process.env, want: TransportName = 'mock'): BotConfig {
  const missing = missingWhatsAppKeys(env);
  const whatsapp: WhatsAppConfig | null = missing.length
    ? null
    : {
        token: env.WHATSAPP_TOKEN!,
        phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID!,
        verifyToken: env.WHATSAPP_VERIFY_TOKEN!,
        appSecret: env.WHATSAPP_APP_SECRET!,
        apiVersion: env.WHATSAPP_API_VERSION || GRAPH_API_VERSION,
      };
  return {
    // Without the WhatsApp values the Cloud API bot runs on the mock transport. Baileys needs no Meta values.
    transport: want === 'baileys' ? 'baileys' : want === 'cloud' && whatsapp ? 'cloud' : 'mock',
    port: Number(env.BOT_PORT) || 8787,
    appUrl: (env.APP_URL || 'http://localhost:5173').replace(/\/+$/, ''),
    production: env.NODE_ENV === 'production',
    whatsapp,
    claude: env.BOT_CLAUDE !== 'off',
    outDir: env.BOT_OUT_DIR || path.join(BOT_DIR, 'out'),
    allowedSenders: readAllowedSenders(env.BOT_ALLOWED_SENDERS),
    baileysAuthDir: env.BAILEYS_AUTH_DIR || path.join(BOT_DIR, '.baileys-auth'),
  };
}
