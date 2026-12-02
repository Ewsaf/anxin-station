(function () {
  'use strict';

  var DEFAULTS = {
    siteName: '安心驿站',
    logo: '安',
    logoImage: '',
    userPort: 3001,
    adminPort: 3002,
  };

  var config = DEFAULTS;

  function escXml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function requestSync() {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', '/api/public-config', false);
      xhr.send(null);
      if (xhr.status === 200) return JSON.parse(xhr.responseText || '{}');
    } catch (error) {}
    return null;
  }

  function apply(next) {
    if (!next || !next.config) return;
    config = next.config;

    var side = (document.body && document.body.getAttribute('data-site-side')) || 'user';
    var suffix = side === 'admin' ? '管理后台' : side === 'login' ? '登录' : '心理咨询预约';
    document.title = config.siteName + ' · ' + suffix;

    document.querySelectorAll('[data-site-name]').forEach(function (el) {
      el.textContent = config.siteName;
    });

    document.querySelectorAll('[data-site-logo]').forEach(function (el) {
      if (config.logoImage) {
        el.innerHTML = '';
        var img = document.createElement('img');
        img.src = config.logoImage;
        img.alt = '';
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'contain';
        el.appendChild(img);
      } else {
        el.textContent = config.logo;
      }
    });

    var favicon = document.querySelector('link[rel="icon"]');
    if (favicon) {
      var glyph = escXml(String(config.logo || config.siteName || '安').slice(0, 1));
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
        + '<rect width="32" height="32" rx="9" fill="#0f6b5f"/>'
        + '<text x="16" y="22" font-size="18" text-anchor="middle" fill="white" font-family="sans-serif">'
        + glyph + '</text></svg>';
      favicon.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
    }

    document.querySelectorAll('[data-port-link]').forEach(function (el) {
      var key = el.getAttribute('data-port-link') === 'admin' ? 'adminPort' : 'userPort';
      var path = el.getAttribute('data-port-path') || (key === 'adminPort' ? '/admin' : '/');
      el.href = location.protocol + '//' + location.hostname + ':' + config[key] + path;
    });

    window.dispatchEvent(new CustomEvent('anxin-site-change', { detail: config }));
  }

  function refresh() {
    var result = requestSync();
    if (result && result.ok && result.config) apply(result);
    return get();
  }

  function get() {
    return JSON.parse(JSON.stringify(config));
  }

  refresh();

  setInterval(function () {
    fetch('/api/public-config')
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.ok && data.config && JSON.stringify(data.config) !== JSON.stringify(config)) {
          apply(data);
        }
      })
      .catch(function () {});
  }, 3000);

  window.AX_SITE = {
    get: get,
    refresh: refresh,
    apply: function (payload) { apply(payload && payload.config ? payload : { config: payload }); },
  };
})();
