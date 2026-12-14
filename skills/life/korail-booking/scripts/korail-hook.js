// 코레일 열차조회(web_s, DynaPath 난독화 URL) XHR 응답을 가로채 window.__korailSched 에 보관.
(() => {
  if (window.__korailHooked) return; window.__korailHooked = true;
  window.__korailSched = [];
  const o = XMLHttpRequest.prototype.open, s = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__u = String(u); return o.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function (b) {
    const x = this;
    x.addEventListener("load", () => {
      try {
        const t = x.responseText || "";
        if (t.includes('"trn_infos"')) {
          const j = JSON.parse(t);
          const fd = {}; if (b instanceof FormData) for (const [k, v] of b.entries()) fd[k] = String(v);
          window.__korailSched.push({ at: Date.now(), url: x.__u, req: fd, res: j });
          if (window.__korailSched.length > 5) window.__korailSched.shift();
        }
      } catch (e) {}
    });
    return s.apply(this, arguments);
  };
})();
