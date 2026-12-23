import type { ConfigService } from '@nestjs/config';
import { createObserveModule, type ObserveOptions } from '@nestjs/observe';
import type { Env } from './config/env';

// NestJS Observe: traces, errors and metrics per request and job. One call, shared by AppModule (the
// module) and main.ts (the instrument).
export const { ObserveModule, ObserveInstrument } = createObserveModule();

/**
 * Observe records and sends only once the project is linked: `npx @nestjs/observe link` writes both
 * keys to .env, and production gets its own pair from the secrets manager. Off, it sends nothing, and
 * still stamps each request's id on its log lines.
 */
export function observeOptions(
  config: ConfigService<Env, true>,
): ObserveOptions {
  const appKey = config.get('OBSERVE_APP_KEY', { infer: true });
  const appSecret = config.get('OBSERVE_APP_SECRET', { infer: true });
  return {
    enabled: Boolean(appKey && appSecret),
    appKey,
    appSecret,
    serviceId: 'bookstore-api',
    // The platform's probes stay out of the traces.
    http: { ignore: [/^\/health\//] },
  };
}
