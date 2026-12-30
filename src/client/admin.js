/* tmail admin UI — single-admin panel at /admin. */
(function () {
  "use strict";

  var MAX_BG_SIDE = 1920;
  var MAX_BG_BYTES = 1024 * 1024;
  var WEBP_QUALITY = 0.8;

  var $ = function (id) { return document.getElementById(id); };
  var root = $("admin-root");
  var btnLogout = $("btn-logout");
  var btnTheme = $("theme-toggle");
  var toastEl = $("toast");

  var state = null;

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
    (children || []).forEach(function (c) {
      if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return n;
  }

  var toastTimer;
  function toast(msg, isErr) {
    toastEl.textContent = msg;
    toastEl.className = "toast show" + (isErr ? " err" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.className = "toast"; }, 3000);
  }

  function fmtSize(n) {
    if (!n && n !== 0) return "0 B";
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }

  function api(method, path, body, rawContentType) {
    var opts = { method: method, headers: { accept: "application/json" }, credentials: "same-origin" };
    if (body !== undefined) {
      if (rawContentType) {
        opts.headers["content-type"] = rawContentType;
        opts.body = body;
      } else {
        opts.headers["content-type"] = "application/json";
        opts.body = JSON.stringify(body);
      }
    }
    return fetch(path, opts).then(function (res) {
      return res.json().catch(function () { return { ok: false, error: "bad_response", message: "服务器响应异常" }; })
        .then(function (data) {
          if (res.status === 401 && path !== "/admin/api/login") {
            renderLogin([]);
          }
          if (!res.ok || data.ok === false) {
            var err = new Error(data.message || ("HTTP " + res.status));
            err.code = data.error; err.status = res.status;
            throw err;
          }
          return data;
        });
    });
  }

  // ------------------------------------------------------------ theme
  var THEMES = ["auto", "light", "dark"];
  var THEME_LABEL = { auto: "跟随系统", light: "浅色", dark: "深色" };
  var THEME_ICON = { auto: "◐", light: "☀", dark: "☾" };
  function currentTheme() { try { return localStorage.getItem("tm-theme") || "auto"; } catch (e) { return "auto"; } }
  function applyTheme(t) {
    if (t === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
    try { if (t === "auto") localStorage.removeItem("tm-theme"); else localStorage.setItem("tm-theme", t); } catch (e) {}
    btnTheme.textContent = THEME_ICON[t];
    btnTheme.title = "主题：" + THEME_LABEL[t] + "（点击切换）";
  }
  btnTheme.addEventListener("click", function () {
    var t = THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length];
    applyTheme(t);
    toast("主题：" + THEME_LABEL[t]);
  });
  applyTheme(currentTheme());

  btnLogout.addEventListener("click", function () {
    api("POST", "/admin/api/logout").then(function () {
      state = null;
      btnLogout.hidden = true;
      renderLogin([]);
      toast("已退出登录");
    }).catch(function (e) { toast(e.message, true); });
  });

  // ------------------------------------------------------------ login view
  function renderLogin(configErrors) {
    btnLogout.hidden = true;
    root.innerHTML = "";
    var pwInput = el("input", {
      class: "input", id: "login-pw", type: "password", autocomplete: "current-password",
      placeholder: "请输入管理员密码", required: true,
    });
    var submitBtn = el("button", { class: "btn btn-primary btn-block", type: "submit", text: "登录" });
    var errBox = el("p", { class: "note", style: "color:var(--danger)", hidden: true });

    var form = el("form", {
      onsubmit: function (e) {
        e.preventDefault();
        var pw = pwInput.value;
        if (!pw) { pwInput.focus(); return; }
        submitBtn.disabled = true;
        errBox.hidden = true;
        api("POST", "/admin/api/login", { password: pw })
          .then(function () { return loadDashboard(); })
          .catch(function (err) {
            errBox.textContent = err.message;
            errBox.hidden = false;
            pwInput.select();
          })
          .then(function () { submitBtn.disabled = false; });
      },
    }, [
      el("div", { class: "field" }, [
        el("label", { class: "label", for: "login-pw", text: "管理员密码（环境变量 ADMIN_PASSWORD）" }),
        pwInput,
      ]),
      submitBtn,
      errBox,
    ]);

    if (configErrors && configErrors.length) {
      root.appendChild(renderErrorsBox(configErrors));
    }
    root.appendChild(el("section", { class: "panel pad login-box" }, [
      el("h2", { class: "card-title", text: "管理员登录" }),
      form,
    ]));
    pwInput.focus();
  }

  function renderErrorsBox(errors) {
    return el("div", { class: "panel errors" }, [
      el("h3", { text: "配置提醒" }),
      el("ul", null, errors.map(function (msg) { return el("li", { text: msg }); })),
    ]);
  }

  // ------------------------------------------------------------ image compression (canvas -> WebP 0.8, max 1920, <= 1MB)
  function compressToWebP(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth || img.width;
        var h = img.naturalHeight || img.height;
        if (!w || !h) return reject(new Error("无法读取图片尺寸"));
        var scale = Math.min(1, MAX_BG_SIDE / Math.max(w, h));
        var tw = Math.max(1, Math.round(w * scale));
        var th = Math.max(1, Math.round(h * scale));
        var canvas = document.createElement("canvas");
        canvas.width = tw;
        canvas.height = th;
        var ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("浏览器不支持 Canvas 绘图"));
        ctx.drawImage(img, 0, 0, tw, th);
        canvas.toBlob(function (blob) {
          if (!blob) return reject(new Error("图片压缩失败"));
          if (blob.type !== "image/webp") {
            return reject(new Error("当前浏览器不支持导出 WebP，请更换现代浏览器"));
          }
          if (blob.size > MAX_BG_BYTES) {
            return reject(new Error("压缩后仍有 " + fmtSize(blob.size) + "，超过 1 MB 上限，请换一张更简单的图片"));
          }
          resolve({ blob: blob, width: tw, height: th });
        }, "image/webp", WEBP_QUALITY);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("图片解码失败，请选择有效的图片文件"));
      };
      img.src = url;
    });
  }

  // ------------------------------------------------------------ dashboard
  function loadDashboard() {
    return api("GET", "/admin/api/state").then(function (data) {
      state = data;
      btnLogout.hidden = false;
      renderDashboard();
    });
  }

  function renderDashboard() {
    var d = state;
    var s = d.settings;
    root.innerHTML = "";

    if (d.errors && d.errors.length) {
      root.appendChild(renderErrorsBox(d.errors));
    }

    // ---- Stats & maintenance ----
    var btnClean = el("button", {
      class: "btn btn-sm", type: "button", text: "立即清理过期邮件",
      onclick: function () {
        btnClean.disabled = true;
        api("POST", "/admin/api/cleanup").then(function (ns) {
          state = ns; renderDashboard(); toast("清理完成");
        }).catch(function (e) { toast(e.message, true); btnClean.disabled = false; });
      },
    });
    root.appendChild(el("section", { class: "panel pad" }, [
      el("div", { class: "card-title" }, [el("span", { text: "运行概览" }), btnClean]),
      el("div", { class: "stats" }, [
        el("div", null, [el("strong", { text: String(d.stats.messages) }), el("span", { class: "note", text: "有效邮件" })]),
        el("div", null, [el("strong", { text: String(d.stats.addresses) }), el("span", { class: "note", text: "活跃邮箱" })]),
        el("div", null, [el("strong", { text: fmtSize(d.stats.bytes) }), el("span", { class: "note", text: "邮件占用" })]),
        el("div", null, [el("strong", { text: String(d.domains.filter(function (x) { return x.enabled; }).length) + " / " + d.domains.length }), el("span", { class: "note", text: "启用域名" })]),
      ]),
    ]));

    var grid = el("div", { class: "admin-grid" });
    grid.appendChild(buildSiteCard(s, d.limits));
    grid.appendChild(buildSecurityCard(s, d.turnstile));
    grid.appendChild(buildBackgroundCard(s, d.background));
    grid.appendChild(buildDomainsCard(d.domains));
    root.appendChild(grid);
  }

  function buildSiteCard(s, limits) {
    var inName = el("input", { class: "input", type: "text", maxlength: String(limits.siteName), value: s.siteName });
    var inSub = el("input", { class: "input", type: "text", maxlength: String(limits.siteSubtitle), value: s.siteSubtitle });
    var inRet = el("input", { class: "input", type: "number", min: String(limits.retentionHours[0]), max: String(limits.retentionHours[1]), value: String(s.retentionHours) });
    var inMax = el("input", { class: "input", type: "number", min: String(limits.maxPerAddress[0]), max: String(limits.maxPerAddress[1]), value: String(s.maxPerAddress) });
    var inKB = el("input", { class: "input", type: "number", min: String(limits.maxMessageKB[0]), max: String(limits.maxMessageKB[1]), value: String(s.maxMessageKB) });
    var saveBtn = el("button", { class: "btn btn-primary", type: "submit", text: "保存设置" });

    var form = el("form", {
      onsubmit: function (e) {
        e.preventDefault();
        saveBtn.disabled = true;
        api("PUT", "/admin/api/settings", {
          siteName: inName.value.trim(),
          siteSubtitle: inSub.value.trim(),
          retentionHours: Number(inRet.value),
          maxPerAddress: Number(inMax.value),
          maxMessageKB: Number(inKB.value),
        }).then(function (ns) {
          state = ns; renderDashboard(); toast("站点与邮件设置已生效");
        }).catch(function (err) { toast(err.message, true); saveBtn.disabled = false; });
      },
    }, [
      el("div", { class: "field" }, [el("label", { class: "label", text: "网站名" }), inName]),
      el("div", { class: "field" }, [el("label", { class: "label", text: "副标题" }), inSub]),
      el("div", { class: "num-grid" }, [
        el("div", { class: "field" }, [el("label", { class: "label", text: "保留时长（小时）" }), inRet]),
        el("div", { class: "field" }, [el("label", { class: "label", text: "每地址最多封数" }), inMax]),
        el("div", { class: "field" }, [el("label", { class: "label", text: "单封上限（KB）" }), inKB]),
      ]),
      saveBtn,
    ]);

    return el("section", { class: "panel pad" }, [
      el("h2", { class: "card-title" }, [el("span", { text: "站点与收信限额" }), el("small", { text: "保存后立即生效" })]),
      form,
    ]);
  }

  function buildSecurityCard(s, ts) {
    var chkCustom = el("input", { type: "checkbox", checked: s.customPrefixEnabled });
    var chkTs = el("input", { type: "checkbox", checked: s.turnstileEnabled });
    var inKey = el("input", { class: "input mono", type: "text", maxlength: "100", value: s.turnstileSiteKey, placeholder: "0x4AAAAAAA..." });
    var saveBtn = el("button", { class: "btn btn-primary", type: "submit", text: "保存开关与验证设置" });

    var form = el("form", {
      onsubmit: function (e) {
        e.preventDefault();
        saveBtn.disabled = true;
        api("PUT", "/admin/api/settings", {
          customPrefixEnabled: chkCustom.checked,
          turnstileEnabled: chkTs.checked,
          turnstileSiteKey: inKey.value.trim(),
        }).then(function (ns) {
          state = ns; renderDashboard(); toast("开关与验证设置已生效");
        }).catch(function (err) { toast(err.message, true); saveBtn.disabled = false; });
      },
    }, [
      el("label", { class: "switch" }, [chkCustom, el("span", { text: "允许自定义邮箱前缀（3-30 位小写字母/数字，关闭时 API 同步拒绝）" })]),
      el("label", { class: "switch" }, [chkTs, el("span", { text: "开启 Cloudflare Turnstile 人机验证（生成/设置地址时验一次，记住 30 分钟）" })]),
      el("div", { class: "field" }, [
        el("label", { class: "label", text: "Turnstile Site Key（公开密钥）" }),
        inKey,
      ]),
      el("p", { class: "note secret-hint" }, [
        "Secret Key 状态：",
        s.turnstileSecretConfigured
          ? el("span", { class: "pill pill-on", text: "已在环境变量配置（不回显）" })
          : el("span", { class: "pill pill-off", text: "未配置 TURNSTILE_SECRET_KEY" }),
      ]),
      ts.error ? el("p", { class: "note note-warn", text: ts.error }) : null,
      el("div", { class: "field" }, [saveBtn]),
    ]);

    return el("section", { class: "panel pad" }, [
      el("h2", { class: "card-title" }, [el("span", { text: "功能开关与 Turnstile" })]),
      form,
    ]);
  }

  function buildBackgroundCard(s, bg) {
    var preview = el("div", { class: "bg-preview" });
    var previewLabel = el("span", { text: bg ? ("自定义背景 · " + fmtSize(bg.size)) : "当前使用默认绿色渐变" });
    if (bg) {
      preview.style.backgroundImage = "url('" + bg.url + "')";
      preview.style.opacity = String(s.bgOpacity / 100);
    }
    preview.appendChild(previewLabel);

    var fileInput = el("input", { type: "file", accept: "image/*", hidden: true });
    var btnPick = el("button", { class: "btn btn-primary", type: "button", text: bg ? "更换背景图" : "上传背景图", onclick: function () { fileInput.click(); } });
    var btnDel = el("button", {
      class: "btn btn-danger", type: "button", text: "删除背景图", disabled: !bg,
      onclick: function () {
        if (!confirm("确定删除自定义背景图，恢复默认绿色渐变？")) return;
        btnDel.disabled = true;
        api("DELETE", "/admin/api/background").then(function (ns) {
          state = ns; renderDashboard(); toast("已恢复默认背景");
        }).catch(function (err) { toast(err.message, true); btnDel.disabled = false; });
      },
    });

    fileInput.addEventListener("change", function () {
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!file) return;
      btnPick.disabled = true;
      btnPick.textContent = "压缩上传中…";
      compressToWebP(file)
        .then(function (res) {
          return api("PUT", "/admin/api/background", res.blob, "image/webp").then(function (ns) {
            state = ns; renderDashboard();
            toast("背景图已更新（" + res.width + "×" + res.height + "，" + fmtSize(res.blob.size) + "）");
          });
        })
        .catch(function (err) {
          toast(err.message, true);
          btnPick.disabled = false;
          btnPick.textContent = bg ? "更换背景图" : "上传背景图";
        });
    });

    var range = el("input", { type: "range", min: "0", max: "100", value: String(s.bgOpacity) });
    var out = el("output", { text: s.bgOpacity + "%" });
    var btnOp = el("button", {
      class: "btn btn-sm", type: "button", text: "保存不透明度",
      onclick: function () {
        btnOp.disabled = true;
        api("PUT", "/admin/api/settings", { bgOpacity: Number(range.value) }).then(function (ns) {
          state = ns; renderDashboard(); toast("背景不透明度已保存");
        }).catch(function (err) { toast(err.message, true); btnOp.disabled = false; });
      },
    });
    range.addEventListener("input", function () {
      out.textContent = range.value + "%";
      if (bg) preview.style.opacity = String(Number(range.value) / 100);
    });

    return el("section", { class: "panel pad" }, [
      el("h2", { class: "card-title" }, [el("span", { text: "背景图设置" }), el("small", { text: "前端自动压至 ≤1920px WebP" })]),
      preview,
      fileInput,
      el("div", { class: "btn-row" }, [btnPick, btnDel]),
      el("p", { class: "note", text: "上传时浏览器自动缩放（最长边 ≤ 1920px）并转 WebP（质量 0.8），超过 1 MB 将拒绝；服务端二次校验后存入 D1。" }),
      el("div", { class: "field" }, [
        el("label", { class: "label", text: "背景不透明度（0% - 100%）" }),
        el("div", { class: "range-row" }, [range, out, btnOp]),
      ]),
    ]);
  }

  function buildDomainsCard(domains) {
    var inDom = el("input", { class: "input mono", type: "text", placeholder: "例如 mail.example.com" });
    var btnAdd = el("button", { class: "btn btn-primary", type: "submit", text: "添加" });
    var addForm = el("form", {
      class: "btn-row",
      onsubmit: function (e) {
        e.preventDefault();
        var dom = inDom.value.trim();
        if (!dom) { inDom.focus(); return; }
        btnAdd.disabled = true;
        api("POST", "/admin/api/domains", { domain: dom }).then(function (ns) {
          state = ns; renderDashboard(); toast("已添加域名 " + dom);
        }).catch(function (err) { toast(err.message, true); btnAdd.disabled = false; });
      },
    }, [inDom, btnAdd]);
    btnAdd.style.flex = "none";

    var tbody = el("tbody", null, domains.length ? domains.map(function (item) {
      var badges = [];
      if (item.isDefault) badges.push(el("span", { class: "pill pill-def", text: "默认" }));
      badges.push(el("span", { class: "pill " + (item.enabled ? "pill-on" : "pill-off"), text: item.enabled ? "已启用" : "已停用" }));

      var actToggle = el("button", {
        class: "btn btn-sm", type: "button", text: item.enabled ? "停用" : "启用",
        disabled: item.isDefault && item.enabled,
        title: item.isDefault ? "默认域名不能直接停用" : "",
        onclick: function () {
          api("PATCH", "/admin/api/domains/" + item.id, { enabled: !item.enabled }).then(function (ns) {
            state = ns; renderDashboard(); toast(item.domain + (item.enabled ? " 已停用" : " 已启用"));
          }).catch(function (err) { toast(err.message, true); });
        },
      });
      var actDef = el("button", {
        class: "btn btn-sm", type: "button", text: "设为默认", disabled: item.isDefault,
        onclick: function () {
          api("PATCH", "/admin/api/domains/" + item.id, { isDefault: true }).then(function (ns) {
            state = ns; renderDashboard(); toast("已将 " + item.domain + " 设为默认域名");
          }).catch(function (err) { toast(err.message, true); });
        },
      });
      var actDel = el("button", {
        class: "btn btn-sm btn-danger", type: "button", text: "删除",
        onclick: function () {
          if (!confirm("确定删除域名 " + item.domain + "？已收邮件不会被删除，但之后不再接收发往该域名的信。")) return;
          api("DELETE", "/admin/api/domains/" + item.id).then(function (ns) {
            state = ns; renderDashboard(); toast("已删除域名 " + item.domain);
          }).catch(function (err) { toast(err.message, true); });
        },
      });

      return el("tr", null, [
        el("td", null, [el("div", { class: "domain-name", text: item.domain }), el("div", { style: "display:flex;gap:4px;margin-top:4px" }, badges)]),
        el("td", { class: "actions" }, [actDef, actToggle, actDel]),
      ]);
    }) : [el("tr", null, [el("td", { colspan: "2", class: "note", text: "暂无域名，请先在上方添加。" })])]);

    return el("section", { class: "panel pad" }, [
      el("h2", { class: "card-title" }, [el("span", { text: "域名管理" })]),
      el("p", {
        class: "note note-warn",
        text: "提示：在这里添加域名不等于能收信！每个新域名都还需要在 Cloudflare 控制台手动开启 Email Routing，并将 Catch-all 地址动作指向本 Worker。",
      }),
      addForm,
      el("table", { class: "table" }, [
        el("thead", null, [el("tr", null, [el("th", { text: "域名 / 状态" }), el("th", { style: "text-align:right", text: "操作" })])]),
        tbody,
      ]),
    ]);
  }

  // ------------------------------------------------------------ boot
  api("GET", "/admin/api/session").then(function (res) {
    if (res.loggedIn) return loadDashboard();
    renderLogin(res.configErrors || []);
  }).catch(function (e) {
    root.innerHTML = "";
    root.appendChild(renderErrorsBox(["无法连接后台接口：" + e.message]));
  });
})();
