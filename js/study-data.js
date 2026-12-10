/* ============================================
   Leo's Blog · 私有题库读取
   ------------------------------------------------------------
   题库放在 Supabase 的私有 bucket `study-data` 里，匿名下载不到。
   页面这样用：

     LeoStudyData.load('maogai.json')
       .then(function(data){ init(data); })
       .catch(function(err){ showError(err); });

   依赖 /js/auth.js（window.LeoAuth）。未登录时会 reject('未登录')。
   文件清单：maogai.json / gailyulun.json / modian.json / shudian.json
   ============================================ */
(function () {
  'use strict';

  var BUCKET = 'study-data';
  var CACHE = {};   /* 同一页面内重复 load 只下载一次 */

  function waitAuth() {
    return new Promise(function (resolve, reject) {
      if (window.LeoAuth) return resolve(window.LeoAuth);
      var tries = 0;
      var timer = setInterval(function () {
        if (window.LeoAuth) {
          clearInterval(timer);
          resolve(window.LeoAuth);
        } else if (++tries > 120) {
          clearInterval(timer);
          reject(new Error('账号模块没加载出来'));
        }
      }, 100);
    });
  }

  function load(name) {
    if (CACHE[name]) return CACHE[name];

    CACHE[name] = waitAuth()
      .then(function (A) {
        return Promise.resolve(A.ready()).then(function () { return A; });
      })
      .then(function (A) {
        if (!A.user()) throw new Error('未登录');
        var sb = A.client();
        if (!sb) throw new Error('账号服务未就绪');
        return sb.storage.from(BUCKET).download(name);
      })
      .then(function (res) {
        if (res.error) throw res.error;
        /* supabase-js 在部分版本里 download 直接把 blob 放在返回值上 */
        var blob = (res.data && res.data.blob) ? res.data.blob : res.data;
        if (blob && typeof blob.text === 'function') return blob.text();
        if (blob instanceof ArrayBuffer) return new TextDecoder('utf-8').decode(blob);
        throw new Error('题库返回格式异常');
      })
      .then(function (text) {
        try {
          return JSON.parse(text);
        } catch (e) {
          throw new Error('题库 JSON 解析失败');
        }
      })
      .catch(function (err) {
        delete CACHE[name];      /* 失败不缓存，允许重试 */
        throw err;
      });

    return CACHE[name];
  }

  /* 把错误翻成给用户看的话 */
  function errText(err) {
    var m = (err && (err.message || err.error_description)) || '';
    if (/未登录/.test(m)) return '请先登录后再打开这个页面。';
    if (/JWT|token|401|403/i.test(m)) return '登录状态失效了，请刷新页面重新登录。';
    if (/not found|does not exist|NoSuchKey/i.test(m)) return '题库读不到：文件没上传，或当前账号没有读取权限。';
    if (/bucket/i.test(m)) return '题库存储还没配置好，请联系站长。';
    return '题库加载失败：' + (m || '未知错误');
  }

  window.LeoStudyData = { load: load, errText: errText, bucket: BUCKET };
})();
