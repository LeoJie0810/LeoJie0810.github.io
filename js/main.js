(function () {
  'use strict';

  var html = document.documentElement;

  /* ---------- 主题（跟随系统 / 浅色 / 深色，全站共用一把钥匙） ---------- */
  var THEME_KEY = 'aurora_theme';
  var mql = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var themeMode = 'auto';
  try {
    var st = localStorage.getItem(THEME_KEY);
    if (st === 'light' || st === 'dark' || st === 'auto') themeMode = st;
  } catch (e) {}
  function systemDark() { return !!(mql && mql.matches); }
  function resolvedTheme() { return themeMode === 'auto' ? (systemDark() ? 'dark' : 'light') : themeMode; }
  function modeLabel() {
    if (themeMode === 'auto') return '跟随系统';
    return themeMode === 'dark' ? '深色' : '浅色';
  }
  function paintTheme() {
    var t = resolvedTheme();
    html.setAttribute('data-theme', t);
    var b = document.getElementById('themeBtn');
    if (b) {
      b.title = '主题：' + modeLabel() + '（当前' + (t === 'dark' ? '深色' : '浅色') + '）· 点击切换';
      b.setAttribute('aria-label', b.title);
    }
  }
  function showThemeTip(text) {
    var tip = document.getElementById('themeTip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'themeTip';
      tip.className = 'theme-tip';
      document.body.appendChild(tip);
    }
    tip.textContent = text;
    tip.classList.add('show');
    clearTimeout(tip._t);
    tip._t = setTimeout(function () { tip.classList.remove('show'); }, 1400);
  }
  function setThemeMode(m) {
    themeMode = m;
    try { localStorage.setItem(THEME_KEY, m); } catch (e) {}
    paintTheme();
    showThemeTip('主题：' + modeLabel());
  }
  var themeBtn = document.getElementById('themeBtn');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      setThemeMode(themeMode === 'auto' ? 'light' : (themeMode === 'light' ? 'dark' : 'auto'));
    });
  }
  if (mql) {
    var onSys = function () { if (themeMode === 'auto') paintTheme(); };
    if (mql.addEventListener) mql.addEventListener('change', onSys);
    else if (mql.addListener) mql.addListener(onSys);
  }
  window.addEventListener('storage', function (e) {
    if (e.key !== THEME_KEY) return;
    var v = e.newValue;
    if (v !== 'light' && v !== 'dark' && v !== 'auto') v = 'auto';
    themeMode = v;
    paintTheme();
  });
  paintTheme();

  /* ---------- 导航滚动 / 移动菜单 ---------- */
  var nav = document.getElementById('nav');
  var toTop = document.getElementById('toTop');
  var progress = document.getElementById('progressLine');
  var isPost = !!document.getElementById('postContent');

  function onScroll() {
    var y = window.pageYOffset || document.documentElement.scrollTop;
    if (nav) {
      var heroEl = document.querySelector('.hero');
      var threshold = 8;
      if (heroEl) threshold = Math.max(8, heroEl.offsetHeight - (nav.offsetHeight || 66) - 24);
      nav.classList.toggle('scrolled', y > threshold);
    }
    if (toTop) toTop.classList.toggle('show', y > 400);
    if (progress) {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.width = (h > 0 ? Math.min(100, (y / h) * 100) : 0) + '%';
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  var menu = document.getElementById('menu');
  var menuToggle = document.getElementById('menuToggle');
  if (menuToggle && menu) {
    menuToggle.addEventListener('click', function (e) {
      e.stopPropagation();
      menu.classList.toggle('open');
    });
    document.addEventListener('click', function (e) {
      if (!menu.contains(e.target) && e.target !== menuToggle) menu.classList.remove('open');
    });
  }

  /* ---------- 页面级初始化（首次加载与 PJAX 换页共用） ---------- */
  var typedTimer = null;
  var typedRun = 0;

  function initTyped() {
    typedRun++;
    var run = typedRun;
    if (typedTimer) { clearTimeout(typedTimer); typedTimer = null; }

    var typedEl = document.getElementById('typed');
    if (!typedEl) return;

    var subs = (window.__SUBS__ && window.__SUBS__.length) ? window.__SUBS__ : ['走好选择的路，别走选择好的路'];
    var si = 0, ci = 0, deleting = false;
    var TYPE = 75, DEL = 42, HOLD = 2200, GAP = 350;

    function later(fn, ms) {
      typedTimer = setTimeout(function () {
        if (run !== typedRun || !document.body.contains(typedEl)) return;
        fn();
      }, ms);
    }

    function tick() {
      var cur = subs[si] || '';
      if (!deleting) {
        ci++;
        typedEl.textContent = cur.slice(0, ci);
        if (ci >= cur.length) {
          deleting = true;
          later(tick, HOLD);
          return;
        }
        later(tick, TYPE);
      } else {
        ci--;
        typedEl.textContent = cur.slice(0, ci);
        if (ci <= 0) {
          deleting = false;
          si = (si + 1) % subs.length;
          later(tick, GAP);
          return;
        }
        later(tick, DEL);
      }
    }
    later(tick, 260);
  }

  var tocSync = null;
  var tocTicking = false;

  window.addEventListener('scroll', function () {
    if (!tocSync || tocTicking) return;
    tocTicking = true;
    window.requestAnimationFrame(function () {
      tocTicking = false;
      if (tocSync) tocSync();
    });
  }, { passive: true });

  function initToc() {
    tocSync = null;

    var tocSrc = document.querySelector('.toc-html-source');
    var tocInner = document.getElementById('tocInner');
    if (!tocSrc || !tocInner) return;

    var content = tocSrc.innerHTML.trim();
    if (!content) {
      var aside = document.querySelector('.post-aside');
      if (aside) aside.style.display = 'none';
      return;
    }

    tocInner.innerHTML = content;
    var links = tocInner.querySelectorAll('a');
    links.forEach(function (a) {
      var raw = a.getAttribute('href') || '';
      var id = raw.replace(/^#/, '');
      if (!id) return;
      a.addEventListener('click', function (e) {
        var target = document.getElementById(id);
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(Object.assign({}, history.state, { aurora: true }), '', '#' + id);
      });
    });

    // 高亮当前小节
    var heads = Array.prototype.slice.call(document.querySelectorAll('#postContent h2, #postContent h3'));
    if (heads.length) {
      var map = [];
      links.forEach(function (a) {
        var id = (a.getAttribute('href') || '').replace(/^#/, '');
        var el = id ? document.getElementById(id) : null;
        if (el) map.push({ link: a, el: el });
      });
      tocSync = function () {
        var cur = null;
        map.forEach(function (m) {
          if (m.el.getBoundingClientRect().top <= 120) cur = m;
        });
        links.forEach(function (a) { a.classList.remove('toc-active'); });
        if (cur) cur.link.classList.add('toc-active');
      };
      tocSync();
    }
  }

  function initPage() {
    initTyped();
    initToc();
  }

  window.AuroraPage = {
    init: initPage,
    refresh: function () {
      onScroll();
      paintTheme();
    }
  };

  /* ---------- 音乐播放器 ---------- */
  var box = document.getElementById('aplayer-box');
  var cfg = window.AURORA || {};
  if (box && typeof APlayer !== 'undefined' && Array.isArray(window.MUSIC_PLAYLIST) && window.MUSIC_PLAYLIST.length) {
    var ap = new APlayer({
      container: box,
      fixed: true,
      theme: cfg.musicTheme || '#3b82f6',
      loop: 'all',
      order: 'list',
      preload: 'auto',
      volume: cfg.volume || 0.6,
      listFolded: true,
      listMaxHeight: '320px',
      audio: window.MUSIC_PLAYLIST
    });

    /* 跨页面续播：记录曲目、进度、播放状态，换页后从原位置继续 */
    var MUSIC_KEY = 'aurora_music_state';
    var lastMusicSave = 0;
    var musicRestoring = false;

    function saveMusicState() {
      if (!ap || !ap.audio || musicRestoring) return;
      var track = window.MUSIC_PLAYLIST[ap.list.index] || {};
      try {
        sessionStorage.setItem(MUSIC_KEY, JSON.stringify({
          index: ap.list.index,
          url: track.url || '',
          time: ap.audio.currentTime || 0,
          playing: !ap.audio.paused && !ap.audio.ended,
          volume: ap.audio.volume,
          muted: !!ap.audio.muted,
          updatedAt: Date.now()
        }));
      } catch (e) {}
    }

    function restoreMusicState(state) {
      var list = window.MUSIC_PLAYLIST;
      var index = -1, i;
      if (state.url) {
        for (i = 0; i < list.length; i++) {
          if (list[i].url === state.url) { index = i; break; }
        }
      }
      if (index < 0 && typeof state.index === 'number' && list[state.index]) index = state.index;
      if (index < 0) { musicRestoring = false; return; }

      var applied = false;
      function apply() {
        if (applied) return;
        applied = true;
        ap.audio.removeEventListener('loadedmetadata', apply);
        ap.audio.removeEventListener('error', fail);
        var duration = ap.duration || 0;
        var time = Number(state.time) || 0;
        if (duration > 0) time = Math.min(time, Math.max(0, duration - 0.25));
        try { ap.seek(time); } catch (e) {}
        if (typeof state.volume === 'number') ap.volume(state.volume);
        if (state.muted) ap.audio.muted = true;
        musicRestoring = false;
        if (state.playing) ap.play();
        saveMusicState();
      }
      function fail() {
        musicRestoring = false;
        ap.audio.removeEventListener('error', fail);
      }

      ap.audio.addEventListener('loadedmetadata', apply);
      ap.audio.addEventListener('error', fail);
      if (index === 0 && ap.audio.src) {
        if (ap.audio.readyState >= 1) apply();
      } else {
        ap.list.switch(index);
        if (ap.audio.readyState >= 1) apply();
      }
    }

    var savedMusic = null;
    try { savedMusic = JSON.parse(sessionStorage.getItem(MUSIC_KEY) || 'null'); } catch (e) {}
    if (savedMusic) { musicRestoring = true; restoreMusicState(savedMusic); }

    /* 进站预热：先缓存列表开头几首，播放时再顺带预取后面的下一首 */
    var warmed = {};
    function warm(i) {
      var t = window.MUSIC_PLAYLIST[i];
      if (!t || warmed[i]) return;
      warmed[i] = true;
      var a = new Audio();
      a.preload = 'auto';
      a.muted = true;
      a.src = t.url;
      try { a.load(); } catch (e) {}
    }
    warm(0); warm(1); warm(2);
    if (ap && ap.on) {
      ap.on('listswitch', function (e) {
        var i = (e && typeof e.index === 'number') ? e.index : 0;
        warm(i + 1); warm(i + 2);
        setTimeout(saveMusicState, 0);
      });
      ap.on('timeupdate', function () {
        var now = Date.now();
        if (now - lastMusicSave > 1500) {
          lastMusicSave = now;
          saveMusicState();
        }
      });
      ap.on('play', saveMusicState);
      ap.on('pause', saveMusicState);
      ap.on('ended', saveMusicState);
      ap.on('volumechange', saveMusicState);
    }
    window.addEventListener('pagehide', saveMusicState);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') saveMusicState();
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPage);
  } else {
    initPage();
  }
})();
