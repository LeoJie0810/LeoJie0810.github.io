/* ============================================
   Leo's Blog · 全站账号模块
   基于 Supabase Auth，登录状态在同一域下所有页面共享
   对外接口 window.LeoAuth：
     ready()        -> Promise<client|null>
     client()       -> supabase client
     user()         -> 当前用户对象或 null
     session()      -> 当前 session 或 null
     onChange(fn)   -> 订阅登录状态变化，fn(user, session)
     open()         -> 打开登录 / 账号弹窗
     close()
     logout()
     setStatus(t)   -> 设置弹窗里的状态文案（同步状态等）
     errText(m)     -> 把 Supabase 报错翻成中文
   ============================================ */
(function(){
  "use strict";

  var SB_URL = "https://cegvxzdfzgdybrcxdvcp.supabase.co";
  var SB_KEY = "sb_publishable_zjmcaxE9kvZcGJNPg3aQFA_NVryt9TB";

  var client = null;
  var currentUser = null;
  var currentSession = null;
  var listeners = [];
  var booting = null;
  var loadingLib = false;
  var libWaiters = [];
  var uiReady = false;
  var mode = "signin";   /* signin | signup */

  /* ---------- Supabase SDK 懒加载 ---------- */
  function ensureLib(){
    if (window.supabase && window.supabase.createClient) return Promise.resolve(true);
    if (loadingLib) return new Promise(function(res){ libWaiters.push(res); });
    loadingLib = true;
    var done = function(ok){
      loadingLib = false;
      libWaiters.forEach(function(f){ f(ok); });
      libWaiters = [];
    };
    var s = document.createElement("script");
    s.src = "/js/supabase.min.js";
    s.async = true;
    s.onload = function(){ done(true); };
    s.onerror = function(){ done(false); };
    document.head.appendChild(s);
    return new Promise(function(res){ libWaiters.push(res); });
  }

  function boot(){
    if (booting) return booting;
    booting = ensureLib().then(function(ok){
      if (!ok || !window.supabase || !window.supabase.createClient) return null;
      try {
        client = window.supabase.createClient(SB_URL, SB_KEY, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
      } catch(e){ client = null; }
      if (!client) return null;

      handleReturnUrl();

      client.auth.onAuthStateChange(function(evt, session){
        var u = (session && session.user) || null;
        currentUser = u;
        currentSession = session || null;
        refreshNav();
        refreshModal();
        emit();
        if (u && pendingVerifyNotice){
          pendingVerifyNotice = false;
          cleanUrl();
          notice("邮箱验证成功，已自动登录");
        }
      });

      return client.auth.getSession().then(function(res){
        var s = res && res.data && res.data.session;
        currentSession = s || null;
        currentUser = (s && s.user) || null;
        refreshNav();
        emit();
        return client;
      }).catch(function(){
        refreshNav();
        emit();
        return client;
      });
    });
    return booting;
  }

  function emit(){
    for (var i = 0; i < listeners.length; i++){
      try { listeners[i](currentUser, currentSession); } catch(e){}
    }
  }

  /* ---------- 轻提示 ---------- */
  function notice(text){
    if (!text) return;
    var t = document.getElementById("laToast");
    if (!t){
      t = document.createElement("div");
      t.id = "laToast";
      t.className = "la-toast";
      document.body.appendChild(t);
    }
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(function(){ t.classList.remove("show"); }, 4200);
  }

  /* ---------- 处理邮件验证回跳的地址 ---------- */
  var pendingVerifyNotice = false;

  function handleReturnUrl(){
    var hash = (location.hash || "").replace(/^#/, "");
    var query = (location.search || "").replace(/^\?/, "");
    var raw = hash || query;
    if (!raw) return;
    var params;
    try { params = new URLSearchParams(raw); } catch(e){ return; }

    var err = params.get("error_code") || params.get("error");
    if (err){
      var desc = params.get("error_description") || "";
      var txt = "邮箱验证失败";
      if (/expired/i.test(err) || /expired/i.test(desc)) txt = "验证链接已过期，请重新注册或重新发送验证邮件";
      else if (/access_denied/i.test(err)) txt = "验证链接已失效，请重新发送验证邮件";
      notice(txt);
      cleanUrl();
      return;
    }
    if (params.get("access_token") || params.get("code")){
      pendingVerifyNotice = true;
    }
  }

  function cleanUrl(){
    try { history.replaceState({}, document.title, location.pathname); } catch(e){}
  }

  function redirectTo(){
    return location.origin + "/?email_confirmed=1";
  }

  /* ---------- 顶部导航的登录按钮 ---------- */
  function refreshNav(){
    var btn = document.getElementById("authBtn");
    var name = document.getElementById("authName");
    if (!btn) return;
    if (currentUser){
      btn.classList.add("on");
      btn.title = currentUser.email || "已登录";
      if (name) name.textContent = (currentUser.email || "账号").split("@")[0];
    } else {
      btn.classList.remove("on");
      btn.title = "登录 / 注册";
      if (name) name.textContent = "登录";
    }
  }

  /* ---------- 弹窗 ---------- */
  function buildModal(){
    if (uiReady) return;
    var mask = document.createElement("div");
    mask.className = "la-mask";
    mask.id = "laMask";
    mask.innerHTML =
      '<div class="la-card" role="dialog" aria-modal="true">' +
        '<button class="la-x" id="laX" aria-label="关闭">×</button>' +
        '<h3 class="la-title" id="laTitle">登录</h3>' +
        '<p class="la-sub" id="laSub">登录后，本站的进度与设置会在各个设备之间同步</p>' +
        '<div id="laForm">' +
          '<input class="la-input" type="email" id="laEmail" placeholder="邮箱" autocomplete="username">' +
          '<input class="la-input" type="password" id="laPwd" placeholder="密码（至少 6 位）" autocomplete="current-password">' +
          '<input class="la-input" type="password" id="laPwd2" placeholder="再次输入密码" autocomplete="new-password" style="display:none">' +
          '<div class="la-actions"><button class="la-btn" id="laCancel">取消</button><button class="la-btn la-primary" id="laSubmit">登录</button></div>' +
          '<div class="la-switch" id="laSwitch">没有账号？<a id="laToggle">注册一个</a></div>' +
        '</div>' +
        '<div id="laProfile" hidden>' +
          '<div class="la-info"><b id="laMail">—</b><span id="laStatus">已登录</span></div>' +
          '<div class="la-actions"><button class="la-btn" id="laClose2">关闭</button><button class="la-btn" id="laLogout">退出登录</button></div>' +
        '</div>' +
        '<div id="laVerify" hidden>' +
          '<p class="la-sub">验证对象：<b id="laVerifyMail">—</b>。把邮件里的 6 位数字填在下面；没收到就点下面的重新发送。</p>' +
          '<input class="la-input" type="text" id="laCode" inputmode="numeric" maxlength="6" placeholder="6 位验证码" autocomplete="one-time-code">' +
          '<div class="la-actions"><button class="la-btn" id="laVerifyBack">返回登录</button><button class="la-btn la-primary" id="laVerifyBtn">验证并登录</button></div>' +
        '</div>' +
        '<div class="la-msg" id="laMsg"></div>' +
        '<div class="la-resend" id="laResend" hidden><a id="laResendLink">没收到邮件？重新发送验证邮件</a></div>' +
        '<div class="la-note">账号全站通用，登录一次即可在博客其他功能里使用。</div>' +
      '</div>';
    document.body.appendChild(mask);

    var el = {
      mask: mask,
      email: mask.querySelector("#laEmail"),
      pwd: mask.querySelector("#laPwd"),
      pwd2: mask.querySelector("#laPwd2"),
      submit: mask.querySelector("#laSubmit"),
      msg: mask.querySelector("#laMsg"),
      form: mask.querySelector("#laForm"),
      profile: mask.querySelector("#laProfile"),
      verify: mask.querySelector("#laVerify"),
      code: mask.querySelector("#laCode")
    };

    function close(){ mask.classList.remove("show"); }

    mask.addEventListener("click", function(e){ if (e.target === mask) close(); });
    mask.querySelector("#laX").addEventListener("click", close);
    mask.querySelector("#laCancel").addEventListener("click", close);
    mask.querySelector("#laClose2").addEventListener("click", close);

    mask.querySelector("#laToggle").addEventListener("click", function(){
      mode = mode === "signup" ? "signin" : "signup";
      msg("");
      labels();
    });

    el.submit.addEventListener("click", function(){ doAuth(el); });
    el.pwd.addEventListener("keydown", function(e){ if (e.key === "Enter") doAuth(el); });
    el.pwd2.addEventListener("keydown", function(e){ if (e.key === "Enter") doAuth(el); });
    el.email.addEventListener("keydown", function(e){
      if (e.key === "Enter") el.pwd.focus();
    });

    mask.querySelector("#laVerifyBtn").addEventListener("click", doVerify);
    el.code.addEventListener("keydown", function(e){ if (e.key === "Enter") doVerify(); });
    el.code.addEventListener("input", function(){
      el.code.value = el.code.value.replace(/\D/g, "").slice(0, 6);
    });
    mask.querySelector("#laVerifyBack").addEventListener("click", function(){
      msg("");
      mode = "signin";
      labels();
      hideResend();
      showForm();
    });

    mask.querySelector("#laResendLink").addEventListener("click", function(){
      if (!client || !lastSignupEmail) return;
      msg("正在重发…", true);
      client.auth.resend({
        type: "signup",
        email: lastSignupEmail,
        options: { emailRedirectTo: redirectTo() }
      }).then(function(res){
        if (res && res.error){ msg(errText(res.error.message)); return; }
        msg("验证邮件已重新发送到 " + lastSignupEmail, true);
      }).catch(function(){ msg("发送失败，稍后再试"); });
    });

    mask.querySelector("#laLogout").addEventListener("click", function(){
      if (!client) return;
      client.auth.signOut().then(function(){
        currentUser = null; currentSession = null;
        refreshNav();
        msg("已退出登录", true);
        showForm();
      });
    });

    uiReady = true;
  }

  function msg(text, ok){
    var m = document.getElementById("laMsg");
    if (!m) return;
    m.textContent = text || "";
    m.className = "la-msg" + (ok ? " ok" : "");
  }

  function labels(){
    var t = document.getElementById("laTitle");
    var s = document.getElementById("laSub");
    var b = document.getElementById("laSubmit");
    var sw = document.getElementById("laSwitch");
    var p2 = document.getElementById("laPwd2");
    if (!t) return;
    if (p2) p2.style.display = mode === "signup" ? "" : "none";
    if (mode === "signup"){
      t.textContent = "注册账号";
      s.textContent = "注册后会往邮箱发 6 位验证码，填进来就能完成验证";
      b.textContent = "注册";
      sw.innerHTML = '已有账号？<a id="laToggle">直接登录</a>';
    } else {
      t.textContent = "登录";
      s.textContent = "登录后，本站的进度与设置会在各个设备之间同步";
      b.textContent = "登录";
      sw.innerHTML = '没有账号？<a id="laToggle">注册一个</a>';
      hideResend();
    }
    var tg = document.getElementById("laToggle");
    if (tg){
      tg.addEventListener("click", function(){
        mode = mode === "signup" ? "signin" : "signup";
        msg("");
        labels();
      });
    }
  }

  function hideResend(){
    var r = document.getElementById("laResend");
    if (r) r.hidden = true;
  }

  function showResend(){
    var r = document.getElementById("laResend");
    if (r) r.hidden = false;
  }


  function showForm(){
    var f = document.getElementById("laForm");
    var p = document.getElementById("laProfile");
    var v = document.getElementById("laVerify");
    if (f) f.hidden = false;
    if (p) p.hidden = true;
    if (v) v.hidden = true;
  }

  function showProfile(){
    var f = document.getElementById("laForm");
    var p = document.getElementById("laProfile");
    var v = document.getElementById("laVerify");
    if (f) f.hidden = true;
    if (p) p.hidden = false;
    if (v) v.hidden = true;
    var mail = document.getElementById("laMail");
    if (mail) mail.textContent = currentUser ? currentUser.email : "—";
  }

  /* 进入验证码面板 */
  function showVerify(email){
    if (email) verifyEmail = email;
    var f = document.getElementById("laForm");
    var p = document.getElementById("laProfile");
    var v = document.getElementById("laVerify");
    var m = document.getElementById("laVerifyMail");
    if (f) f.hidden = true;
    if (p) p.hidden = true;
    if (v) v.hidden = false;
    if (m) m.textContent = verifyEmail || "你的邮箱";
    var t = document.getElementById("laTitle");
    if (t) t.textContent = "验证邮箱";
    var sub = document.getElementById("laSub");
    if (sub) sub.textContent = "填邮件里的 6 位验证码就能完成验证，点邮件里的链接也可以";
    var code = document.getElementById("laCode");
    if (code){ code.value = ""; setTimeout(function(){ try { code.focus(); } catch(e){} }, 120); }
  }

  function doVerify(){
    if (!client){ msg("账号服务还没加载好，稍等一秒再试"); boot(); return; }
    var codeEl = document.getElementById("laCode");
    var token = (codeEl.value || "").replace(/\s/g, "");
    if (!verifyEmail){ msg("请先填写要验证的邮箱"); showForm(); return; }
    if (!/^\d{6}$/.test(token)){ msg("验证码是 6 位数字"); return; }
    var btn = document.getElementById("laVerifyBtn");
    btn.disabled = true;
    msg("正在验证…", true);
    client.auth.verifyOtp({ email: verifyEmail, token: token, type: "signup" })
      .then(function(res){
        btn.disabled = false;
        if (res && res.error){ msg(otpErrText(res.error.message)); return; }
        var s = res && res.data && res.data.session;
        var u = s && s.user;
        if (!s){ msg("验证没成功，重新试一次或重新发送验证码"); return; }
        msg("");
        currentUser = u || null;
        currentSession = s;
        refreshNav();
        showProfile();
        emit();
        notice("邮箱验证成功，已自动登录");
      })
      .catch(function(e){
        btn.disabled = false;
        msg("网络异常：" + (e && e.message ? e.message : "请重试"));
      });
  }

  function otpErrText(m){
    var x = m || "";
    if (/Token has expired|expired or is invalid/i.test(x)) return "验证码不对或已过期，重新发送一次";
    if (/Invalid token/i.test(x)) return "验证码不对，检查后再输入";
    if (/rate limit/i.test(x)) return "试得太频繁，等几分钟再试";
    return errText(x);
  }


  function refreshModal(){
    var mask = document.getElementById("laMask");
    if (!mask || !mask.classList.contains("show")) return;
    if (currentUser) showProfile(); else showForm();
  }

  function errText(m){
    var x = m || "";
    if (/Invalid login credentials/i.test(x)) return "邮箱或密码不正确";
    if (/already registered/i.test(x)) return "该邮箱已注册，请直接登录";
    if (/at least 6 characters/i.test(x)) return "密码至少需要 6 位";
    if (/Email not confirmed/i.test(x)) return "这个邮箱还没验证，去邮箱找 6 位验证码填进来";
    if (/Invalid email/i.test(x)) return "邮箱格式不对";
    if (/rate limit/i.test(x)) return "尝试太频繁，等几分钟再试";
    if (/Failed to fetch|NetworkError/i.test(x)) return "网络连不上，检查网络后重试";
    return x;
  }

  function doAuth(el){
    if (!client){
      msg("账号服务还没加载好，稍等一秒再试");
      boot();
      return;
    }
    var email = (el.email.value || "").trim();
    var pwd = el.pwd.value || "";
    var pwd2 = el.pwd2.value || "";
    if (!email || !pwd){ msg("邮箱和密码都要填"); return; }
    if (mode === "signup"){
      if (pwd.length < 6){ msg("密码至少需要 6 位"); return; }
      if (!pwd2){ msg("请再输入一次密码"); el.pwd2.focus(); return; }
      if (pwd !== pwd2){ msg("两次输入的密码不一致"); el.pwd2.focus(); return; }
    }
    el.submit.disabled = true;
    msg(mode === "signup" ? "正在注册…" : "正在登录…", true);

    var req = mode === "signup"
      ? client.auth.signUp({ email: email, password: pwd, options: { emailRedirectTo: redirectTo() } })
      : client.auth.signInWithPassword({ email: email, password: pwd });

    req.then(function(res){
      el.submit.disabled = false;
      if (res && res.error){
        var em = (res.error.message || "");
        msg(errText(em));
        if (/Email not confirmed/i.test(em)){
          lastSignupEmail = email;
          showVerify(email);
          showResend();
        } else if (/already registered/i.test(em)){
          /* 可能只是没验证过，给个验证码入口 */
          msg("该邮箱已注册：之前验证过就直接登录，没验证过可以填邮件里的验证码");
          lastSignupEmail = email;
          showVerify(email);
          showResend();
        }
        return;
      }
      var data = (res && res.data) || {};
      var user = data.user || (data.session && data.session.user);

      /* 开了邮箱验证：signUp 不会直接给 session，等用户输验证码或点邮件链接 */
      if (mode === "signup" && !data.session){
        lastSignupEmail = email;
        msg("验证码已发到 " + email + "，填到下面就能完成验证", true);
        mode = "signin";
        labels();
        showVerify(email);
        showResend();
        return;
      }

      msg("");
      currentUser = user || currentUser;
      currentSession = data.session || currentSession;
      refreshNav();
      showProfile();
      emit();
    }).catch(function(e){
      el.submit.disabled = false;
      msg("网络异常：" + (e && e.message ? e.message : "请重试"));
    });
  }

  var lastSignupEmail = "";
  var verifyEmail = "";


  /* ---------- 公开接口 ---------- */
  var api = {
    ready: function(){ return boot(); },
    client: function(){ return client; },
    user: function(){ return currentUser; },
    session: function(){ return currentSession; },
    onChange: function(fn){
      if (typeof fn !== "function") return;
      listeners.push(fn);
      if (client) fn(currentUser, currentSession);
    },
    open: function(){
      buildModal();
      labels();
      msg("");
      var mask = document.getElementById("laMask");
      if (mask) mask.classList.add("show");
      if (currentUser) showProfile(); else showForm();
      ensureLib().then(function(){ if (!client) boot(); });
    },
    close: function(){
      var mask = document.getElementById("laMask");
      if (mask) mask.classList.remove("show");
    },
    logout: function(){
      if (!client) return Promise.resolve();
      return client.auth.signOut();
    },
    setStatus: function(t){
      var s = document.getElementById("laStatus");
      if (s && t) s.textContent = t;
    },
    errText: errText
  };

  window.LeoAuth = api;

  function initNav(){
    buildModal();
    refreshNav();
    var btn = document.getElementById("authBtn");
    if (btn) btn.addEventListener("click", function(){ api.open(); });
    if (!btn) return;
    /* 让登录按钮尽早显示真实状态：先看本地已存的会话 */
    boot().then(function(c){
      if (c) return;
      var name = document.getElementById("authName");
      if (name && !currentUser) name.textContent = "登录";
    });
  }

  if (document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", initNav);
  } else {
    initNav();
  }
})();
