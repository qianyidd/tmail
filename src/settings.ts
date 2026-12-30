import type { Env } from "./env";
import { HttpError, clampInt, now } from "./util";

export interface Settings {
  siteName: string;
  siteSubtitle: string;
  turnstileEnabled: boolean;
  turnstileSiteKey: string;
  customPrefixEnabled: boolean;
  retentionHours: number;
  maxPerAddress: number;
  maxMessageKB: number;
  bgOpacity: number; // 0-100
  bgVersion: string; // empty => no custom background
}

export const DEFAULTS: Settings = {
  siteName: "TMail",
  siteSubtitle: "临时邮箱 · 只收不发 · 到期自动销毁",
  turnstileEnabled: false,
  turnstileSiteKey: "",
  customPrefixEnabled: false,
  retentionHours: 24,
  maxPerAddress: 20,
  maxMessageKB: 5120,
  bgOpacity: 100,
  bgVersion: "",
};

export const LIMITS = {
  retentionHours: [1, 720],
  maxPerAddress: [1, 200],
  maxMessageKB: [64, 25 * 1024],
  bgOpacity: [0, 100],
  siteName: 40,
  siteSubtitle: 120,
  siteKey: 100,
} as const;

// settings.key  <->  Settings field
const KEY_MAP: Record<keyof Settings, string> = {
  siteName: "site_name",
  siteSubtitle: "site_subtitle",
  turnstileEnabled: "turnstile_enabled",
  turnstileSiteKey: "turnstile_site_key",
  customPrefixEnabled: "custom_prefix_enabled",
  retentionHours: "retention_hours",
  maxPerAddress: "max_per_address",
  maxMessageKB: "max_message_kb",
  bgOpacity: "bg_opacity",
  bgVersion: "bg_version",
};

/** Always read from D1 — no caching, so admin changes take effect immediately. */
export async function loadSettings(env: Env): Promise<Settings> {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all<{ key: string; value: string }>();
  const raw = new Map(results.map((r) => [r.key, r.value]));
  const get = (k: keyof Settings) => raw.get(KEY_MAP[k]);
  const bool = (k: keyof Settings, d: boolean) => {
    const v = get(k);
    return v === undefined ? d : v === "1" || v === "true";
  };
  return {
    siteName: get("siteName") ?? DEFAULTS.siteName,
    siteSubtitle: get("siteSubtitle") ?? DEFAULTS.siteSubtitle,
    turnstileEnabled: bool("turnstileEnabled", DEFAULTS.turnstileEnabled),
    turnstileSiteKey: get("turnstileSiteKey") ?? "",
    customPrefixEnabled: bool("customPrefixEnabled", DEFAULTS.customPrefixEnabled),
    retentionHours: clampInt(get("retentionHours"), ...LIMITS.retentionHours, DEFAULTS.retentionHours),
    maxPerAddress: clampInt(get("maxPerAddress"), ...LIMITS.maxPerAddress, DEFAULTS.maxPerAddress),
    maxMessageKB: clampInt(get("maxMessageKB"), ...LIMITS.maxMessageKB, DEFAULTS.maxMessageKB),
    bgOpacity: clampInt(get("bgOpacity"), ...LIMITS.bgOpacity, DEFAULTS.bgOpacity),
    bgVersion: get("bgVersion") ?? "",
  };
}

export async function saveSettings(env: Env, patch: Partial<Settings>): Promise<void> {
  const ts = now();
  const stmts: D1PreparedStatement[] = [];
  for (const [field, value] of Object.entries(patch) as [keyof Settings, unknown][]) {
    if (value === undefined) continue;
    const key = KEY_MAP[field];
    if (!key) continue;
    const v = typeof value === "boolean" ? (value ? "1" : "0") : String(value);
    stmts.push(
      env.DB.prepare(
        "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
      ).bind(key, v, ts),
    );
  }
  if (stmts.length) await env.DB.batch(stmts);
}

