/**
 * HTML e-mail sanitizer built on the Workers-native HTMLRewriter (streaming, no DOM needed).
 *
 * Defence in depth — the sanitized document is ALSO served with:
 *   - a strict Content-Security-Policy (no scripts at all, images only from data: unless the
 *     user explicitly allows remote images, no remote CSS / fonts / frames / forms)
 *   - CSP `sandbox` and an <iframe sandbox> without `allow-scripts`
 */

const DROP_WITH_CONTENT = [
  "script", "iframe", "frame", "frameset", "object", "embed", "applet", "svg", "math", "template",
  "portal", "audio", "video", "source", "track", "canvas", "title", "button", "select", "textarea",
  "input", "option", "datalist", "dialog",
];
const DROP_KEEP_CONTENT = ["form", "html", "head", "body", "noscript", "link", "meta", "base", "fieldset"];

const URL_ATTRS = new Set(["href", "src", "action", "background", "poster", "xlink:href", "cite", "longdesc", "lowsrc", "dynsrc", "usemap", "formaction", "data"]);
const DROP_ATTRS = new Set(["srcdoc", "ping", "formaction", "http-equiv", "autofocus", "contenteditable", "draggable", "is", "nonce", "integrity"]);

function isDangerousUrl(v: string): boolean {
  const s = v.replace(/[\u0000-\u0020\u007f-\u009f]/g, "").toLowerCase();
  return /^(javascript|vbscript|livescript|mocha|file|blob|filesystem):/.test(s) || (s.startsWith("data:") && !/^data:image\/(png|gif|jpe?g|webp|bmp);/.test(s));
}

function isRemote(v: string): boolean {
  const s = v.trim().toLowerCase();
  return s.startsWith("http:") || s.startsWith("https:") || s.startsWith("//");
}

function sanitizeStyle(v: string, allowRemote: boolean): string {
  let s = v.replace(/expression\s*\(/gi, "").replace(/(java|vb)script\s*:/gi, "").replace(/-moz-binding/gi, "").replace(/behavior\s*:/gi, "");
  if (!allowRemote) s = s.replace(/url\s*\(\s*(['"]?)\s*(https?:|\/\/)[^)]*\)/gi, "none");
  return s;
}

export interface SanitizeResult {
  html: string;
  blockedImages: number;
}

export async function sanitizeHtml(input: string, allowRemote: boolean): Promise<SanitizeResult> {
  let blocked = 0;
  const rw = new HTMLRewriter();

  for (const tag of DROP_WITH_CONTENT) rw.on(tag, { element: (el) => { el.remove(); } });
  for (const tag of DROP_KEEP_CONTENT) rw.on(tag, { element: (el) => { el.removeAndKeepContent(); } });

  rw.on("style", {
    // remote @import is blocked by CSP anyway; strip it to avoid noise
    text: (t) => {
      if (/@import|expression\s*\(|javascript:/i.test(t.text)) {
        t.replace(t.text.replace(/@import[^;]*;?/gi, "").replace(/expression\s*\(/gi, "").replace(/javascript:/gi, ""), { html: false });
      }
    },
  });

  rw.on("*", {
    element(el) {
      const names: string[] = [];
      for (const [name] of el.attributes) names.push(name);
      for (const name of names) {
        const n = name.toLowerCase();
        const v = el.getAttribute(name) ?? "";
        if (n.startsWith("on") || DROP_ATTRS.has(n)) {
          el.removeAttribute(name);
          continue;
        }
        if (URL_ATTRS.has(n) && isDangerousUrl(v)) {
          el.removeAttribute(name);
          continue;
        }
        if (n === "style") {
          el.setAttribute(name, sanitizeStyle(v, allowRemote));
          continue;
        }
        if (!allowRemote && (n === "background" || n === "poster") && isRemote(v)) {
          el.removeAttribute(name);
          blocked++;
        }
      }
    },
  });

  rw.on("img", {
    element(el) {
      const src = el.getAttribute("src") ?? "";
      el.removeAttribute("srcset");
      if (!allowRemote && isRemote(src)) {
        el.setAttribute("data-tm-blocked", "1");
        el.removeAttribute("src");
        if (!el.getAttribute("alt")) el.setAttribute("alt", "[远程图片已拦截]");
        blocked++;
      }
      el.setAttribute("loading", "lazy");
      el.setAttribute("referrerpolicy", "no-referrer");
    },
  });

  rw.on("a", {
    element(el) {
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer nofollow");
    },
  });

  const html = await rw.transform(new Response(input, { headers: { "content-type": "text/html; charset=utf-8" } })).text();
  return { html, blockedImages: blocked };
}

export function emailDocument(body: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><base target="_blank">
<style>
html,body{margin:0;padding:0;background:#fff;color:#111;}
body{padding:14px;font:14px/1.6 -apple-system,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif;overflow-wrap:anywhere;word-break:break-word;}
img{max-width:100%;height:auto;}
img[data-tm-blocked]{display:inline-block;min-width:24px;min-height:16px;background:#eef6f0;outline:1px dashed #16a34a;color:#4b5563;font-size:12px;}
table{max-width:100%;}
pre{white-space:pre-wrap;}
</style></head><body>${body}</body></html>`;
}

export function emailCsp(allowRemote: boolean): string {
  return [
    "default-src 'none'",
    `img-src data:${allowRemote ? " https: http:" : ""}`,
    "style-src 'unsafe-inline'",
    "font-src data:",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'self'",
    "sandbox allow-same-origin allow-popups allow-popups-to-escape-sandbox",
  ].join("; ");
}
