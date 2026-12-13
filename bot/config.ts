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

export interface BotConfig {
  transport: 'cloud' | 'mock';
  port: number;
  /** Where users reach the partners: shown in every reply and report. */
  appUrl: string;
  production: boolean;
  whatsapp: WhatsAppConfig | null;
  /** Claude is optional: off, the bot uses the rules-only parser. */
  claude: boolean;
  /** Mock transport output (transcript and PDFs). */
  outDir: string;
}

export const WHATSAPP_KEYS = ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET'] as const;

export function missingWhatsAppKeys(env: NodeJS.ProcessEnv = process.env): string[] {
  return WHATSAPP_KEYS.filter((k) => !env[k]);
}

export function readConfig(env: NodeJS.ProcessEnv = process.env, want: 'cloud' | 'mock' = 'mock'): BotConfig {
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
    // Without the WhatsApp values the bot runs on the mock transport.
    transport: want === 'cloud' && whatsapp ? 'cloud' : 'mock',
    port: Number(env.BOT_PORT) || 8787,
    appUrl: (env.APP_URL || 'http://localhost:5173').replace(/\/+$/, ''),
    production: env.NODE_ENV === 'production',
    whatsapp,
    claude: env.BOT_CLAUDE !== 'off',
    outDir: env.BOT_OUT_DIR || path.join(BOT_DIR, 'out'),
  };
}
