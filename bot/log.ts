/**
 * Logging with the privacy rules built in: phone numbers show their last four digits
 * only, and message bodies are never logged in production. A logging failure (a
 * console that cannot print a character, a closed pipe) never takes a job down.
 */

export function mask(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 4 ? `••••${digits.slice(-4)}` : '••••';
}

type Fields = Record<string, string | number | boolean | null | undefined>;

export interface Logger {
  info(event: string, fields?: Fields): void;
  warn(event: string, fields?: Fields): void;
  error(event: string, fields?: Fields): void;
  /** A message body: printed in development only. */
  body(label: string, text: string): void;
}

export function createLogger(opts: { production: boolean; quiet?: boolean } = { production: false }): Logger {
  const write = (level: string, event: string, fields: Fields = {}) => {
    if (opts.quiet) return;
    try {
      const extra = Object.entries(fields)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => `${k}=${v}`)
        .join(' ');
      const line = `${new Date().toISOString()} ${level} ${event}${extra ? ` ${extra}` : ''}`;
      (level === 'error' ? console.error : console.log)(line);
    } catch {
      /* never let a log line kill a job */
    }
  };
  return {
    info: (e, f) => write('info', e, f),
    warn: (e, f) => write('warn', e, f),
    error: (e, f) => write('error', e, f),
    body: (label, text) => {
      if (opts.production || opts.quiet) return;
      try {
        console.log(`${label} ${text}`);
      } catch {
        /* as above */
      }
    },
  };
}

export const silentLogger: Logger = createLogger({ production: true, quiet: true });
