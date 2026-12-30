/**
 * Heuristic verification-code extraction (OTP / 验证码).
 * Looks for a code close to a keyword, first after it, then before it.
 */

const KEYWORDS = [
  "验证码", "驗證碼", "校验码", "校驗碼", "动态码", "動態碼", "动态密码", "确认码", "確認碼", "激活码", "安全码",
  "登录码", "登入码", "认证码", "認證碼", "授权码", "短信码", "口令", "验证代码", "代码",
  "verification code", "verify code", "security code", "confirmation code", "login code", "sign-in code",
  "sign in code", "access code", "auth code", "authentication code", "one-time code", "one time code",
  "one-time password", "one time password", "one-time passcode", "passcode", "otp", "pin", "code",
  "認証コード", "確認コード", "인증번호", "인증 코드",
];

const KW_RE = new RegExp(
  KEYWORDS.sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[ -]/g, "[\\s-]?"))
    .join("|"),
  "gi",
);

// candidate: 4-8 alnum with ≥1 digit, or "123 456" / "123-456"
const CAND_RE = /(?<![A-Za-z0-9])(\d{3}[ -]\d{3}|[A-Za-z0-9]{4,8})(?![A-Za-z0-9])/g;

function isGoodCandidate(raw: string, after: string): string | null {
  const c = raw.replace(/[ -]/g, "");
  if (!/\d/.test(c)) return null;
  if (c.length < 4 || c.length > 8) return null;
  // mixed alnum must look like a code: digits + upper-case letters only
  if (/[a-z]/.test(c)) return null;
  // skip dates / times like 2024-01-02, 12:30, 2024年
  if (/^[\/:.年月日]\s*\d/.test(after)) return null;
  if (/^\d{4}$/.test(c) && /^(19|20)\d{2}$/.test(c) && /^\s*[年\-/]/.test(after)) return null;
  return c;
}

function findNear(text: string): string | null {
  KW_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  const backCandidates: string[] = [];
  while ((m = KW_RE.exec(text))) {
    const end = m.index + m[0].length;
    // ---- forward window ----
    const fwd = text.slice(end, end + 48);
    CAND_RE.lastIndex = 0;
    let c: RegExpExecArray | null;
    while ((c = CAND_RE.exec(fwd))) {
      const ok = isGoodCandidate(c[1], fwd.slice(c.index + c[0].length));
      if (ok) return ok;
    }
    // ---- backward window ("123456 is your code", "123456 是您的验证码") ----
    const startBack = Math.max(0, m.index - 40);
    const back = text.slice(startBack, m.index);
    CAND_RE.lastIndex = 0;
    let last: string | null = null;
    while ((c = CAND_RE.exec(back))) {
      const ok = isGoodCandidate(c[1], back.slice(c.index + c[0].length));
      if (ok) last = ok;
    }
    if (last) backCandidates.push(last);
  }
  return backCandidates[0] ?? null;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|head|title)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d|table)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .trim();
}

export function extractCode(subject: string, text: string): string | null {
  const s = (subject || "").slice(0, 500);
  const t = (text || "").slice(0, 20000);
  const near = findNear(s) ?? findNear(t);
  if (near) return near;
  // Fallback: a keyword exists somewhere and there is a single standalone 6-digit number.
  KW_RE.lastIndex = 0;
  if (KW_RE.test(s) || (KW_RE.lastIndex = 0, KW_RE.test(t))) {
    const six = `${s}\n${t}`.match(/(?<![\d.\-/:])\d{6}(?![\d.\-/:])/g);
    if (six && new Set(six).size === 1) return six[0];
  }
  return null;
}