/** Validate & normalise an admin settings update. Unknown fields are ignored. */
export function parseSettingsPatch(body: Record<string, unknown>): Partial<Settings> {
  const p: Partial<Settings> = {};
  const str = (k: string, max: number) => {
    const v = body[k];
    if (v === undefined) return undefined;
    if (typeof v !== "string") throw new HttpError(400, "bad_field", `${k} 必须是字符串`);
    const t = v.replace(/[\u0000-\u001f\u007f]/g, "").trim();
    if (t.length > max) throw new HttpError(400, "bad_field", `${k} 最长 ${max} 个字符`);
    return t;
  };
  const bool = (k: string) => {
    const v = body[k];
    if (v === undefined) return undefined;
    if (typeof v !== "boolean") throw new HttpError(400, "bad_field", `${k} 必须是布尔值`);
    return v;
  };
  const int = (k: keyof typeof LIMITS & keyof Settings) => {
    const v = body[k];
    if (v === undefined) return undefined;
    const [min, max] = LIMITS[k] as readonly [number, number];
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) {
      throw new HttpError(400, "bad_field", `${k} 必须是 ${min}-${max} 之间的整数`);
    }
    return n;
  };

  const siteName = str("siteName", LIMITS.siteName);
  if (siteName !== undefined) {
    if (!siteName) throw new HttpError(400, "bad_field", "网站名不能为空");
    p.siteName = siteName;
  }
  p.siteSubtitle = str("siteSubtitle", LIMITS.siteSubtitle);
  p.turnstileEnabled = bool("turnstileEnabled");
  const siteKey = str("turnstileSiteKey", LIMITS.siteKey);
  if (siteKey !== undefined) {
    if (siteKey && !/^[0-9A-Za-z_-]+$/.test(siteKey)) throw new HttpError(400, "bad_field", "Site Key 格式不正确");
    p.turnstileSiteKey = siteKey;
  }
  p.customPrefixEnabled = bool("customPrefixEnabled");
  p.retentionHours = int("retentionHours");
  p.maxPerAddress = int("maxPerAddress");
  p.maxMessageKB = int("maxMessageKB");
  p.bgOpacity = int("bgOpacity");
  return p;
}

/**
 * Turnstile is only "active" when the switch is on AND both keys exist.
 * Switch on + missing key => configuration error shown in admin; front-end is NOT locked.
 */
export function turnstileState(env: Env, s: Settings): { active: boolean; error: string | null } {
  if (!s.turnstileEnabled) return { active: false, error: null };
  const missing: string[] = [];
  if (!s.turnstileSiteKey) missing.push("Site Key（后台填写）");
  if (!env.TURNSTILE_SECRET_KEY) missing.push("TURNSTILE_SECRET_KEY（环境变量 secret）");
  if (missing.length) {
    return { active: false, error: `Turnstile 已开启但缺少：${missing.join("、")}。前台暂时按“关闭”处理，不会被锁死。` };
  }
  return { active: true, error: null };
}

// ---------------- domains ----------------

export interface DomainRow {
  id: number;
  domain: string;
  enabled: number;
  is_default: number;
  created_at: number;
}

export async function listDomains(env: Env): Promise<DomainRow[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, domain, enabled, is_default, created_at FROM domains ORDER BY is_default DESC, domain ASC",
  ).all<DomainRow>();
  return results;
}

export async function enabledDomains(env: Env): Promise<{ domains: string[]; defaultDomain: string | null }> {
  const { results } = await env.DB.prepare(
    "SELECT domain, is_default FROM domains WHERE enabled = 1 ORDER BY is_default DESC, domain ASC",
  ).all<{ domain: string; is_default: number }>();
  const domains = results.map((r) => r.domain);
  const def = results.find((r) => r.is_default === 1)?.domain ?? domains[0] ?? null;
  return { domains, defaultDomain: def };
}

export async function isDomainEnabled(env: Env, domain: string): Promise<boolean> {
  const row = await env.DB.prepare("SELECT 1 AS ok FROM domains WHERE domain = ?1 AND enabled = 1").bind(domain).first();
  return !!row;
}

export function normalizeDomain(input: unknown): string {
  if (typeof input !== "string") throw new HttpError(400, "bad_domain", "域名格式不正确");
  let d = input.trim().toLowerCase().replace(/^@/, "").replace(/\.$/, "");
  if (!d || d.length > 253) throw new HttpError(400, "bad_domain", "域名格式不正确");
  try {
    d = new URL(`http://${d}`).hostname; // IDN -> punycode
  } catch {
    throw new HttpError(400, "bad_domain", "域名格式不正确");
  }
  const re = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;
  if (!re.test(d)) throw new HttpError(400, "bad_domain", "域名格式不正确");
  return d;
}
