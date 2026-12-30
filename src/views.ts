import { ASSET_VERSION } from "./generated/client-assets";
import { escapeHtml, scriptJson } from "./util";

type PublicConfig = {
  siteName: string;
  siteSubtitle: string;
  domains: string[];
  defaultDomain: string | null;
  customPrefix: boolean;
  turnstile: { active: boolean; siteKey: string };
  humanUntil: number;
  retentionHours: number;
  maxPerAddress: number;
  maxMessageKB: number;
  background: { url: string; opacity: number } | null;
};

const THEME_BOOT = `(function(){try{var p=localStorage.getItem('tm-theme');if(p==='light'||p==='dark')document.documentElement.setAttribute('data-theme',p);}catch(e){}})();`;

const FAVICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#2e5c3e"/><path d="M6 10h20v13H6z" fill="none" stroke="#fff" stroke-width="2"/><path d="M6 10l10 8 10-8" fill="none" stroke="#fff" stroke-width="2"/></svg>`,
  );

function backgroundLayer(bg: PublicConfig["background"]): string {
  if (!bg) return `<div class="bg-layer bg-default" aria-hidden="true"></div>`;
  const op = Math.min(100, Math.max(0, bg.opacity)) / 100;
  return `<div class="bg-layer bg-image" aria-hidden="true" style="background-image:url('${escapeHtml(bg.url)}');opacity:${op}"></div>`;
}

export function pageCsp(nonce: string, turnstile: boolean, extraImg = ""): string {
  const cf = turnstile ? " https://challenges.cloudflare.com" : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${cf}`,
    `frame-src 'self'${cf}`,
    `img-src 'self' data:${extraImg}`,
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self'${cf}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function renderIndex(cfg: PublicConfig, nonce: string): string {
  const name = escapeHtml(cfg.siteName);
  const sub = escapeHtml(cfg.siteSubtitle);
  const customBlock = cfg.customPrefix
    ? `
      <div class="field">
        <label class="label" for="prefix">自定义前缀</label>
        <div class="input-group">
          <input id="prefix" class="input mono" type="text" inputmode="latin" autocomplete="off" autocapitalize="off" spellcheck="false"
                 maxlength="30" placeholder="3-30 位小写字母/数字">
          <span class="input-suffix mono" id="prefix-suffix">@</span>
        </div>
        <button id="btn-custom" class="btn btn-block" type="button">使用此前缀</button>
        <p class="note note-warn">⚠ 自定义地址任何知道它的人都能看信，请勿用于重要账号。</p>
      </div>`
    : "";
  const tsBlock = cfg.turnstile.active
    ? `
      <div id="ts-box" class="ts-box" hidden>
        <div class="label">人机验证</div>
        <div id="ts-widget" class="ts-widget"></div>
        <p class="note">生成或设置地址前需要验证，通过后 30 分钟内不再重复验证。</p>
      </div>`
    : "";
  const tsScript = cfg.turnstile.active
    ? `<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>`
    : "";

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${name}</title>
<meta name="description" content="${sub}">
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="/assets/style.css?v=${ASSET_VERSION}">
<script nonce="${nonce}">${THEME_BOOT}</script>
<script id="tm-config" type="application/json">${scriptJson(cfg)}</script>
${tsScript}
</head>
<body class="${cfg.background ? "has-custom-bg" : ""}">
${backgroundLayer(cfg.background)}
<div class="shell">
  <header class="site-header panel">
    <div class="brand">
      <h1 class="site-name"><span class="brand-mark" aria-hidden="true">✳</span>${name}</h1>
      ${sub ? `<p class="site-subtitle">${sub}</p>` : ""}
    </div>
    <button id="theme-toggle" class="btn btn-icon" type="button" title="主题：跟随系统" aria-label="切换主题">◐</button>
  </header>

  <div class="layout">
    <aside class="sidebar panel" id="sidebar">
      <div class="addr-box">
        <div class="label">当前邮箱</div>
        <div id="addr" class="addr mono" aria-live="polite">—</div>
        <div class="btn-row">
          <button id="btn-copy" class="btn btn-primary" type="button">复制地址</button>
          <button id="sidebar-toggle" class="btn only-mobile" type="button" aria-expanded="false" aria-controls="sidebar-more">更多 ▾</button>
        </div>
      </div>
      <div id="sidebar-more" class="sidebar-more">
        <div class="field">
          <label class="label" for="domain">域名</label>
          <select id="domain" class="input"></select>
        </div>
        <button id="btn-random" class="btn btn-primary btn-block" type="button">随机生成</button>
        ${customBlock}
        <div class="btn-row">
          <button id="btn-refresh" class="btn" type="button">刷新</button>
          <button id="btn-clear" class="btn btn-danger" type="button">清空</button>
        </div>
        ${tsBlock}
        <p class="note meta-info">邮件保留 ${cfg.retentionHours} 小时 · 每个地址最多 ${cfg.maxPerAddress} 封 · 只收不发</p>
      </div>
    </aside>

    <main class="main panel">
      <div class="main-head">
        <h2>收件箱 <span id="count" class="count">0</span></h2>
        <div class="main-head-right">
          <span id="status" class="status">准备中…</span>
          <button id="btn-refresh-inbox" class="btn btn-sm btn-refresh" type="button" title="立即刷新收件箱"><span class="refresh-icon" aria-hidden="true">↻</span>刷新</button>
        </div>
      </div>
      <div id="notice" class="notice" hidden></div>
      <ul id="inbox" class="inbox"></ul>
      <div id="empty" class="empty">
        <p>还没有邮件。</p>
        <p class="note">把左侧地址填到需要验证的网站，新邮件会自动出现在这里（每 10 秒刷新一次）。</p>
      </div>
    </main>
  </div>
</div>
<div id="toast" class="toast" role="status" aria-live="polite"></div>
<script src="/assets/app.js?v=${ASSET_VERSION}" defer></script>
</body>
</html>`;
}

export function renderAdmin(nonce: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="robots" content="noindex, nofollow">
<title>管理后台</title>
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="/assets/style.css?v=${ASSET_VERSION}">
<script nonce="${nonce}">${THEME_BOOT}</script>
</head>
<body class="admin">
<div class="bg-layer bg-default" aria-hidden="true"></div>
<div class="shell">
  <header class="site-header panel">
    <div class="brand"><h1 class="site-name">管理后台</h1><p class="site-subtitle">站点设置 · 域名 · 背景 · 人机验证</p></div>
    <div class="btn-row">
      <button id="theme-toggle" class="btn btn-icon" type="button" title="主题：跟随系统" aria-label="切换主题">◐</button>
      <button id="btn-logout" class="btn" type="button" hidden>退出登录</button>
    </div>
  </header>
  <main id="admin-root" class="admin-root"><div class="panel pad">加载中…</div></main>
</div>
<div id="toast" class="toast" role="status" aria-live="polite"></div>
<script src="/assets/admin.js?v=${ASSET_VERSION}" defer></script>
</body>
</html>`;
}
