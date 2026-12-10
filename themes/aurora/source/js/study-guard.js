/* ============================================
   Leo's Blog · 学习空间登录门禁
   未登录访问 /study/ 及其子页面时，只显示登录引导，
   页面内容不渲染给未登录用户；登录后自动放行。
   依赖 /js/auth.js（window.LeoAuth）与 /css/auth.css
   ============================================ */
(function () {
  "use strict";

  var GATE_ID = "sgGate";
  var state = { checked: false, user: null, revealed: false, redirecting: false };

  /* 首屏先藏住内容，避免未登录时闪一下正文 */
  var style = document.createElement("style");
  style.textContent =
    "html.sg-pending body{visibility:hidden!important}" +
    "html.sg-lock body{overflow:hidden!important}";
  (document.head || document.documentElement).appendChild(style);
  document.documentElement.classList.add("sg-pending");

  /* 校验登录状态期间的过渡屏，避免出现空白页 */
  function showBoot(text) {
    if (document.getElementById("sgBoot")) return;
    var dark = false;
    try {
      var t = document.documentElement.getAttribute("data-theme");
      dark = t === "dark" ||
        (!t && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    } catch (e) {}
    var b = document.createElement("div");
    b.id = "sgBoot";
    b.style.cssText =
      "position:fixed;inset:0;z-index:149;display:flex;align-items:center;justify-content:center;" +
      "font:13px/1.7 -apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;" +
      "background:" + (dark ? "#141210" : "#f7f5f1") + ";color:" + (dark ? "#a29a8e" : "#706f6b") + ";";
    b.textContent = text || "正在验证登录状态…";
    document.documentElement.appendChild(b);
  }

  function hideBoot() {
    var b = document.getElementById("sgBoot");
    if (b && b.parentNode) b.parentNode.removeChild(b);
  }

  showBoot();

  function ensureAuthCss() {
    if (document.querySelector('link[href*="auth.css"]')) return;
    var l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "/css/auth.css";
    document.head.appendChild(l);
  }

  function ensureAuthJs() {
    if (window.LeoAuth) return Promise.resolve(window.LeoAuth);
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "/js/auth.js";
      s.async = true;
      s.onload = function () {
        window.LeoAuth ? resolve(window.LeoAuth) : reject(new Error("auth.js 未初始化"));
      };
      s.onerror = function () { reject(new Error("auth.js 加载失败")); };
      document.head.appendChild(s);
    });
  }

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  function buildGate() {
    var old = document.getElementById(GATE_ID);
    if (old) old.parentNode.removeChild(old);

    var g = el("div");
    g.id = GATE_ID;
    g.setAttribute("role", "dialog");
    g.setAttribute("aria-modal", "true");
    g.style.cssText =
      "position:fixed;inset:0;z-index:150;display:flex;align-items:center;justify-content:center;" +
      "padding:24px;background:var(--sg-bg,#f7f5f1);color:var(--sg-ink,#1d1d1f);" +
      "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;";

    var card = el("div");
    card.style.cssText =
      "width:100%;max-width:400px;background:var(--sg-card,#fff);border:1px solid var(--sg-line,#e6e1d9);" +
      "border-radius:18px;padding:34px 30px 28px;text-align:center;box-shadow:0 18px 50px rgba(40,30,20,.12);";

    var icon = el("div",
      null,
      '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:var(--sg-accent,#b4552d)">' +
      '<rect x="4.5" y="10.5" width="15" height="9.5" rx="2.2"/>' +
      '<path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle cx="12" cy="15.3" r="1.25"/>' +
      "</svg>");
    icon.style.cssText = "margin-bottom:14px";

    var h = el("h1", null, "学习空间需要登录");
    h.style.cssText = "font-size:20px;margin:0 0 10px;font-weight:700;letter-spacing:-.01em";

    var p = el("p", null,
      "登录后即可进入学习空间，账号在整站通用。<br>登录状态会保存在本机，下次打开无需重复登录。");
    p.style.cssText = "font-size:13.5px;line-height:1.75;color:var(--sg-sub,#706f6b);margin:0 0 22px";

    var actions = el("div");
    actions.style.cssText = "display:flex;gap:10px;justify-content:center;flex-wrap:wrap";

    var login = el("button", null, "登录 / 注册");
    login.type = "button";
    login.style.cssText =
      "border:0;border-radius:10px;padding:11px 26px;font-size:14px;font-weight:600;cursor:pointer;" +
      "background:var(--sg-accent,#b4552d);color:#fff;font-family:inherit";

    var home = el("a", null, "返回首页");
    home.href = "/";
    home.style.cssText =
      "border:1px solid var(--sg-line,#e6e1d9);border-radius:10px;padding:11px 22px;font-size:14px;" +
      "text-decoration:none;color:var(--sg-sub,#706f6b);font-family:inherit";

    actions.appendChild(login);
    actions.appendChild(home);
    card.appendChild(icon);
    card.appendChild(h);
    card.appendChild(p);
    card.appendChild(actions);
    g.appendChild(card);

    login.addEventListener("click", function () {
      ensureAuthJs().then(function (A) { A.open(); }).catch(function () {
        location.href = "/";
      });
    });

    return g;
  }

  function applyThemeVars(g) {
    var dark = false;
    try {
      var t = document.documentElement.getAttribute("data-theme");
      dark = t === "dark" ||
        (!t && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    } catch (e) {}
    if (dark) {
      g.style.setProperty("--sg-bg", "#141210");
      g.style.setProperty("--sg-card", "#1f1c18");
      g.style.setProperty("--sg-ink", "#f0ece5");
      g.style.setProperty("--sg-sub", "#a29a8e");
      g.style.setProperty("--sg-line", "#2f2a24");
      g.style.setProperty("--sg-accent", "#e08a5f");
    } else {
      g.style.setProperty("--sg-bg", "#f7f5f1");
      g.style.setProperty("--sg-card", "#ffffff");
      g.style.setProperty("--sg-ink", "#1d1d1f");
      g.style.setProperty("--sg-sub", "#706f6b");
      g.style.setProperty("--sg-line", "#e6e1d9");
      g.style.setProperty("--sg-accent", "#b4552d");
    }
  }

  function lock(tip) {
    if (!document.body) return;
    hideBoot();
    state.revealed = false;
    document.documentElement.classList.remove("sg-pending");
    document.documentElement.classList.add("sg-lock");
    var g = buildGate();
    applyThemeVars(g);
    if (tip) {
      var p = g.querySelector("p");
      if (p) p.innerHTML = tip;
    }
    document.body.appendChild(g);
  }

  function unlock() {
    hideBoot();
    state.revealed = true;
    document.documentElement.classList.remove("sg-pending", "sg-lock");
    var g = document.getElementById(GATE_ID);
    if (g && g.parentNode) g.parentNode.removeChild(g);
  }

  /* 管理员账号不进入学习页，直接去管理后台 */
  var adminCache = {};
  function isAdmin(A, user) {
    if (!user) return Promise.resolve(false);
    if (Object.prototype.hasOwnProperty.call(adminCache, user.id)) {
      return Promise.resolve(adminCache[user.id]);
    }
    try {
      return Promise.resolve(A.client().rpc("is_admin")).then(function (res) {
        var ok = !!(res && !res.error && res.data === true);
        adminCache[user.id] = ok;
        return ok;
      }).catch(function () {
        return false;
      });
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  function route(A, user) {
    if (state.redirecting) return;
    if (!user) {
      lock();
      return;
    }
    isAdmin(A, user).then(function (admin) {
      if (admin) {
        state.redirecting = true;
        showBoot("正在进入管理后台…");
        location.replace("/admin/");
        return;
      }
      unlock();
    });
  }

  function boot() {
    ensureAuthCss();
    ensureAuthJs().then(function (A) {
      return Promise.resolve(A.ready()).then(function () { return A; });
    }).then(function (A) {
      state.checked = true;
      state.user = A.user();
      route(A, state.user);
      try {
        A.onChange(function (user) {
          state.user = user;
          route(A, user);
        });
      } catch (e) {}
    }).catch(function () {
      state.checked = true;
      lock("登录服务暂时连不上，请检查网络后刷新页面。<br>也可以先返回首页稍后再试。");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
