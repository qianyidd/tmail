import type { Env } from "./env";
import { normalizeAddress, randomPrefix, validateCustomPrefix } from "./address";
import { RULES, limitD1, limitMem } from "./ratelimit";
import { emailCsp, emailDocument, sanitizeHtml } from "./sanitize";
import { createHumanCookie, hasHumanPass, humanPassExpiry, HUMAN_TTL_SEC } from "./session";
import { enabledDomains, loadSettings, normalizeDomain, turnstileState, type Settings } from "./settings";
import { verifyTurnstile } from "./turnstile";
import { HttpError, assertSameOrigin, clientIp, escapeHtml, json, now, readJson } from "./util";

interface MessageRow {
  id: string;
  address: string;
  envelope_from: string;
  from_addr: string;
  from_name: string;
  subject: string;
  text_body: string;
  html_body: string;
  code: string | null;
  attachments: string;
  size: number;
  received_at: number;
  expires_at: number;
}

/** Public, non-secret configuration consumed by the front-end (and handy for scripts). */
export async function publicConfig(env: Env, req: Request, s?: Settings) {
  const settings = s ?? (await loadSettings(env));
  const { domains, defaultDomain } = await enabledDomains(env);
  const ts = turnstileState(env, settings);
  const human = ts.active && (await hasHumanPass(env, req));
  return {
    siteName: settings.siteName,
    siteSubtitle: settings.siteSubtitle,
    domains,
    defaultDomain,
    customPrefix: settings.customPrefixEnabled,
    turnstile: { active: ts.active, siteKey: ts.active ? settings.turnstileSiteKey : "" },
    humanUntil: human ? humanPassExpiry(req) : 0,
    retentionHours: settings.retentionHours,
    maxPerAddress: settings.maxPerAddress,
    maxMessageKB: settings.maxMessageKB,
    background: settings.bgVersion ? { url: `/background.webp?v=${settings.bgVersion}`, opacity: settings.bgOpacity } : null,
  };
}

