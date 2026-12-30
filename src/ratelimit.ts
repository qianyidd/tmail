import type { Env } from "./env";
import { HttpError, now } from "./util";

/**
 * Two layers of per-IP rate limiting:
 *
 * - `limitD1`  : strict, shared across all isolates (fixed window stored in D1).
 *                Used for sensitive / write actions: admin login, address generation,
 *                Turnstile verification, clearing a mailbox, admin writes.
 * - `limitMem` : best-effort, per-isolate in-memory window. Used for high-frequency
 *                read endpoints (inbox polling) so polling does not turn into a D1 write
 *                on every request. Combine with a Cloudflare WAF rate-limiting rule if you
 *                need a hard global cap on reads.
 */

export interface RateRule {
  bucket: string;
  limit: number;
  windowSec: number;
}

export const RULES = {
  login: { bucket: "login", limit: 5, windowSec: 15 * 60 }, // failed attempts per IP (/64 for IPv6)
  generate: { bucket: "gen", limit: 30, windowSec: 10 * 60 },
  turnstile: { bucket: "ts", limit: 20, windowSec: 10 * 60 },
  clear: { bucket: "clear", limit: 30, windowSec: 10 * 60 },
  admin: { bucket: "admin", limit: 120, windowSec: 60 },
  read: { bucket: "read", limit: 120, windowSec: 60 },
  html: { bucket: "html", limit: 60, windowSec: 60 },
} satisfies Record<string, RateRule>;

/** IPv6 clients usually own a whole /64, so bucket them by prefix to stop address rotation. */
export function ipBucket(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const full = ip.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
  return full.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

async function bump(env: Env, key: string, windowSec: number): Promise<{ count: number; resetAt: number }> {
  const t = now();
  const reset = t + windowSec * 1000;
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, count, reset_at) VALUES (?1, 1, ?2)
     ON CONFLICT(key) DO UPDATE SET
       count    = CASE WHEN rate_limits.reset_at <= ?3 THEN 1 ELSE rate_limits.count + 1 END,
       reset_at = CASE WHEN rate_limits.reset_at <= ?3 THEN ?2 ELSE rate_limits.reset_at END
     RETURNING count, reset_at`,
  )
    .bind(key, reset, t)
    .first<{ count: number; reset_at: number }>();
  return { count: row?.count ?? 1, resetAt: row?.reset_at ?? reset };
}

function tooMany(resetAt: number): HttpError {
  const retryAfter = Math.max(1, Math.ceil((resetAt - now()) / 1000));
  return new HttpError(429, "rate_limited", `请求过于频繁，请 ${retryAfter} 秒后再试`, { retryAfter });
}

/** Increment and throw 429 when over the limit. */
export async function limitD1(env: Env, rule: RateRule, ip: string): Promise<void> {
  const { count, resetAt } = await bump(env, `${rule.bucket}:${ipBucket(ip)}`, rule.windowSec);
  if (count > rule.limit) throw tooMany(resetAt);
}

/** Check without incrementing (used for login: only failures are counted). */
export async function peekD1(env: Env, rule: RateRule, ip: string): Promise<void> {
  const row = await env.DB.prepare("SELECT count, reset_at FROM rate_limits WHERE key = ?1")
    .bind(`${rule.bucket}:${ipBucket(ip)}`)
    .first<{ count: number; reset_at: number }>();
  if (row && row.reset_at > now() && row.count >= rule.limit) throw tooMany(row.reset_at);
}

export async function hitD1(env: Env, rule: RateRule, ip: string): Promise<void> {
  await bump(env, `${rule.bucket}:${ipBucket(ip)}`, rule.windowSec);
}

export async function clearD1(env: Env, rule: RateRule, ip: string): Promise<void> {
  await env.DB.prepare("DELETE FROM rate_limits WHERE key = ?1").bind(`${rule.bucket}:${ipBucket(ip)}`).run();
}

// ---- in-memory (per isolate) ----
const mem = new Map<string, { count: number; resetAt: number }>();

export function limitMem(rule: RateRule, ip: string): void {
  const t = now();
  if (mem.size > 10_000) {
    for (const [k, v] of mem) if (v.resetAt <= t) mem.delete(k);
    if (mem.size > 10_000) mem.clear();
  }
  const key = `${rule.bucket}:${ipBucket(ip)}`;
  const cur = mem.get(key);
  if (!cur || cur.resetAt <= t) {
    mem.set(key, { count: 1, resetAt: t + rule.windowSec * 1000 });
    return;
  }
  cur.count++;
  if (cur.count > rule.limit) throw tooMany(cur.resetAt);
}
