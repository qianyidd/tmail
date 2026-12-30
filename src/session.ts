import type { Env } from "./env";
import { HttpError, hmac, parseCookies, randomId, safeEqual, serializeCookie, sha256, toHex, now } from "./util";

export const ADMIN_COOKIE = "__Host-tm_admin";
export const HUMAN_COOKIE = "__Host-tm_human";
export const ADMIN_TTL_SEC = 12 * 60 * 60; // 12h
export const HUMAN_TTL_SEC = 30 * 60; // 30min (Turnstile pass is remembered this long)

export function configErrors(env: Env): string[] {
  const errs: string[] = [];
  if (!env.ADMIN_PASSWORD) errs.push("未设置 ADMIN_PASSWORD（wrangler secret put ADMIN_PASSWORD）");
  else if (env.ADMIN_PASSWORD.length < 8) errs.push("ADMIN_PASSWORD 太短，至少 8 位");
  if (!env.SESSION_SECRET) errs.push("未设置 SESSION_SECRET（wrangler secret put SESSION_SECRET）");
  else if (env.SESSION_SECRET.length < 32) errs.push("SESSION_SECRET 太短，至少 32 位随机字符");
  return errs;
}

function requireSecret(env: Env): string {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    throw new HttpError(503, "not_configured", "服务端未正确配置 SESSION_SECRET");
  }
  return env.SESSION_SECRET;
}

/**
 * Token format:  <purpose-free payload>.<sig>
 *   payload = <expiresAtMs>.<nonce>
 *   sig     = HMAC(SESSION_SECRET, purpose | binding | payload)
 * For admin sessions, `binding` is a hash of ADMIN_PASSWORD, so rotating the password
 * invalidates every existing session.
 */
async function sign(secret: string, purpose: string, binding: string, ttlSec: number): Promise<string> {
  const payload = `${now() + ttlSec * 1000}.${randomId(12)}`;
  const sig = await hmac(secret, `${purpose}|${binding}|${payload}`);
  return `${payload}.${sig}`;
}

async function verify(secret: string, purpose: string, binding: string, token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [exp, nonce, sig] = parts;
  const expN = Number(exp);
  if (!Number.isFinite(expN) || expN < now()) return false;
  const expect = await hmac(secret, `${purpose}|${binding}|${exp}.${nonce}`);
  return safeEqual(expect, sig);
}

async function passwordBinding(env: Env): Promise<string> {
  return toHex(await sha256(`pw:${env.ADMIN_PASSWORD ?? ""}`)).slice(0, 32);
}

// ---------- admin ----------

export async function checkPassword(env: Env, input: unknown): Promise<boolean> {
  if (!env.ADMIN_PASSWORD || typeof input !== "string" || input.length > 512) return false;
  return safeEqual(input, env.ADMIN_PASSWORD);
}

export async function createAdminCookie(env: Env): Promise<string> {
  const secret = requireSecret(env);
  const token = await sign(secret, "admin", await passwordBinding(env), ADMIN_TTL_SEC);
  return serializeCookie(ADMIN_COOKIE, token, { maxAge: ADMIN_TTL_SEC, sameSite: "Strict" });
}

export function clearAdminCookie(): string {
  return serializeCookie(ADMIN_COOKIE, "", { maxAge: 0, sameSite: "Strict" });
}

export async function isAdmin(env: Env, req: Request): Promise<boolean> {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32 || !env.ADMIN_PASSWORD) return false;
  const token = parseCookies(req)[ADMIN_COOKIE];
  return verify(env.SESSION_SECRET, "admin", await passwordBinding(env), token);
}

export async function requireAdmin(env: Env, req: Request): Promise<void> {
  if (!(await isAdmin(env, req))) throw new HttpError(401, "unauthorized", "未登录或会话已过期");
}

// ---------- human (Turnstile pass) ----------

export async function createHumanCookie(env: Env): Promise<string> {
  const secret = requireSecret(env);
  const token = await sign(secret, "human", "", HUMAN_TTL_SEC);
  // Lax so it survives normal top-level navigation; it only gates address generation.
  return serializeCookie(HUMAN_COOKIE, token, { maxAge: HUMAN_TTL_SEC, sameSite: "Lax" });
}

export async function hasHumanPass(env: Env, req: Request): Promise<boolean> {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) return false;
  return verify(env.SESSION_SECRET, "human", "", parseCookies(req)[HUMAN_COOKIE]);
}

/** Remaining validity of the human pass in ms (0 if none) — used only for UI hints. */
export function humanPassExpiry(req: Request): number {
  const t = parseCookies(req)[HUMAN_COOKIE];
  const exp = t ? Number(t.split(".")[0]) : 0;
  return Number.isFinite(exp) ? exp : 0;
}
