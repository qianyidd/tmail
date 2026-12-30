import { HttpError } from "./util";

/**
 * Local parts that can never be used as custom prefixes AND never accept mail.
 * Many of these are used by certificate authorities for domain-control validation
 * (admin@, administrator@, hostmaster@, postmaster@, webmaster@) — letting the public
 * read them would allow issuing TLS certificates for your domain.
 */
export const RESERVED = new Set([
  "admin", "administrator", "postmaster", "hostmaster", "webmaster", "abuse", "root",
  "security", "ssladmin", "ssladministrator", "sslwebmaster", "ssl-admin", "mailerdaemon",
  "mailer-daemon", "noreply", "no-reply", "nobody", "daemon", "system", "support", "info",
  "billing", "sales", "help", "contact", "dmarc", "ftp", "www", "mail", "email", "smtp",
  "imap", "pop", "pop3", "dns", "ns", "dev", "api", "staff", "owner", "operator", "sysadmin",
  "tmail", "test",
]);

export const RANDOM_PREFIX_LEN = 12; // 36^12 ≈ 4.7e18 (~62 bits)
const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export function randomPrefix(len = RANDOM_PREFIX_LEN): string {
  let out = "";
  const buf = new Uint8Array(len * 2);
  while (out.length < len) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && out.length < len; i++) {
      // rejection sampling: 252 = 36 * 7, avoids modulo bias
      if (buf[i] < 252) out += ALPHABET[buf[i] % 36];
    }
  }
  return out;
}

export function isReservedLocal(local: string): boolean {
  const l = local.toLowerCase();
  const base = l.split("+")[0];
  return RESERVED.has(l) || RESERVED.has(base);
}

/** Validates a user-chosen prefix: 3-30 lowercase letters/digits, not reserved. */
export function validateCustomPrefix(input: unknown): string {
  if (typeof input !== "string") throw new HttpError(400, "bad_prefix", "前缀格式不正确");
  const p = input.trim().toLowerCase();
  if (!/^[a-z0-9]{3,30}$/.test(p)) {
    throw new HttpError(400, "bad_prefix", "前缀只能是 3-30 位小写字母或数字");
  }
  if (isReservedLocal(p)) throw new HttpError(400, "reserved_prefix", "该前缀为保留词，不能使用");
  return p;
}

const ADDRESS_RE = /^[a-z0-9._%+-]{1,64}@(?:[a-z0-9-]+\.)+[a-z0-9-]{2,63}$/;

/** Normalises (lower-case) and validates an address coming from the URL/API. */
export function normalizeAddress(input: unknown): string {
  if (typeof input !== "string") throw new HttpError(400, "bad_address", "邮箱地址格式不正确");
  let a = input.trim().toLowerCase();
  try {
    a = decodeURIComponent(a);
  } catch {
    /* keep raw */
  }
  if (a.length > 254 || !ADDRESS_RE.test(a)) throw new HttpError(400, "bad_address", "邮箱地址格式不正确");
  if (isReservedLocal(a.slice(0, a.indexOf("@")))) throw new HttpError(400, "reserved_address", "保留地址不可查看");
  return a;
}

export function splitAddress(addr: string): { local: string; domain: string } {
  const i = addr.lastIndexOf("@");
  return { local: addr.slice(0, i), domain: addr.slice(i + 1) };
}
