/**
 * Worker bindings & secrets.
 * The ONLY binding is D1 (`DB`). Everything else is a secret / plain var.
 */
export interface Env {
  DB: D1Database;
  /** secret: admin password for /admin */
  ADMIN_PASSWORD?: string;
  /** secret: HMAC key for session / human-verification cookies (>= 32 chars) */
  SESSION_SECRET?: string;
  /** secret: Cloudflare Turnstile secret key (never stored in D1, never echoed) */
  TURNSTILE_SECRET_KEY?: string;
}
