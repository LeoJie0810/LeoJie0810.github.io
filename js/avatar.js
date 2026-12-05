/* ============================================
   Leo's Blog · 默认头像生成
   没有上传头像的账号，用名字生成一个稳定的渐变字母头像
   （同一个名字每次生成结果一致）
   对外接口 window.LeoAvatar：
     url(name)      -> data:image/svg+xml 地址
     initial(name)  -> 取到的首字
   ============================================ */
(function () {
  "use strict";

  var PALETTE = [
    ["#b4552d", "#d98352"],
    ["#286c61", "#4f9c86"],
    ["#3f6ea5", "#6f9ac9"],
    ["#7a5aa0", "#a486c6"],
    ["#a3543f", "#c9826a"],
    ["#4f7a3f", "#7ba562"],
    ["#a34a6a", "#c97c99"],
    ["#8a6a2f", "#b99e62"]
  ];

  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function initial(name) {
    var s = (name || "").replace(/^@+/, "").trim();
    if (!s) return "?";
    var c = Array.from ? Array.from(s)[0] : s.charAt(0);
    if (/[a-z]/.test(c)) return c.toUpperCase();
    return c;
  }

  function escXml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c];
    });
  }

  function url(name) {
    var key = (name || "").trim() || "?";
    var pair = PALETTE[hash(key) % PALETTE.length];
    var ch = initial(key);
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="' + pair[0] + '"/>' +
          '<stop offset="1" stop-color="' + pair[1] + '"/>' +
        '</linearGradient></defs>' +
        '<rect width="120" height="120" rx="60" fill="url(#g)"/>' +
        '<text x="60" y="63" text-anchor="middle" dominant-baseline="central" ' +
          'font-family="-apple-system,BlinkMacSystemFont,Segoe UI,PingFang SC,Microsoft YaHei,sans-serif" ' +
          'font-size="52" font-weight="600" fill="#ffffff">' + escXml(ch) + '</text>' +
      '</svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  window.LeoAvatar = { url: url, initial: initial };
})();
