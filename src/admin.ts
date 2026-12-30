import type { Env } from "./env";
import { cleanup } from "./mail";
import { RULES, clearD1, hitD1, limitD1, peekD1 } from "./ratelimit";
import { checkPassword, clearAdminCookie, configErrors, createAdminCookie, isAdmin, requireAdmin } from "./session";
import { LIMITS, listDomains, loadSettings, normalizeDomain, parseSettingsPatch, saveSettings, turnstileState } from "./settings";
import { HttpError, assertSameOrigin, clientIp, json, now, readJson, sha256, toHex } from "./util";

export const MAX_BG_BYTES = 1024 * 1024; // 1 MB
export const MAX_BG_SIDE = 1920;

/** Parse width/height from a WebP header (VP8 / VP8L / VP8X). Returns null if not a valid WebP. */
export function webpInfo(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 30) return null;
  const tag = (o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WEBP") return null;
  const riffSize = b[4] | (b[5] << 8) | (b[6] << 16) | (b[7] << 24);
  if (riffSize + 8 > b.length + 1 || riffSize < 12) return null;
  const chunk = tag(12);
  if (chunk === "VP8X") {
    const w = 1 + (b[24] | (b[25] << 8) | (b[26] << 16));
    const h = 1 + (b[27] | (b[28] << 8) | (b[29] << 16));
    return { width: w, height: h };
  }
  if (chunk === "VP8 ") {
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return { width: (b[26] | (b[27] << 8)) & 0x3fff, height: (b[28] | (b[29] << 8)) & 0x3fff };
  }
  if (chunk === "VP8L") {
    if (b[20] !== 0x2f) return null;
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return null;
}

async function adminState(env: Env) {
  const settings = await loadSettings(env);
  const ts = turnstileState(env, settings);
  const domains = await listDomains(env);
  const stats = await env.DB.prepare(
    "SELECT COUNT(*) AS messages, COUNT(DISTINCT address) AS addresses, COALESCE(SUM(size),0) AS bytes FROM messages WHERE expires_at > ?1",
  )
    .bind(now())
    .first<{ messages: number; addresses: number; bytes: number }>();
  const bg = await env.DB.prepare("SELECT size, updated_at FROM assets WHERE name = 'background'").first<{ size: number; updated_at: number }>();
  const errors = [...configErrors(env)];
  if (ts.error) errors.push(ts.error);
  if (!domains.some((d) => d.enabled)) errors.push("还没有启用任何域名，前台无法生成地址。");
  return {
    ok: true,
    settings: { ...settings, turnstileSecretConfigured: !!env.TURNSTILE_SECRET_KEY },
    turnstile: { active: ts.active, error: ts.error },
    domains: domains.map((d) => ({ id: d.id, domain: d.domain, enabled: !!d.enabled, isDefault: !!d.is_default, createdAt: d.created_at })),
    stats: stats ?? { messages: 0, addresses: 0, bytes: 0 },
    background: settings.bgVersion && bg ? { url: `/background.webp?v=${settings.bgVersion}`, size: bg.size, updatedAt: bg.updated_at } : null,
    limits: LIMITS,
    errors,
  };
}

export async function handleAdminApi(req: Request, env: Env, url: URL): Promise<Response> {
  const ip = clientIp(req);
  const path = url.pathname.replace(/\/+$/, "");
  const method = req.method;

  if (method !== "GET") assertSameOrigin(req);

  // ---------- auth ----------
  if (path === "/admin/api/login" && method === "POST") {
    const errs = configErrors(env);
    if (errs.length) throw new HttpError(503, "not_configured", errs.join("；"));
    await peekD1(env, RULES.login, ip);
    const body = await readJson<{ password?: string }>(req, 2048);
    if (!(await checkPassword(env, body.password))) {
      await hitD1(env, RULES.login, ip);
      await new Promise((r) => setTimeout(r, 400 + Math.random() * 400));
      throw new HttpError(401, "bad_password", "密码错误");
    }
    await clearD1(env, RULES.login, ip);
    return json({ ok: true }, { headers: { "set-cookie": await createAdminCookie(env) } });
  }
  if (path === "/admin/api/logout" && method === "POST") {
    return json({ ok: true }, { headers: { "set-cookie": clearAdminCookie() } });
  }
  if (path === "/admin/api/session" && method === "GET") {
    return json({ ok: true, loggedIn: await isAdmin(env, req), configErrors: configErrors(env) });
  }

  // ---------- everything below requires a session ----------
  await requireAdmin(env, req);
  if (method !== "GET") await limitD1(env, RULES.admin, ip);

  if (path === "/admin/api/state" && method === "GET") {
    return json(await adminState(env));
  }

  if (path === "/admin/api/settings" && method === "PUT") {
    const patch = parseSettingsPatch(await readJson(req));
    await saveSettings(env, patch);
    return json(await adminState(env));
  }

  // ---------- domains ----------
  if (path === "/admin/api/domains" && method === "POST") {
    const body = await readJson<{ domain?: string }>(req);
    const domain = normalizeDomain(body.domain);
    const exists = await env.DB.prepare("SELECT id FROM domains WHERE domain = ?1").bind(domain).first();
    if (exists) throw new HttpError(409, "domain_exists", "该域名已存在");
    const hasDefault = await env.DB.prepare("SELECT id FROM domains WHERE is_default = 1").first();
    await env.DB.prepare("INSERT INTO domains (domain, enabled, is_default, created_at) VALUES (?1, 1, ?2, ?3)")
      .bind(domain, hasDefault ? 0 : 1, now())
      .run();
    return json(await adminState(env));
  }

  const dm = path.match(/^\/admin\/api\/domains\/(\d+)$/);
  if (dm) {
    const id = Number(dm[1]);
    const row = await env.DB.prepare("SELECT id, is_default FROM domains WHERE id = ?1").bind(id).first<{ id: number; is_default: number }>();
    if (!row) throw new HttpError(404, "not_found", "域名不存在");

    if (method === "PATCH") {
      const body = await readJson<{ enabled?: boolean; isDefault?: boolean }>(req);
      const stmts: D1PreparedStatement[] = [];
      if (body.isDefault === true) {
        stmts.push(env.DB.prepare("UPDATE domains SET is_default = 0 WHERE is_default = 1"));
        stmts.push(env.DB.prepare("UPDATE domains SET is_default = 1, enabled = 1 WHERE id = ?1").bind(id));
      }
      if (typeof body.enabled === "boolean") {
        if (!body.enabled && row.is_default) {
          throw new HttpError(400, "default_domain", "默认域名不能停用，请先把其他域名设为默认");
        }
        stmts.push(env.DB.prepare("UPDATE domains SET enabled = ?2 WHERE id = ?1").bind(id, body.enabled ? 1 : 0));
      }
      if (stmts.length) await env.DB.batch(stmts);
      return json(await adminState(env));
    }

    if (method === "DELETE") {
      const stmts = [env.DB.prepare("DELETE FROM domains WHERE id = ?1").bind(id)];
      if (row.is_default) {
        // promote another enabled domain to default
        stmts.push(
          env.DB.prepare(
            "UPDATE domains SET is_default = 1 WHERE id = (SELECT id FROM domains WHERE enabled = 1 ORDER BY id LIMIT 1)",
          ),
        );
      }
      await env.DB.batch(stmts);
      return json(await adminState(env));
    }
  }

  // ---------- background image ----------
  if (path === "/admin/api/background" && method === "PUT") {
    const declared = Number(req.headers.get("content-length") || "0");
    if (declared > MAX_BG_BYTES) throw new HttpError(413, "too_large", "图片超过 1MB，请压缩后再上传");
    const buf = new Uint8Array(await req.arrayBuffer());
    if (buf.length === 0) throw new HttpError(400, "empty", "没有收到图片数据");
    if (buf.length > MAX_BG_BYTES) throw new HttpError(413, "too_large", "图片超过 1MB，请压缩后再上传");
    const info = webpInfo(buf);
    if (!info) throw new HttpError(415, "not_webp", "文件头校验失败：只接受 WebP 图片");
    if (Math.max(info.width, info.height) > MAX_BG_SIDE) {
      throw new HttpError(400, "too_big_dimension", `图片最长边超过 ${MAX_BG_SIDE}px`);
    }
    const etag = toHex(await sha256(buf)).slice(0, 20);
    const ts = now();
    const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO assets (name, mime, data, size, etag, updated_at) VALUES ('background', 'image/webp', ?1, ?2, ?3, ?4)
         ON CONFLICT(name) DO UPDATE SET mime = excluded.mime, data = excluded.data, size = excluded.size, etag = excluded.etag, updated_at = excluded.updated_at`,
      ).bind(data, buf.length, etag, ts),
      env.DB.prepare(
        "INSERT INTO settings (key, value, updated_at) VALUES ('bg_version', ?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
      ).bind(etag, ts),
    ]);
    return json(await adminState(env));
  }

  if (path === "/admin/api/background" && method === "DELETE") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM assets WHERE name = 'background'"),
      env.DB.prepare("DELETE FROM settings WHERE key = 'bg_version'"),
    ]);
    return json(await adminState(env));
  }

  // ---------- maintenance ----------
  if (path === "/admin/api/cleanup" && method === "POST") {
    await cleanup(env);
    return json(await adminState(env));
  }

  throw new HttpError(404, "not_found", "接口不存在");
}

/** GET /background.webp — served from D1 with ETag + long cache (URL carries ?v=<etag>). */
export async function serveBackground(req: Request, env: Env, url: URL): Promise<Response> {
  const meta = await env.DB.prepare("SELECT etag, size FROM assets WHERE name = 'background'").first<{ etag: string; size: number }>();
  if (!meta) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const etag = `"${meta.etag}"`;
  const versioned = url.searchParams.get("v") === meta.etag;
  const headers: Record<string, string> = {
    etag,
    "cache-control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate",
    "content-type": "image/webp",
    "x-content-type-options": "nosniff",
  };
  const inm = req.headers.get("if-none-match");
  if (inm && inm.split(",").map((s) => s.trim().replace(/^W\//, "")).includes(etag)) {
    return new Response(null, { status: 304, headers });
  }
  const row = await env.DB.prepare("SELECT data FROM assets WHERE name = 'background'").first<{ data: ArrayBuffer | number[] }>();
  if (!row?.data) return new Response("Not found", { status: 404 });
  const bytes = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : Uint8Array.from(row.data);
  headers["content-length"] = String(bytes.length);
  return new Response(req.method === "HEAD" ? null : bytes, { headers });
}
