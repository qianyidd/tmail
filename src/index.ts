import type { Env } from "./env";
import { handleAdminApi, serveBackground } from "./admin";
import { handleApi, publicConfig } from "./api";
import { ADMIN_JS, APP_JS, STYLE_CSS } from "./generated/client-assets";
import { cleanup, handleEmail } from "./mail";
import { loadSettings, turnstileState } from "./settings";
import { errorResponse, randomId } from "./util";
import { pageCsp, renderAdmin, renderIndex } from "./views";

const BASE_SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "cross-origin-opener-policy": "same-origin",
  "strict-transport-security": "max-age=31536000",
};

function withSecurity(res: Response): Response {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(BASE_SECURITY_HEADERS)) if (!r.headers.has(k)) r.headers.set(k, v);
  return r;
}

function html(body: string, csp: string, extra: Record<string, string> = {}): Response {
  return new Response(body, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": csp,
      "x-frame-options": "DENY",
      ...extra,
    },
  });
}

function asset(body: string, type: string, url: URL): Response {
  const versioned = url.searchParams.has("v");
  return new Response(body, {
    headers: {
      "content-type": `${type}; charset=utf-8`,
      "cache-control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300",
    },
  });
}

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const p = url.pathname;
  const m = req.method;

  if (p.startsWith("/api/")) return handleApi(req, env, url);
  if (p.startsWith("/admin/api/")) return handleAdminApi(req, env, url);

  if (m === "GET" || m === "HEAD") {
    switch (p) {
      case "/": {
        const settings = await loadSettings(env);
        const cfg = await publicConfig(env, req, settings);
        const nonce = randomId(16);
        return html(renderIndex(cfg, nonce), pageCsp(nonce, turnstileState(env, settings).active));
      }
      case "/admin":
      case "/admin/": {
        const nonce = randomId(16);
        return html(renderAdmin(nonce), pageCsp(nonce, false, " blob:"), { "x-robots-tag": "noindex, nofollow" });
      }
      case "/assets/app.js":
        return asset(APP_JS, "text/javascript", url);
      case "/assets/admin.js":
        return asset(ADMIN_JS, "text/javascript", url);
      case "/assets/style.css":
        return asset(STYLE_CSS, "text/css", url);
      case "/background.webp":
        return serveBackground(req, env, url);
      case "/robots.txt":
        return new Response("User-agent: *\nDisallow: /api/\nDisallow: /admin\n", { headers: { "content-type": "text/plain" } });
      case "/favicon.ico":
        return new Response(null, { status: 204 });
    }
  }
  return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return withSecurity(await route(req, env));
    } catch (e) {
      return withSecurity(errorResponse(e));
    }
  },

  async email(message: ForwardableEmailMessage, env: Env): Promise<void> {
    await handleEmail(message, env);
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(cleanup(env));
  },
} satisfies ExportedHandler<Env>;