function parseAttachments(s: string): unknown[] {
  try {
    const v = JSON.parse(s || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function countRemoteImages(html: string): number {
  if (!html) return 0;
  const m = html.match(/<img\b[^>]*\bsrc\s*=\s*["']?\s*(?:https?:)?\/\//gi);
  const bg = html.match(/url\(\s*["']?\s*(?:https?:)?\/\//gi);
  return (m?.length ?? 0) + (bg?.length ?? 0);
}

function detail(r: MessageRow) {
  return {
    id: r.id,
    address: r.address,
    from: { name: r.from_name, address: r.from_addr },
    envelopeFrom: r.envelope_from,
    subject: r.subject,
    code: r.code,
    text: r.text_body,
    hasHtml: !!r.html_body,
    remoteImages: countRemoteImages(r.html_body),
    attachments: parseAttachments(r.attachments),
    size: r.size,
    receivedAt: r.received_at,
    expiresAt: r.expires_at,
  };
}

const DETAIL_COLS =
  "id, address, envelope_from, from_addr, from_name, subject, text_body, html_body, code, attachments, size, received_at, expires_at";

export async function handleApi(req: Request, env: Env, url: URL): Promise<Response> {
  const ip = clientIp(req);
  const path = url.pathname;
  const method = req.method;

  // ---------- config ----------
  if (path === "/api/config" && method === "GET") {
    limitMem(RULES.read, ip);
    return json({ ok: true, ...(await publicConfig(env, req)) });
  }

  // ---------- new address (random or custom prefix) ----------
  if (path === "/api/address" && method === "POST") {
    assertSameOrigin(req);
    await limitD1(env, RULES.generate, ip);
    const body = await readJson<{ domain?: string; prefix?: string; token?: string }>(req);
    const settings = await loadSettings(env);
    const { domains, defaultDomain } = await enabledDomains(env);
    if (!defaultDomain) throw new HttpError(503, "no_domain", "暂无可用域名，请联系站长");

    let domain = defaultDomain;
    if (body.domain) {
      domain = normalizeDomain(body.domain);
      if (!domains.includes(domain)) throw new HttpError(400, "domain_unavailable", "该域名不可用");
    }

    let local: string;
    if (body.prefix !== undefined && body.prefix !== null && body.prefix !== "") {
      if (!settings.customPrefixEnabled) {
        throw new HttpError(403, "custom_prefix_disabled", "自定义前缀已关闭，只能使用随机地址");
      }
      local = validateCustomPrefix(body.prefix);
    } else {
      local = randomPrefix();
    }

    const headers = new Headers();
    let humanUntil = 0;
    const ts = turnstileState(env, settings);
    if (ts.active) {
      if (await hasHumanPass(env, req)) {
        humanUntil = humanPassExpiry(req);
      } else {
        await limitD1(env, RULES.turnstile, ip);
        await verifyTurnstile(env, body.token, ip, url.hostname);
        headers.append("set-cookie", await createHumanCookie(env));
        humanUntil = now() + HUMAN_TTL_SEC * 1000;
      }
    }
    return json({ ok: true, address: `${local}@${domain}`, custom: !!body.prefix, humanUntil }, { headers });
  }

  // ---------- mailbox (read-only API + clear) ----------
  const m = path.match(/^\/api\/mailbox\/([^/]+)(?:\/([^/]+))?(?:\/(html))?\/?$/);
  if (m) {
    const address = normalizeAddress(m[1]);
    const sub = m[2];
    const isHtml = m[3] === "html";
    const t = now();

    // list
    if (!sub && method === "GET") {
      limitMem(RULES.read, ip);
      const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 50));
      const { results } = await env.DB.prepare(
        `SELECT id, from_addr, from_name, subject, code, substr(text_body, 1, 160) AS preview, size,
                (html_body <> '') AS has_html, attachments, received_at, expires_at
         FROM messages WHERE address = ?1 AND expires_at > ?2 ORDER BY received_at DESC, id DESC LIMIT ?3`,
      )
        .bind(address, t, limit)
        .all<Record<string, unknown>>();
      return json({
        ok: true,
        address,
        count: results.length,
        messages: results.map((r) => ({
          id: r.id,
          from: { name: r.from_name, address: r.from_addr },
          subject: r.subject,
          code: r.code,
          preview: String(r.preview ?? "").replace(/\s+/g, " ").trim(),
          size: r.size,
          hasHtml: !!r.has_html,
          attachmentCount: parseAttachments(String(r.attachments ?? "")).length,
          receivedAt: r.received_at,
          expiresAt: r.expires_at,
        })),
      });
    }

    // clear all
    if (!sub && method === "DELETE") {
      assertSameOrigin(req);
      await limitD1(env, RULES.clear, ip);
      const r = await env.DB.prepare("DELETE FROM messages WHERE address = ?1").bind(address).run();
      return json({ ok: true, deleted: r.meta.changes ?? 0 });
    }

    // latest (for scripts: ?since=<ms epoch> returns null unless newer)
    if (sub === "latest" && method === "GET" && !isHtml) {
      limitMem(RULES.read, ip);
      const since = Number(url.searchParams.get("since")) || 0;
      const row = await env.DB.prepare(
        `SELECT ${DETAIL_COLS} FROM messages WHERE address = ?1 AND expires_at > ?2 AND received_at > ?3
         ORDER BY received_at DESC, id DESC LIMIT 1`,
      )
        .bind(address, t, since)
        .first<MessageRow>();
      return json({ ok: true, address, message: row ? detail(row) : null });
    }

    if (sub && /^[0-9a-f]{32}$/.test(sub)) {
      if (method === "GET") {
        limitMem(isHtml ? RULES.html : RULES.read, ip);
        const row = await env.DB.prepare(`SELECT ${DETAIL_COLS} FROM messages WHERE id = ?1 AND address = ?2 AND expires_at > ?3`)
          .bind(sub, address, t)
          .first<MessageRow>();
        if (!row) throw new HttpError(404, "not_found", "邮件不存在或已过期");
        if (!isHtml) return json({ ok: true, message: detail(row) });

        const allowRemote = url.searchParams.get("remote") === "1";
        const body = row.html_body
          ? (await sanitizeHtml(row.html_body, allowRemote)).html
          : `<pre>${escapeHtml(row.text_body)}</pre>`;
        return new Response(emailDocument(body), {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": emailCsp(allowRemote),
            "x-frame-options": "SAMEORIGIN",
            "x-content-type-options": "nosniff",
            "referrer-policy": "no-referrer",
            "cache-control": "private, max-age=300",
            "x-robots-tag": "noindex, nofollow",
          },
        });
      }
      if (method === "DELETE" && !isHtml) {
        assertSameOrigin(req);
        limitMem(RULES.read, ip);
        await env.DB.prepare("DELETE FROM messages WHERE id = ?1 AND address = ?2").bind(sub, address).run();
        return json({ ok: true });
      }
    }
  }

  throw new HttpError(404, "not_found", "接口不存在");
}
