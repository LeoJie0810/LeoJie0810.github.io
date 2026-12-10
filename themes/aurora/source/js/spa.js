/* ============================================
   Aurora · 无刷新换页（PJAX）
   只替换 #main，保留导航、页脚、音乐播放器、Live2D 和登录状态。
   ============================================ */
(function () {
  'use strict';

  if (!window.fetch || !window.history || !window.history.pushState || !window.DOMParser) return;

  var MAIN_ID = 'main';
  var CACHE_TTL = 5 * 60 * 1000;
  var CACHE_MAX = 24;
  var EXCLUDE_PREFIX = ['/admin', '/study', '/me'];

  var cache = new Map();
  var activeController = null;
  var pendingHref = '';
  var prefetchTimer = null;
  var prefetchHref = '';
  var barEl = null;
  var barToken = 0;
  var barTimer = null;
  var renderedPath = location.pathname;
  var renderedSearch = location.search;

  function cacheKey(url) {
    var u = new URL(url.href);
    u.hash = '';
    return u.href;
  }

  function hasFileExtension(pathname) {
    var last = pathname.split('/').pop() || '';
    return /\.[a-z0-9]{1,8}$/i.test(last);
  }

  function isExcluded(pathname) {
    for (var i = 0; i < EXCLUDE_PREFIX.length; i++) {
      var p = EXCLUDE_PREFIX[i];
      if (pathname === p || pathname.indexOf(p + '/') === 0) return true;
    }
    return false;
  }

  function isSameDocument(url) {
    return url.pathname === location.pathname && url.search === location.search;
  }

  function eligibleUrl(url) {
    if (url.origin !== location.origin) return false;
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (isExcluded(url.pathname)) return false;
    if (hasFileExtension(url.pathname)) return false;
    return true;
  }

  function eligible(a, url) {
    if (!a || a.hasAttribute('download') || a.hasAttribute('data-no-pjax')) return false;
    if (a.getAttribute('target') && a.getAttribute('target') !== '_self') return false;
    var rel = a.getAttribute('rel') || '';
    if (/\bexternal\b/i.test(rel)) return false;
    return eligibleUrl(url);
  }

  function jumpTo(y) {
    var root = document.documentElement;
    var prev = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, Math.max(0, y || 0));
    root.style.scrollBehavior = prev;
  }

  function scrollToHash(hash) {
    if (!hash || hash === '#') return;
    var id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch (e) {}
    var target = document.getElementById(id);
    if (!target) return;
    var nav = document.getElementById('nav');
    var offset = nav ? nav.offsetHeight + 14 : 80;
    var y = target.getBoundingClientRect().top + window.pageYOffset - offset;
    jumpTo(y);
  }

  function startBar() {
    if (!barEl) barEl = document.getElementById('pjaxBar');
    if (!barEl) return;
    barToken++;
    clearTimeout(barTimer);
    barEl.classList.add('on');
    barEl.style.width = '12%';
    barTimer = setTimeout(function () {
      if (barEl) barEl.style.width = '68%';
    }, 180);
  }

  function endBar(ok) {
    if (!barEl) return;
    var token = barToken;
    clearTimeout(barTimer);
    barEl.style.width = ok ? '100%' : '100%';
    setTimeout(function () {
      if (!barEl || token !== barToken) return;
      barEl.classList.remove('on');
      barEl.style.width = '0';
    }, 220);
  }

  function setBusy(on) {
    document.documentElement.classList.toggle('is-pjaxing', !!on);
    var main = document.getElementById(MAIN_ID);
    if (main) main.setAttribute('aria-busy', on ? 'true' : 'false');
  }

  function cacheGet(url) {
    var key = cacheKey(url);
    var item = cache.get(key);
    if (!item) return null;
    if (Date.now() - item.ts > CACHE_TTL) {
      cache.delete(key);
      return null;
    }
    return item.text;
  }

  function cacheSet(url, text) {
    var key = cacheKey(url);
    if (cache.size >= CACHE_MAX) {
      var first = cache.keys().next().value;
      if (first) cache.delete(first);
    }
    cache.set(key, { text: text, ts: Date.now() });
  }

  function executeScripts(root) {
    var scripts = Array.prototype.slice.call(root.querySelectorAll('script'));
    scripts.forEach(function (old) {
      var type = (old.getAttribute('type') || '').toLowerCase();
      if (type && type !== 'text/javascript' && type !== 'application/javascript' && type !== 'module') return;

      var s = document.createElement('script');
      for (var i = 0; i < old.attributes.length; i++) {
        s.setAttribute(old.attributes[i].name, old.attributes[i].value);
      }
      if (old.src) {
        s.async = false;
      } else {
        s.text = old.text;
      }
      old.parentNode.replaceChild(s, old);
    });
  }

  function setActiveNav(url) {
    var currentPath = url.pathname.replace(/index\.html$/, '').replace(/^\/+|\/+$/g, '');
    var items = document.querySelectorAll('.menu-item');
    items.forEach(function (a) {
      var href;
      try { href = new URL(a.getAttribute('href') || '/', location.origin); } catch (e) { return; }
      var target = href.pathname.replace(/index\.html$/, '').replace(/^\/+|\/+$/g, '');
      var active = target
        ? (currentPath === target || currentPath.indexOf(target + '/') === 0 || (currentPath.indexOf('blog/') === 0 && target === 'archives'))
        : (currentPath === '');
      a.classList.toggle('active', active);
    });
  }

  function syncDocument(doc, url) {
    document.title = doc.title;

    var desc = doc.querySelector('meta[name="description"]');
    if (desc) {
      var cur = document.querySelector('meta[name="description"]');
      if (!cur) {
        cur = document.createElement('meta');
        cur.setAttribute('name', 'description');
        document.head.appendChild(cur);
      }
      cur.setAttribute('content', desc.getAttribute('content') || '');
    }

    var ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', url.href);

    document.body.classList.toggle('is-home', doc.body.classList.contains('is-home'));
    void document.body.offsetHeight;
    setActiveNav(url);

    var menu = document.getElementById('menu');
    if (menu) menu.classList.remove('open');
  }

  function applyDocument(doc, url, scrollY) {
    var nextMain = doc.getElementById(MAIN_ID);
    var main = document.getElementById(MAIN_ID);
    if (!nextMain || !main) return false;

    main.innerHTML = nextMain.innerHTML;
    executeScripts(main);
    syncDocument(doc, url);
    renderedPath = url.pathname;
    renderedSearch = url.search;

    jumpTo(scrollY || 0);
    if (window.AuroraPage) {
      window.AuroraPage.init();
      window.AuroraPage.refresh();
    }
    if (url.hash) scrollToHash(url.hash);

    main.classList.remove('pjax-enter');
    void main.offsetWidth;
    main.classList.add('pjax-enter');
    setTimeout(function () { main.classList.remove('pjax-enter'); }, 220);

    return true;
  }

  function saveScroll() {
    try {
      history.replaceState(
        Object.assign({}, history.state, { aurora: true, scrollY: window.pageYOffset || 0 }),
        '',
        location.href
      );
    } catch (e) {}
  }

  function load(url, opts) {
    opts = opts || {};
    var href = url.href;
    if (activeController) activeController.abort();

    var cached = opts.noCache ? null : cacheGet(url);
    if (cached) {
      if (activeController) activeController.abort();
      activeController = null;
      pendingHref = '';
      setBusy(false);
      var doc = new DOMParser().parseFromString(cached, 'text/html');
      if (applyDocument(doc, url, opts.scrollY)) {
        if (opts.push !== false) {
          try { history.pushState({ aurora: true, scrollY: 0 }, '', href); } catch (e) {}
        }
        endBar(true);
        return;
      }
    }

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeController = controller;
    pendingHref = href;
    setBusy(true);
    startBar();

    var request = controller
      ? fetch(href, { credentials: 'same-origin', signal: controller.signal })
      : fetch(href, { credentials: 'same-origin' });

    request
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (html) {
        if (controller && controller.signal.aborted) return;
        cacheSet(url, html);
        var doc = new DOMParser().parseFromString(html, 'text/html');
        if (!applyDocument(doc, url, opts.scrollY)) throw new Error('Missing #main');
        if (opts.push !== false) {
          history.pushState({ aurora: true, scrollY: 0 }, '', href);
        }
        endBar(true);
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return;
        endBar(false);
        location.href = href;
      })
      .finally(function () {
        if (activeController === controller) {
          activeController = null;
          pendingHref = '';
          setBusy(false);
        }
      });
  }

  function prefetch(url) {
    if (document.hidden) return;
    if (isSameDocument(url)) return;
    if (cacheGet(url)) return;
    var key = cacheKey(url);
    fetch(key, { credentials: 'same-origin' })
      .then(function (res) { return res.ok ? res.text() : null; })
      .then(function (text) { if (text) cacheSet(url, text); })
      .catch(function () {});
  }

  function schedulePrefetch(url) {
    if (!eligibleUrl(url)) return;
    if (isSameDocument(url) || cacheGet(url)) return;
    clearTimeout(prefetchTimer);
    prefetchHref = url.href;
    prefetchTimer = setTimeout(function () {
      if (prefetchHref !== url.href) return;
      prefetch(url);
    }, 120);
  }

  function cancelPrefetch() {
    clearTimeout(prefetchTimer);
    prefetchHref = '';
  }

  function prefetchMenu() {
    if (document.hidden) return;
    if (navigator.connection && (navigator.connection.saveData || /2g/i.test(navigator.connection.effectiveType || ''))) return;

    var links = Array.prototype.slice.call(document.querySelectorAll('.menu-item'));
    var i = 0;
    function next() {
      if (i >= links.length || document.hidden) return;
      var a = links[i++];
      var url;
      try { url = new URL(a.getAttribute('href') || '/', location.href); } catch (e) { next(); return; }
      if (!eligible(a, url) || cacheGet(url) || isSameDocument(url)) {
        next();
        return;
      }
      fetch(cacheKey(url), { credentials: 'same-origin' })
        .then(function (res) { return res.ok ? res.text() : null; })
        .then(function (text) { if (text) cacheSet(url, text); })
        .catch(function () {})
        .finally(function () { setTimeout(next, 300); });
    }
    next();
  }

  function boot() {
    if (!document.getElementById(MAIN_ID)) return;
    barEl = document.getElementById('pjaxBar');

    try {
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      history.replaceState(
        Object.assign({}, history.state, { aurora: true, scrollY: window.pageYOffset || 0 }),
        '',
        location.href
      );
    } catch (e) {}

    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a) return;

      var raw = a.getAttribute('href');
      if (!raw || raw.charAt(0) === '#') return;

      var url;
      try { url = new URL(raw, location.href); } catch (err) { return; }
      if (!eligible(a, url)) return;

      if (isSameDocument(url)) {
        e.preventDefault();
        if (url.hash) {
          scrollToHash(url.hash);
          history.replaceState(
            Object.assign({}, history.state, { aurora: true, scrollY: window.pageYOffset || 0 }),
            '',
            url.href
          );
        } else {
          jumpTo(0);
        }
        return;
      }

      e.preventDefault();
      if (pendingHref === url.href) return;
      saveScroll();
      load(url, { push: true, scrollY: 0 });
    }, false);

    document.addEventListener('pointerover', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a) return;
      var raw = a.getAttribute('href');
      if (!raw || raw.charAt(0) === '#') return;
      var url;
      try { url = new URL(raw, location.href); } catch (err) { return; }
      if (!eligible(a, url)) return;
      schedulePrefetch(url);
    }, { passive: true });

    document.addEventListener('pointerout', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (a) cancelPrefetch();
    }, { passive: true });

    window.addEventListener('popstate', function (e) {
      var url = new URL(location.href);
      var sameAsRendered = url.pathname === renderedPath && url.search === renderedSearch;
      if (sameAsRendered) {
        if (url.hash) scrollToHash(url.hash);
        else jumpTo(e.state && typeof e.state.scrollY === 'number' ? e.state.scrollY : 0);
        return;
      }
      load(url, {
        push: false,
        scrollY: e.state && typeof e.state.scrollY === 'number' ? e.state.scrollY : 0
      });
    });

    window.addEventListener('pageshow', function (e) {
      if (e.persisted && window.AuroraPage) window.AuroraPage.refresh();
    });

    var scrollSaveTimer = null;
    window.addEventListener('scroll', function () {
      if (scrollSaveTimer) return;
      scrollSaveTimer = setTimeout(function () {
        scrollSaveTimer = null;
        saveScroll();
      }, 200);
    }, { passive: true });

    if ('requestIdleCallback' in window) {
      requestIdleCallback(prefetchMenu, { timeout: 3000 });
    } else {
      setTimeout(prefetchMenu, 1800);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
