import type { Env } from "./env";
import { HttpError } from "./util";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Server-side validation of a Turnstile token. Throws 403 on failure. */
export async function verifyTurnstile(env: Env, token: unknown, ip: string, expectedHost: string): Promise<void> {
  if (typeof token !== "string" || !token || token.length > 2048) {
    throw new HttpError(403, "turnstile_required", "请先完成人机验证");
  }
  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET_KEY ?? "");
  body.append("response", token);
  if (ip && ip !== "0.0.0.0") body.append("remoteip", ip);
  body.append("idempotency_key", crypto.randomUUID());

  let data: { success?: boolean; hostname?: string; "error-codes"?: string[] };
  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body });
    data = await res.json();
  } catch (e) {
    console.error("turnstile siteverify failed", e);
    throw new HttpError(502, "turnstile_unavailable", "人机验证服务暂时不可用，请稍后重试");
  }
  if (!data.success) {
    throw new HttpError(403, "turnstile_failed", "人机验证未通过，请重试", { codes: data["error-codes"] ?? [] });
  }
  // Hostname check (skipped for Cloudflare's test keys, which report "example.com").
  if (data.hostname && data.hostname !== expectedHost && data.hostname !== "example.com") {
    throw new HttpError(403, "turnstile_failed", "人机验证域名不匹配");
  }
}
