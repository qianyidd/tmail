import PostalMime from "postal-mime";
import type { Env } from "./env";
import { isReservedLocal, splitAddress } from "./address";
import { extractCode, htmlToText } from "./code";
import { loadSettings } from "./settings";
import { now, randomId } from "./util";

// D1 limits a row to ~2 MB. Attachments are never stored (only name + size), and bodies are capped.
const MAX_HTML_BYTES = 900 * 1024;
const MAX_TEXT_BYTES = 300 * 1024;
const MAX_SUBJECT = 500;

const enc = new TextEncoder();
const dec = new TextDecoder();

function truncateBytes(s: string, max: number): string {
  const b = enc.encode(s);
  if (b.length <= max) return s;
  return dec.decode(b.slice(0, max)).replace(/\uFFFD+$/, "") + "\n…[内容过长已截断]";
}

function clean(s: string | undefined | null, max: number): string {
  return (s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max);
}

/** Email Routing catch-all entry point. */
export async function handleEmail(message: ForwardableEmailMessage, env: Env): Promise<void> {
  const to = (message.to || "").trim().toLowerCase();
  const at = to.lastIndexOf("@");
  if (at <= 0) {
    message.setReject("Invalid recipient");
    return;
  }
  const { local, domain } = splitAddress(to);

  // Only domains enabled in the admin panel are accepted.
  const dom = await env.DB.prepare("SELECT 1 AS ok FROM domains WHERE domain = ?1 AND enabled = 1").bind(domain).first();
  if (!dom) {
    message.setReject("Recipient domain not accepted here");
    return;
  }
  if (isReservedLocal(local)) {
    message.setReject("Mailbox unavailable");
    return;
  }

  const settings = await loadSettings(env);
  const maxBytes = settings.maxMessageKB * 1024;
  if (message.rawSize > maxBytes) {
    message.setReject(`Message too large (limit ${settings.maxMessageKB} KB)`);
    return;
  }

  const raw = await new Response(message.raw).arrayBuffer();
  if (raw.byteLength > maxBytes) {
    message.setReject(`Message too large (limit ${settings.maxMessageKB} KB)`);
    return;
  }

  let parsed: Awaited<ReturnType<typeof PostalMime.parse>>;
  try {
    parsed = await PostalMime.parse(raw, { attachmentEncoding: "arraybuffer" });
  } catch (e) {
    console.error("MIME parse failed", e);
    message.setReject("Malformed message");
    return;
  }

  const subject = clean(parsed.subject, MAX_SUBJECT);
  const html = parsed.html ? truncateBytes(parsed.html, MAX_HTML_BYTES) : "";
  let text = parsed.text ?? "";
  if (!text.trim() && parsed.html) text = htmlToText(parsed.html);
  text = truncateBytes(clean(text, 10_000_000), MAX_TEXT_BYTES);

  const code = extractCode(subject, text);

  const attachments = (parsed.attachments ?? []).slice(0, 100).map((a) => ({
    filename: clean(a.filename || "(未命名)", 200),
    mimeType: clean(a.mimeType || "application/octet-stream", 100),
    size: a.content instanceof ArrayBuffer ? a.content.byteLength : typeof a.content === "string" ? a.content.length : 0,
    inline: a.disposition === "inline" || !!a.contentId,
  }));

  const fromAddr = clean(parsed.from?.address || message.from || "", 320).toLowerCase();
  const fromName = clean(parsed.from?.name || "", 200);
  const received = now();
  const expires = received + settings.retentionHours * 3600 * 1000;
  const id = randomId(16);

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO messages (id, address, envelope_from, from_addr, from_name, subject, text_body, html_body, code, attachments, size, received_at, expires_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`,
    ).bind(
      id,
      to,
      clean(message.from, 320).toLowerCase(),
      fromAddr,
      fromName,
      subject,
      text,
      html,
      code,
      JSON.stringify(attachments),
      raw.byteLength,
      received,
      expires,
    ),
    // Keep only the newest N messages for this address (oldest are dropped).
    env.DB.prepare(
      `DELETE FROM messages WHERE address = ?1 AND id NOT IN (
         SELECT id FROM messages WHERE address = ?1 ORDER BY received_at DESC, id DESC LIMIT ?2)`,
    ).bind(to, settings.maxPerAddress),
  ]);
}

/** Cron Trigger: purge expired mail and stale rate-limit rows. */
export async function cleanup(env: Env): Promise<void> {
  const t = now();
  const [m, r] = await env.DB.batch([
    env.DB.prepare("DELETE FROM messages WHERE expires_at <= ?1").bind(t),
    env.DB.prepare("DELETE FROM rate_limits WHERE reset_at <= ?1").bind(t),
  ]);
  console.log(`cleanup: removed ${m.meta.changes ?? 0} messages, ${r.meta.changes ?? 0} rate-limit rows`);
}
