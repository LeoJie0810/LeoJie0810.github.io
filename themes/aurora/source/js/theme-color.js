/* ============================================
   Leo's Blog · 跟随主题的 theme-color
   ------------------------------------------------------------
   iOS Safari 的状态栏 / 浏览器顶栏颜色只认 <meta name="theme-color">，
   不认 CSS 里的深色背景。这个脚本在 head 里同步执行，尽早写入正确的颜色；
   之后主题切换（html[data-theme] 变化）、系统深浅色变化、其他标签页切换主题
   都会自动更新。
   ============================================ */
(function () {
  'use strict';
  var LIGHT = '#f7f5f1';
  var DARK = '#141210';
  var KEY = 'aurora_theme';
  var docEl = document.documentElement;
  var mql = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function resolved() {
    var attr = docEl.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
    var t = null;
    try { t = localStorage.getItem(KEY); } catch (e) {}
    if (t === 'dark' || t === 'light') return t;
    return (mql && mql.matches) ? 'dark' : 'light';
  }

  function apply() {
    var dark = resolved() === 'dark';
    var meta = document.getElementById('themeColor');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.id = 'themeColor';
      (document.head || docEl).appendChild(meta);
    }
    meta.setAttribute('content', dark ? DARK : LIGHT);
    /* 让浏览器原生控件、滚动条、回弹区域也跟着走 */
    docEl.style.colorScheme = dark ? 'dark' : 'light';
  }

  apply();

  if (mql) {
    var onSys = function () { apply(); };
    if (mql.addEventListener) mql.addEventListener('change', onSys);
    else if (mql.addListener) mql.addListener(onSys);
  }
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(); });
  window.addEventListener('pageshow', apply);
  if (window.MutationObserver) {
    new MutationObserver(apply).observe(docEl, { attributes: true, attributeFilter: ['data-theme'] });
  }
})();
