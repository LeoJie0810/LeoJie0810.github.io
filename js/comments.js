/* ============================================
   Leo's Blog · 评论
   ------------------------------------------------------------
   数据表：public.comments（_sql/comments.sql）
   匿名可读；登录后才能发；只能删自己的。
   依赖 /js/auth.js（window.LeoAuth）。

   页面结构在 _partial/comments.ejs，容器 id="comments"，
   data-page 属性就是这条评论归属的 key（如 /blog/xxx/）。
   ============================================ */
(function () {
  'use strict';

  var MAXLEN = 800;

  var root = document.getElementById('comments');
  if (!root) return;
  if (root.getAttribute('data-cmt-ready') === '1') return;   /* PJAX 重复执行时跳过 */
  root.setAttribute('data-cmt-ready', '1');

  var pageKey = root.getAttribute('data-page') || location.pathname;

  var elCount   = document.getElementById('cmtCount');
  var elHint    = document.getElementById('cmtHint');
  var elLogin   = document.getElementById('cmtLogin');
  var elLoginBtn= document.getElementById('cmtLoginBtn');
  var elEditor  = document.getElementById('cmtEditor');
  var elAva     = document.getElementById('cmtAva');
  var elMeName  = document.getElementById('cmtMeName');
  var elText    = document.getElementById('cmtText');
  var elTip     = document.getElementById('cmtTip');
  var elSubmit  = document.getElementById('cmtSubmit');
  var elList    = document.getElementById('cmtList');

  var sb = null, me = null, busy = false, isAdmin = false, adminIds = null;

  /* 页面被 PJAX 换掉之后，旧实例的回调直接失效 */
  function alive() { return !!(document.body && document.body.contains(root)); }

  function tip(msg, kind) {
    if (!elTip) return;
    elTip.textContent = msg || '';
    elTip.className = 'cmt-tip' + (kind ? ' ' + kind : '');
  }

  function setCount(n) {
    if (!elCount) return;
    elCount.textContent = n ? '（' + n + '）' : '';
  }

  function nameOf(p) {
    if (p && (p.nickname || p.username)) return p.nickname || p.username;
    return '匿名用户';
  }

  function avatarFor(p, fallbackName) {
    if (p && p.avatar_url) return p.avatar_url;
    if (window.LeoAvatar) return window.LeoAvatar.url(fallbackName || nameOf(p));
    return '';
  }

  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso), t = d.getTime();
    if (isNaN(t)) return '';
    var diff = Date.now() - t;
    if (diff < 60e3) return '刚刚';
    if (diff < 36e5) return Math.floor(diff / 60e3) + ' 分钟前';
    if (diff < 864e5) return Math.floor(diff / 36e5) + ' 小时前';
    if (diff < 7 * 864e5) return Math.floor(diff / 864e5) + ' 天前';
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }

  function errText(e) {
    var m = (e && (e.message || e.error_description)) || '';
    if (/row-level security|permission denied|new row violates/i.test(m)) return '没有权限，试试重新登录';
    if (/JWT|token|401|403/i.test(m)) return '登录状态失效了，刷新页面重新登录';
    if (/char_length|check constraint|violates check/i.test(m)) return '内容长度不合适（1–' + MAXLEN + ' 字）';
    if (/Failed to fetch|NetworkError/i.test(m)) return '网络连不上，稍后重试';
    return m || '未知错误';
  }

  /* ---------- 渲染 ---------- */
  function showMessage(text) {
    elList.innerHTML = '';
    var p = document.createElement('p');
    p.className = 'cmt-empty';
    p.textContent = text;
    elList.appendChild(p);
    setCount(0);
  }

  function render(rows) {
    if (!alive()) return;
    elList.innerHTML = '';

    if (!rows.length) {
      showMessage('还没有评论，来说第一句吧。');
      return;
    }
    setCount(rows.length);

    rows.forEach(function (r) {
      var item = document.createElement('div');
      item.className = 'cmt-item';

      var img = document.createElement('img');
      img.className = 'cmt-ava';
      img.alt = '';
      img.loading = 'lazy';
      img.src = avatarFor(r.profile);

      var main = document.createElement('div');
      main.className = 'cmt-main';

      var meta = document.createElement('div');
      meta.className = 'cmt-meta';

      var name = document.createElement('span');
      name.className = 'cmt-name';
      name.textContent = nameOf(r.profile);

      var time = document.createElement('time');
      time.className = 'cmt-time';
      time.textContent = fmtTime(r.created_at);
      time.dateTime = r.created_at || '';

      meta.appendChild(name);

      if (isAdminAuthor(r.user_id)) {
        var bd = document.createElement('span');
        bd.className = 'lbadge';
        bd.textContent = '管理员';
        meta.appendChild(bd);
      }

      meta.appendChild(time);

      if (isAdmin || (me && r.user_id === me.id)) {
        var del = document.createElement('button');
        del.className = 'cmt-del';
        del.type = 'button';
        del.textContent = '删除';
        if (isAdmin && (!me || r.user_id !== me.id)) del.title = '管理员删除';
        del.addEventListener('click', function () { removeComment(r.id, del); });
        meta.appendChild(del);
      }

      var body = document.createElement('p');
      body.className = 'cmt-body';
      body.textContent = r.content;

      main.appendChild(meta);
      main.appendChild(body);
      item.appendChild(img);
      item.appendChild(main);
      elList.appendChild(item);
    });
  }

  /* 谁是管理员：admin_ids() 只返回 uuid，公开可读 */
  function loadAdminIds() {
    if (adminIds) return Promise.resolve(adminIds);
    if (!sb) return Promise.resolve([]);
    return sb.rpc('admin_ids')
      .then(function (res) {
        adminIds = (res && !res.error && res.data) ? res.data : [];
        return adminIds;
      })
      .catch(function () { adminIds = []; return adminIds; });
  }

  function isAdminAuthor(uid) {
    if (adminIds && adminIds.indexOf(uid) >= 0) return true;
    /* 兜底：admin_ids() 还没建/调用失败时，至少让管理员自己的角标显示出来 */
    return !!(isAdmin && me && uid === me.id);
  }

  /* ---------- 读 ---------- */
  function withProfiles(rows) {
    if (!rows.length) return Promise.resolve(rows);
    var ids = [];
    rows.forEach(function (r) { if (ids.indexOf(r.user_id) < 0) ids.push(r.user_id); });
    return sb.from('profiles')
      .select('id,username,nickname,avatar_url')
      .in('id', ids)
      .then(function (res) {
        var map = {};
        ((res && res.data) || []).forEach(function (x) { map[x.id] = x; });
        rows.forEach(function (r) { r.profile = map[r.user_id] || null; });
        return rows;
      })
      .catch(function () { return rows; });   /* 资料读不到也要把评论显示出来 */
  }

  function load() {
    if (!sb) return;
    sb.from('comments')
      .select('id,content,created_at,user_id')
      .eq('page_key', pageKey)
      .order('created_at', { ascending: true })
      .limit(300)
      .then(function (res) {
        if (res && res.error) throw res.error;
        var rows = (res && res.data) || [];
        /* 先拿到管理员名单，再渲染，角标才不会慢一拍 */
        return loadAdminIds().then(function () { return withProfiles(rows); });
      })
      .then(function (rows) { render(rows); })
      .catch(function (e) {
        if (alive()) showMessage('评论加载失败：' + errText(e));
      });
  }

  /* ---------- 写 ---------- */
  function submit() {
    if (busy || !me || !sb) return;
    var text = (elText.value || '').trim();
    if (!text) { tip('还没写内容', 'err'); elText.focus(); return; }
    if (text.length > MAXLEN) { tip('最多 ' + MAXLEN + ' 字，现在 ' + text.length + ' 字', 'err'); return; }

    busy = true;
    elSubmit.disabled = true;
    tip('发布中…');

    sb.from('comments')
      .insert({ page_key: pageKey, user_id: me.id, content: text })
      .then(function (res) {
        if (res && res.error) throw res.error;
        elText.value = '';
        tip('已发布', 'ok');
        setTimeout(function () { if (alive()) tip(''); }, 2200);
        load();
      })
      .catch(function (e) { tip('发布失败：' + errText(e), 'err'); })
      .then(function () { busy = false; elSubmit.disabled = false; });
  }

  function removeComment(id, btn) {
    if (!sb) return;
    if (!window.confirm('删除这条评论？')) return;
    btn.disabled = true;
    /* 带上 select() 才能知道到底删掉没有：RLS 拒绝时不会报错，只会返回 0 行 */
    sb.from('comments').delete().eq('id', id).select('id')
      .then(function (res) {
        if (res && res.error) throw res.error;
        if (!res || !res.data || !res.data.length) throw new Error('RLS_DELETE_BLOCKED');
        tip('');
        load();
      })
      .catch(function (e) {
        btn.disabled = false;
        var m = (e && e.message) || '';
        tip('删除失败：' + (m === 'RLS_DELETE_BLOCKED' ? '没有权限删除这条评论' : errText(e)), 'err');
      });
  }

  /* ---------- 登录态 ---------- */
  function checkAdmin() {
    isAdmin = false;
    if (!sb || !me) return;
    try {
      sb.rpc('is_admin').then(function (res) {
        var next = !!(res && !res.error && res.data === true);
        if (next !== isAdmin) {
          isAdmin = next;
          if (alive()) load();
        }
      }).catch(function () { isAdmin = false; });
    } catch (e) { isAdmin = false; }
  }

  function updateMe(p) {
    var name = (p && (p.nickname || p.username)) ||
      (me && me.user_metadata && (me.user_metadata.nickname || me.user_metadata.username)) ||
      (me && me.email ? me.email.split('@')[0] : '我');
    if (elMeName) elMeName.textContent = name;
    var src = avatarFor(p, name);
    if (elAva) {
      if (src) { elAva.src = src; elAva.style.display = ''; }
      else { elAva.style.display = 'none'; }
    }
  }

  function paintAuth(user) {
    if (!alive()) return;
    me = user || null;

    if (me) {
      if (elLogin) elLogin.hidden = true;
      if (elEditor) elEditor.hidden = false;
      if (elHint) elHint.textContent = '';
      updateMe(window.LeoAuth && LeoAuth.profile ? LeoAuth.profile() : null);
      checkAdmin();
      load();                       /* 让「删除」按钮出现 */
    } else {
      isAdmin = false;
      if (elEditor) elEditor.hidden = true;
      if (elLogin) elLogin.hidden = false;
      if (elHint) elHint.textContent = '登录后才能发表评论';
      load();                       /* 去掉自己的删除按钮 */
    }
  }

  /* ---------- 启动 ---------- */
  function boot() {
    if (elLoginBtn) elLoginBtn.addEventListener('click', function () {
      if (window.LeoAuth) window.LeoAuth.open();
    });

    if (elSubmit) elSubmit.addEventListener('click', submit);

    if (elText) elText.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submit();
    });

    var tries = 0;
    (function waitAuth() {
      if (!alive()) return;
      if (!window.LeoAuth) {
        if (++tries > 100) { showMessage('账号模块没加载出来，刷新试试'); return; }
        setTimeout(waitAuth, 100);
        return;
      }
      window.LeoAuth.ready()
        .then(function (client) {
          if (!alive()) return;
          sb = client || window.LeoAuth.client();
          if (!sb) { showMessage('账号服务连不上，稍后刷新重试'); return; }
          paintAuth(window.LeoAuth.user());
          window.LeoAuth.onChange(function (u) { if (alive()) paintAuth(u); });
          if (window.LeoAuth.user() && window.LeoAuth.refreshProfile) {
            window.LeoAuth.refreshProfile()
              .then(function (p) { if (alive() && p) updateMe(p); })
              .catch(function () {});
          }
        })
        .catch(function (e) { if (alive()) showMessage('账号服务出错：' + errText(e)); });
    })();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
