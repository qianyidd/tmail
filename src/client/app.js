/* tmail front-end — no framework, no external deps. */
(function () {
  "use strict";

  var CFG = JSON.parse(document.getElementById("tm-config").textContent);
  var LS_ADDR = "tm-address";
  var POLL_MS = 10000;

  var $ = function (id) { return document.getElementById(id); };
  var els = {
    addr: $("addr"), copy: $("btn-copy"), domain: $("domain"), random: $("btn-random"),
    prefix: $("prefix"), prefixSuffix: $("prefix-suffix"), custom: $("btn-custom"),
    refresh: $("btn-refresh"), refreshInbox: $("btn-refresh-inbox"), clear: $("btn-clear"), inbox: $("inbox"), empty: $("empty"),
    count: $("count"), status: $("status"), notice: $("notice"), toast: $("toast"),
    sidebar: $("sidebar"), sidebarToggle: $("sidebar-toggle"), tsBox: $("ts-box"), tsWidget: $("ts-widget"),
    theme: $("theme-toggle"),
  };

  var state = {
    address: null,
    messages: [],
    known: {},
    openId: null,
    loading: false,
    humanUntil: CFG.humanUntil || 0,
    pending: null,
    tsWidgetId: null,
    tsToken: null,
    timer: null,
    unread: 0,
  };

  // ------------------------------------------------------------ utils
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    }
    (children || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }

  var toastTimer;
  function toast(msg, isErr) {
    els.toast.textContent = msg;
    els.toast.className = "toast show" + (isErr ? " err" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.className = "toast"; }, 2600);
  }

  function setStatus(msg, isErr) {
    els.status.textContent = msg;
    els.status.className = "status" + (isErr ? " err" : "");
  }

  function fmtSize(n) {
    if (!n && n !== 0) return "";
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function fmtTime(ms) {
    var d = new Date(ms), t = new Date();
    var hm = pad(d.getHours()) + ":" + pad(d.getMinutes());
    if (d.toDateString() === t.toDateString()) return hm;
    return (d.getMonth() + 1) + "-" + d.getDate() + " " + hm;
  }
  function fmtFull(ms) {
    var d = new Date(ms);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function copyText(text, label) {
    function ok() { toast((label || "内容") + "已复制"); }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else fallback();
    function fallback() {
      var ta = el("textarea", { style: "position:fixed;left:-9999px;top:0", readonly: true });
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); ok(); } catch (e) { toast("复制失败，请手动选择", true); }
      document.body.removeChild(ta);
    }
  }

  function api(method, path, body) {
    var opts = { method: method, headers: { accept: "application/json" }, credentials: "same-origin" };
    if (body !== undefined) {
      opts.headers["content-type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    return fetch(path, opts).then(function (res) {
      return res.json().catch(function () { return { ok: false, error: "bad_response", message: "服务器响应异常" }; })
        .then(function (data) {
          if (!res.ok || data.ok === false) {
            var err = new Error(data.message || ("HTTP " + res.status));
            err.code = data.error; err.status = res.status;
            throw err;
          }
          return data;
        });
    });
  }

  function mailboxPath(addr) { return "/api/mailbox/" + encodeURIComponent(addr); }

  // ------------------------------------------------------------ theme
  var THEMES = ["auto", "light", "dark"];
  var THEME_LABEL = { auto: "跟随系统", light: "浅色", dark: "深色" };
  var THEME_ICON = { auto: "◐", light: "☀", dark: "☾" };
  function currentTheme() { try { return localStorage.getItem("tm-theme") || "auto"; } catch (e) { return "auto"; } }
  function applyTheme(t) {
    if (t === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
    try { if (t === "auto") localStorage.removeItem("tm-theme"); else localStorage.setItem("tm-theme", t); } catch (e) {}
    els.theme.textContent = THEME_ICON[t];
    els.theme.title = "主题：" + THEME_LABEL[t] + "（点击切换）";
  }
  els.theme.addEventListener("click", function () {
    var t = THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length];
    applyTheme(t);
    toast("主题：" + THEME_LABEL[t]);
  });
  applyTheme(currentTheme());

  // ------------------------------------------------------------ mobile sidebar
  els.sidebarToggle.addEventListener("click", function () { setSidebar(!els.sidebar.classList.contains("open")); });
  function setSidebar(open) {
    els.sidebar.classList.toggle("open", open);
    els.sidebarToggle.setAttribute("aria-expanded", open ? "true" : "false");
    els.sidebarToggle.textContent = open ? "收起 ▴" : "更多 ▾";
  }

  // ------------------------------------------------------------ domains
  function fillDomains() {
    els.domain.innerHTML = "";
    CFG.domains.forEach(function (d) {
      els.domain.appendChild(el("option", { value: d, text: "@" + d }));
    });
    if (!CFG.domains.length) {
      els.domain.appendChild(el("option", { value: "", text: "（暂无可用域名）" }));
      els.domain.disabled = true;
      [els.random, els.custom, els.copy].forEach(function (b) { if (b) b.disabled = true; });
      showNotice("站点暂未配置可用域名，暂时无法生成邮箱地址。");
    }
  }
  function selectedDomain() { return els.domain.value || CFG.defaultDomain; }
  function updateSuffix() { if (els.prefixSuffix) els.prefixSuffix.textContent = "@" + (selectedDomain() || ""); }

  function showNotice(msg) {
    els.notice.textContent = msg;
    els.notice.hidden = !msg;
  }

  // ------------------------------------------------------------ Turnstile
  function needHuman() { return CFG.turnstile.active && Date.now() > state.humanUntil - 5000; }

  function whenTurnstile(cb, tries) {
    tries = tries || 0;
    if (window.turnstile && window.turnstile.render) return cb();
    if (tries > 100) { toast("人机验证组件加载失败，请刷新页面", true); return; }
    setTimeout(function () { whenTurnstile(cb, tries + 1); }, 100);
  }

  function showTurnstile() {
    if (!els.tsBox) return;
    els.tsBox.hidden = false;
    setSidebar(true);
    whenTurnstile(function () {
      if (state.tsWidgetId !== null) { try { window.turnstile.reset(state.tsWidgetId); } catch (e) {} return; }
      var w = els.tsWidget.clientWidth || els.sidebar.clientWidth;
      state.tsWidgetId = window.turnstile.render(els.tsWidget, {
        sitekey: CFG.turnstile.siteKey,
        theme: "auto",
        size: w >= 300 ? "flexible" : "compact",
        language: "zh-cn",
        callback: function (token) {
          state.tsToken = token;
          if (state.pending) { var a = state.pending; state.pending = null; a(); }
        },
        "expired-callback": function () { state.tsToken = null; },
        "error-callback": function () { state.tsToken = null; toast("人机验证出错，请重试", true); },
      });
    });
  }

  function hideTurnstile() { if (els.tsBox) els.tsBox.hidden = true; }

  /** Run an action that may need a Turnstile pass. `fn(token)` must return a promise. */
  function protectedAction(fn) {
    if (!needHuman()) return fn(null);
    if (state.tsToken) { var t = state.tsToken; state.tsToken = null; return fn(t); }
    state.pending = function () { var tk = state.tsToken; state.tsToken = null; fn(tk); };
    showTurnstile();
    setStatus("请先完成左侧人机验证");
    toast("请先完成人机验证");
    return Promise.resolve();
  }

  // ------------------------------------------------------------ address
  function setAddress(addr) {
    state.address = addr;
    state.messages = [];
    state.known = {};
    state.openId = null;
    els.addr.textContent = addr || "—";
    try { if (addr) localStorage.setItem(LS_ADDR, addr); } catch (e) {}
    if (addr) {
      var dom = addr.split("@")[1];
      if (CFG.domains.indexOf(dom) >= 0) els.domain.value = dom;
      updateSuffix();
    }
    renderInbox();
    loadInbox(true);
  }

  function requestAddress(prefix) {
    return protectedAction(function (token) {
      var body = { domain: selectedDomain() };
      if (prefix) body.prefix = prefix;
      if (token) body.token = token;
      setStatus("正在生成地址…");
      return api("POST", "/api/address", body).then(function (data) {
        if (data.humanUntil) state.humanUntil = data.humanUntil;
        hideTurnstile();
        setAddress(data.address);
        toast(prefix ? "已切换到自定义地址" : "已生成新地址");
      }).catch(function (e) {
        if (e.code === "turnstile_required" || e.code === "turnstile_failed") {
          state.humanUntil = 0;
          state.pending = function () { var tk = state.tsToken; state.tsToken = null; requestAddress(prefix); void tk; };
          showTurnstile();
        }
        setStatus(e.message, true);
        toast(e.message, true);
      });
    });
  }

  els.random.addEventListener("click", function () { requestAddress(null); });
  els.domain.addEventListener("change", function () { updateSuffix(); requestAddress(null); });
  if (els.custom) {
    var submitCustom = function () {
      var p = (els.prefix.value || "").trim().toLowerCase();
      els.prefix.value = p;
      if (!/^[a-z0-9]{3,30}$/.test(p)) { toast("前缀只能是 3-30 位小写字母或数字", true); els.prefix.focus(); return; }
      requestAddress(p);
    };
    els.custom.addEventListener("click", submitCustom);
    els.prefix.addEventListener("keydown", function (e) { if (e.key === "Enter") submitCustom(); });
    els.prefix.addEventListener("input", function () {
      var v = els.prefix.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 30);
      if (v !== els.prefix.value) els.prefix.value = v;
    });
  }
  els.copy.addEventListener("click", function () { if (state.address) copyText(state.address, "邮箱地址"); });

  // ------------------------------------------------------------ inbox
  function loadInbox(manual) {
    if (!state.address || state.loading) return Promise.resolve();
    state.loading = true;
    if (els.refreshInbox) { els.refreshInbox.disabled = true; els.refreshInbox.classList.add("spinning"); }
    if (manual) setStatus("正在刷新…");
    var addr = state.address;
    return api("GET", mailboxPath(addr) + "?limit=" + CFG.maxPerAddress)
      .then(function (data) {
        if (addr !== state.address) return;
        var fresh = 0;
        var firstLoad = Object.keys(state.known).length === 0 && state.messages.length === 0;
        data.messages.forEach(function (m) {
          if (!state.known[m.id]) { if (!firstLoad) { m._new = true; fresh++; } state.known[m.id] = true; }
        });
        state.messages = data.messages;
        renderInbox();
        setStatus("最后刷新 " + fmtTime(Date.now()).slice(-5) + " · 每 10 秒自动刷新");
        if (fresh > 0) {
          toast("收到 " + fresh + " 封新邮件");
          if (document.hidden) { state.unread += fresh; document.title = "(" + state.unread + ") " + CFG.siteName; }
        }
      })
      .catch(function (e) { setStatus("刷新失败：" + e.message, true); })
      .then(function () {
        state.loading = false;
        if (els.refreshInbox) { els.refreshInbox.disabled = false; els.refreshInbox.classList.remove("spinning"); }
      });
  }

  function renderInbox() {
    var list = state.messages;
    els.count.textContent = String(list.length);
    els.empty.hidden = list.length > 0;
    // keep the open item's detail node instead of rebuilding it
    var openDetail = state.openId ? els.inbox.querySelector('.mail[data-id="' + state.openId + '"] .mail-detail') : null;
    els.inbox.innerHTML = "";
    var stillOpen = false;
    list.forEach(function (m) {
      var li = renderItem(m);
      if (m.id === state.openId) {
        stillOpen = true;
        li.classList.add("open");
        li.querySelector(".mail-row").setAttribute("aria-expanded", "true");
        if (openDetail) li.appendChild(openDetail); else openMessage(li, m.id);
      }
      els.inbox.appendChild(li);
    });
    if (!stillOpen) state.openId = null;
  }

  function renderItem(m) {
    var from = m.from.name ? m.from.name + " <" + m.from.address + ">" : (m.from.address || "(未知发件人)");
    var tags = [];
    if (m.code) {
      tags.push(el("button", {
        class: "code-badge", type: "button", title: "点击复制验证码",
        onclick: function (e) { e.stopPropagation(); copyText(m.code, "验证码 " + m.code + " "); },
      }, ["验证码 " + m.code, el("span", { "aria-hidden": "true", text: "⧉" })]));
    }
    if (m.attachmentCount) tags.push(el("span", { class: "tag", text: "附件 " + m.attachmentCount }));
    if (m.hasHtml) tags.push(el("span", { class: "tag", text: "HTML" }));

    var row = el("div", {
      class: "mail-row", role: "button", tabindex: "0", "aria-expanded": "false",
      onclick: function () { toggle(li, m.id); },
      onkeydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(li, m.id); } },
    }, [
      el("span", { class: "mail-from", text: from }),
      el("span", { class: "mail-time", text: fmtTime(m.receivedAt), title: fmtFull(m.receivedAt) }),
      el("span", { class: "mail-subject", text: m.subject || "(无主题)" }),
      m.preview ? el("span", { class: "mail-preview", text: m.preview }) : null,
      tags.length ? el("span", { class: "mail-tags" }, tags) : null,
    ]);
    var li = el("li", { class: "mail" + (m._new ? " new" : ""), "data-id": m.id }, [row]);
    return li;
  }

  function toggle(li, id) {
    var wasOpen = state.openId === id;
    Array.prototype.forEach.call(els.inbox.querySelectorAll(".mail.open"), function (n) {
      n.classList.remove("open");
      n.querySelector(".mail-row").setAttribute("aria-expanded", "false");
      var d = n.querySelector(".mail-detail"); if (d) d.remove();
    });
    if (wasOpen) { state.openId = null; return; }
    state.openId = id;
    li.classList.add("open");
    li.querySelector(".mail-row").setAttribute("aria-expanded", "true");
    openMessage(li, id);
  }

  function openMessage(li, id) {
    var box = el("div", { class: "mail-detail" }, [el("p", { class: "note", text: "加载中…" })]);
    li.appendChild(box);
    api("GET", mailboxPath(state.address) + "/" + id).then(function (data) {
      box.innerHTML = "";
      renderDetail(box, data.message);
    }).catch(function (e) {
      box.innerHTML = "";
      box.appendChild(el("p", { class: "note", text: "加载失败：" + e.message }));
    });
  }

  function highlightText(container, text, code) {
    if (!code) { container.textContent = text; return; }
    var parts = text.split(code);
    parts.forEach(function (p, i) {
      container.appendChild(document.createTextNode(p));
      if (i < parts.length - 1) container.appendChild(el("mark", { class: "code-hl", text: code }));
    });
  }

  function highlightInFrame(doc, code) {
    if (!code || !doc || !doc.body) return;
    var walker = doc.createTreeWalker(doc.body, 4 /* SHOW_TEXT */, null);
    var nodes = [], n;
    while ((n = walker.nextNode())) if (n.nodeValue.indexOf(code) >= 0) nodes.push(n);
    nodes.slice(0, 20).forEach(function (node) {
      var parts = node.nodeValue.split(code);
      var frag = doc.createDocumentFragment();
      parts.forEach(function (p, i) {
        frag.appendChild(doc.createTextNode(p));
        if (i < parts.length - 1) {
          var mk = doc.createElement("mark");
          mk.textContent = code;
          mk.setAttribute("style", "background:#fde047;color:#111;font-weight:700;padding:0 2px");
          frag.appendChild(mk);
        }
      });
      node.parentNode.replaceChild(frag, node);
    });
  }

  function renderDetail(box, msg) {
    var from = msg.from.name ? msg.from.name + " <" + msg.from.address + ">" : msg.from.address;
    box.appendChild(el("h3", { class: "detail-subject", text: msg.subject || "(无主题)" }));
    box.appendChild(el("dl", { class: "detail-meta" }, [
      el("dt", { text: "发件人" }), el("dd", { text: from || "(未知)" }),
      el("dt", { text: "收件人" }), el("dd", { text: msg.address }),
      el("dt", { text: "时间" }), el("dd", { text: fmtFull(msg.receivedAt) }),
      el("dt", { text: "大小" }), el("dd", { text: fmtSize(msg.size) + " · " + fmtFull(msg.expiresAt) + " 过期" }),
    ]));

    if (msg.code) {
      box.appendChild(el("div", { class: "code-box" }, [
        el("span", { class: "label", text: "验证码" }),
        el("strong", { class: "code-value", text: msg.code }),
        el("button", { class: "btn btn-primary", type: "button", text: "复制验证码", onclick: function () { copyText(msg.code, "验证码"); } }),
      ]));
    }

    var view = msg.hasHtml ? "html" : "text";
    var remote = false;
    var bodyWrap = el("div", { class: "detail-body" });

    var tabHtml = el("button", { class: "btn btn-sm", type: "button", text: "HTML", onclick: function () { view = "html"; draw(); } });
    var tabText = el("button", { class: "btn btn-sm", type: "button", text: "纯文本", onclick: function () { view = "text"; draw(); } });
    var remoteBtn = null;
    if (msg.hasHtml && msg.remoteImages > 0) {
      remoteBtn = el("button", {
        class: "btn btn-sm", type: "button", text: "加载远程图片 (" + msg.remoteImages + ")",
        title: "远程图片可能用于追踪你是否打开了邮件",
        onclick: function () { remote = true; remoteBtn.disabled = true; remoteBtn.textContent = "已加载远程图片"; view = "html"; draw(); },
      });
    }
    var delBtn = el("button", {
      class: "btn btn-sm btn-danger", type: "button", text: "删除",
      onclick: function () {
        if (!confirm("确定删除这封邮件？")) return;
        api("DELETE", mailboxPath(state.address) + "/" + msg.id).then(function () {
          state.openId = null;
          state.messages = state.messages.filter(function (m) { return m.id !== msg.id; });
          renderInbox();
          toast("已删除");
        }).catch(function (e) { toast(e.message, true); });
      },
    });

    box.appendChild(el("div", { class: "detail-bar" }, [
      msg.hasHtml ? el("span", { class: "tabs" }, [tabHtml, tabText]) : null,
      remoteBtn,
      msg.hasHtml && msg.remoteImages > 0 ? el("span", { class: "remote-hint", text: "已默认拦截远程图片" }) : null,
      el("span", { class: "spacer" }),
      delBtn,
    ]));
    box.appendChild(bodyWrap);

    function draw() {
      tabHtml.classList.toggle("active", view === "html");
      tabText.classList.toggle("active", view === "text");
      bodyWrap.innerHTML = "";
      if (view === "html") {
        var frame = el("iframe", {
          sandbox: "allow-same-origin allow-popups allow-popups-to-escape-sandbox",
          referrerpolicy: "no-referrer",
          title: "邮件内容",
          src: mailboxPath(state.address) + "/" + msg.id + "/html" + (remote ? "?remote=1" : ""),
        });
        frame.addEventListener("load", function () {
          try {
            var doc = frame.contentDocument;
            highlightInFrame(doc, msg.code);
            var fit = function () { frame.style.height = Math.min(Math.max(doc.documentElement.scrollHeight, 160), 20000) + "px"; };
            fit();
            setTimeout(fit, 300);
            setTimeout(fit, 1500);
          } catch (e) { frame.style.height = "600px"; }
        });
        bodyWrap.appendChild(el("div", { class: "frame-wrap" }, [frame]));
      } else {
        var pre = el("pre", { class: "text-body" });
        highlightText(pre, msg.text || "(无纯文本内容)", msg.code);
        bodyWrap.appendChild(pre);
      }
    }
    draw();

    if (msg.attachments && msg.attachments.length) {
      box.appendChild(el("div", { class: "attachments" }, [
        el("span", { class: "label", text: "附件 " + msg.attachments.length + " 个（仅显示文件名和大小，不提供下载）" }),
        el("ul", null, msg.attachments.map(function (a) {
          return el("li", null, [
            el("span", { class: "att-name", text: "📎 " + a.filename + (a.inline ? "（内嵌）" : "") }),
            el("span", { class: "att-size", text: fmtSize(a.size) }),
          ]);
        })),
      ]));
    }
  }

  els.refresh.addEventListener("click", function () { loadInbox(true); });
  if (els.refreshInbox) els.refreshInbox.addEventListener("click", function () { loadInbox(true); });
  els.clear.addEventListener("click", function () {
    if (!state.address || !state.messages.length) { toast("收件箱已经是空的"); return; }
    if (!confirm("确定清空 " + state.address + " 的全部邮件？")) return;
    api("DELETE", mailboxPath(state.address)).then(function (d) {
      state.messages = []; state.openId = null; renderInbox();
      toast("已清空 " + d.deleted + " 封邮件");
    }).catch(function (e) { toast(e.message, true); });
  });

  // ------------------------------------------------------------ polling
  function schedule() {
    clearInterval(state.timer);
    state.timer = setInterval(function () { if (!document.hidden) loadInbox(false); }, POLL_MS);
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) {
      state.unread = 0;
      document.title = CFG.siteName;
      loadInbox(false);
    }
  });

  // ------------------------------------------------------------ boot
  fillDomains();
  updateSuffix();
  if (CFG.domains.length) {
    var saved = null;
    try { saved = localStorage.getItem(LS_ADDR); } catch (e) {}
    var savedDomain = saved && saved.indexOf("@") > 0 ? saved.split("@")[1] : null;
    if (saved && CFG.domains.indexOf(savedDomain) >= 0) {
      setAddress(saved);
    } else {
      if (els.domain && CFG.defaultDomain) els.domain.value = CFG.defaultDomain;
      updateSuffix();
      if (needHuman()) setStatus("完成左侧人机验证后将自动生成邮箱地址");
      requestAddress(null);
    }
  } else {
    setStatus("暂无可用域名", true);
  }
  schedule();
})();
