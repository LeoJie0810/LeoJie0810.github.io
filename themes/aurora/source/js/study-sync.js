/* ============================================
   Leo's Blog · 学习进度通用同步
   ------------------------------------------------------------
   任何学习页只要引这个脚本，调用：
     StudySync.save("模块id", {
       v: 1,
       title: "电子线路",
       stats: [
         { label: "已掌握", value: 12, total: 60 },
         { label: "正确率", value: 75, unit: "%" }
       ],
       detail: [ { label: "第 1 章", text: "已掌握 5/10 · 不会 2" } ],
       raw: { ... }   // 可选，页面自己恢复进度用
     });
   管理后台会自动多出一列，不需要改 /admin/。
   读取：StudySync.load("模块id") -> Promise(data | null)
   依赖 /js/auth.js（window.LeoAuth），未登录时静默失败。
   ============================================ */
(function () {
  "use strict";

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
          reject(new Error("auth.js 未就绪"));
        }
      }, 100);
    });
  }

  function client() {
    return waitAuth().then(function (A) {
      return Promise.resolve(A.ready()).then(function () {
        var user = A.user();
        if (!user) throw new Error("未登录");
        return { sb: A.client(), user: user };
      });
    });
  }

  var pending = {}, timers = {};

  function flush(module) {
    var payload = pending[module];
    if (!payload) return;
    delete pending[module];
    client().then(function (c) {
      return c.sb.from("study_progress").upsert(
        {
          user_id: c.user.id,
          module: module,
          data: payload,
          updated_at: new Date().toISOString()
        },
        { onConflict: "user_id,module" }
      );
    }).catch(function () { /* 未登录或断网时静默，不打扰学习 */ });
  }

  function save(module, payload) {
    if (!module) return;
    pending[module] = payload;
    clearTimeout(timers[module]);
    timers[module] = setTimeout(function () { flush(module); }, 700);
  }

  function load(module) {
    return client().then(function (c) {
      return c.sb.from("study_progress")
        .select("data,updated_at")
        .eq("user_id", c.user.id)
        .eq("module", module)
        .maybeSingle()
        .then(function (res) {
          if (res.error) return null;
          return (res.data && res.data.data) || null;
        });
    }).catch(function () { return null; });
  }

  window.StudySync = { save: save, flush: flush, load: load };
})();
