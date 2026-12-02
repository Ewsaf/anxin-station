/* 安心驿站 · 方案3 前后端桥接
   - 保留原始页面设计与 store.js 业务规则
   - 数据流改为 Node + MySQL + Redis 权威存储
   - 使用同源同步请求保证原有同步 API 签名不变
*/
(function () {
  'use strict';

  var TOKEN_KEY = 'anxin.token';

  function token() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }

  function request(method, url, body) {
    var xhr = new XMLHttpRequest();
    xhr.open(method, url, false);
    xhr.setRequestHeader('Content-Type', 'application/json');
    if (token()) xhr.setRequestHeader('Authorization', 'Bearer ' + token());
    try {
      xhr.send(body === undefined ? null : JSON.stringify(body));
    } catch (e) {
      return { status: 0, body: { ok: false, message: '后端服务未启动' } };
    }
    var parsed = null;
    try { parsed = JSON.parse(xhr.responseText || '{}'); } catch (e) { parsed = { ok: false }; }
    return { status: xhr.status, body: parsed };
  }

  var stateVersion = null;

  function goLogin() {
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
    var next = encodeURIComponent(location.pathname + location.search);
    location.replace('/login?next=' + next);
  }

  window.__ANXIN_REMOTE_LOAD__ = function () {
    if (location.pathname.indexOf('/login') >= 0) return null;
    if (!token()) { goLogin(); return null; }
    var result = request('GET', '/api/state');
    if (result.status === 401) { goLogin(); return null; }
    if (result.status === 200 && result.body.ok && result.body.state) {
      if (typeof result.body.version === 'number') stateVersion = result.body.version;
      return result.body.state;
    }
    return null;
  };

  window.__ANXIN_REMOTE_PERSIST__ = function (state) {
    if (!token()) return;
    var result = request('POST', '/api/state', { state: state });
    if (result.status === 401) { goLogin(); return; }
    if (result.status === 403 || result.status === 409) {
      alert(result.body.message || '服务端拒绝了本次操作');
      location.reload();
      return;
    }
    if (result.status === 200 && result.body.ok && typeof result.body.version === 'number') {
      stateVersion = result.body.version;
    }
    if (result.status !== 200 || !result.body.ok) {
      console.warn('[anxin] 状态同步失败', result.body);
    }
  };

  function pollStateChange() {
    if (!token() || location.pathname.indexOf('/login') >= 0) return;
    fetch('/api/state-version', {
      headers: { Authorization: 'Bearer ' + token() },
      cache: 'no-store'
    })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (!data || !data.ok || typeof data.version !== 'number') return;
        if (stateVersion === null) { stateVersion = data.version; return; }
        if (data.version === stateVersion) return;
        var active = document.activeElement;
        if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
        var state = window.__ANXIN_REMOTE_LOAD__(true);
        if (!state || !state.appointments) return;
        stateVersion = data.version;
        window.dispatchEvent(new CustomEvent('anxin-state-change', { detail: state }));
      })
      .catch(function () {});
  }

  setInterval(pollStateChange, 3000);

  window.AX_REMOTE = {
    logout: function () {
      if (token()) request('POST', '/api/auth/logout', {});
      try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
      location.replace('/login');
    },
    token: token,
  };
})();
