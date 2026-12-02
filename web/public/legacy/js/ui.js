/* ============================================================
   安心驿站 · UI 交互层
   弹窗（焦点陷阱）/ Toast / 签名板 / 零依赖 SVG 图表
   ============================================================ */

(function (global) {
  'use strict';

  const U = global.AX.util;

  /* ---------------------------------------------------------
     图标
     --------------------------------------------------------- */

  const PATHS = {
    calendar: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M8 3v3.5M16 3v3.5M3 9.5h18"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20c.6-3.8 3.6-5.8 7.2-5.8s6.6 2 7.2 5.8"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M2.8 19.5c.5-3.4 3-5.2 6.2-5.2s5.7 1.8 6.2 5.2"/><path d="M16 5.4a3.2 3.2 0 0 1 0 6.2M17.6 14.6c2.1.4 3.4 1.9 3.8 4.4"/>',
    phone: '<path d="M6.5 3.5h3l1.4 3.6-2 1.4a10 10 0 0 0 5.1 5.1l1.4-2 3.6 1.4v3c0 1.1-.9 2-2 2A14.5 14.5 0 0 1 4.5 5.5c0-1.1.9-2 2-2Z"/>',
    check: '<path d="M4.5 12.5 9.5 17.5 19.5 6.5"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12.2 10.8 15 16 9.4"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    alert: '<path d="M12 3.8 2.6 20h18.8L12 3.8Z"/><path d="M12 9.5v4.6M12 17.2v.1"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.2M12 7.9v.1"/>',
    star: '<path d="m12 3.4 2.5 5.2 5.6.8-4 4 .9 5.7-5-2.8-5 2.8.9-5.7-4-4 5.6-.8L12 3.4Z"/>',
    arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    chevronRight: '<path d="M9 5l7 7-7 7"/>',
    chevronLeft: '<path d="M15 5l-7 7 7 7"/>',
    chevronDown: '<path d="M5 9l7 7 7-7"/>',
    minus: '<path d="M5 12h14"/>',
    edit: '<path d="M4 20h4L19 9a2.5 2.5 0 0 0-3.5-3.5L4.5 16.5V20Z"/><path d="M14.5 5.5 18.5 9.5"/>',
    download: '<path d="M12 3.5v11M7.5 10l4.5 4.5L16.5 10"/><path d="M4.5 18.5h15"/>',
    upload: '<path d="M12 15.5v-11M7.5 9 12 4.5 16.5 9"/><path d="M4.5 18.5h15"/>',
    bell: '<path d="M18 15.5V11a6 6 0 1 0-12 0v4.5L4.5 18h15L18 15.5Z"/><path d="M9.8 18a2.2 2.2 0 0 0 4.4 0"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8"/>',
    chart: '<path d="M4 20V4M4 20h16"/><rect x="7" y="12" width="3" height="5"/><rect x="12.5" y="8.5" width="3" height="8.5"/><rect x="18" y="14.5" width="3" height="2.5"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
    shield: '<path d="M12 3 5 6v5.5c0 4.4 2.9 7.8 7 9.5 4.1-1.7 7-5.1 7-9.5V6l-7-3Z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M16.3 16.3 21 21"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.2a1.6 1.6 0 0 0 1.6 1.5h6.2a1.6 1.6 0 0 0 1.6-1.5L17.5 7"/>',
    logout: '<path d="M9 4.5H6a1.8 1.8 0 0 0-1.8 1.8v11.4A1.8 1.8 0 0 0 6 19.5h3"/><path d="M15.5 8 20 12l-4.5 4M20 12H9.5"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    home: '<path d="M4 10.5 12 4l8 6.5V20H4v-9.5Z"/><path d="M9.5 20v-5.5h5V20"/>',
    file: '<path d="M13.5 3.5H7A1.8 1.8 0 0 0 5.2 5.3v13.4A1.8 1.8 0 0 0 7 20.5h10a1.8 1.8 0 0 0 1.8-1.8V8.8L13.5 3.5Z"/><path d="M13.5 3.5V9h5M8.5 13h7M8.5 16.5h4.5"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-9.8A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 3C19.5 15.4 12 20 12 20Z"/>',
    activity: '<path d="M3 12h4l2.5-7 5 14 2.5-7h4"/>',
    key: '<circle cx="8" cy="15.5" r="3.8"/><path d="M10.8 12.7 19 4.5M16 7.5l2 2M14 9.5l2 2"/>',
    moon: '<path d="M20 14.2A8.2 8.2 0 0 1 9.8 4 8.6 8.6 0 1 0 20 14.2Z"/>',
    scan: '<path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M20 8.5V6a2 2 0 0 0-2-2h-2.5M4 15.5V18a2 2 0 0 0 2 2h2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5"/><path d="M4 12h16"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.4"/><path d="M20 4.5V11h-6.5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
    send: '<path d="M21 3 10.5 13.5M21 3l-7 18-3.5-7.5L3 10l18-7Z"/>',
    filter: '<path d="M3.5 5.5h17l-6.5 7.5V20l-4-2v-5L3.5 5.5Z"/>',
    sparkle: '<path d="M12 3.5 13.8 9l5.5 1.8-5.5 1.8L12 18l-1.8-5.4L4.7 10.8 10.2 9 12 3.5Z"/>',
    book: '<path d="M4 5.2A2 2 0 0 1 6 3.2h5v17.6H6a2 2 0 0 1-2-2V5.2Z"/><path d="M20 5.2a2 2 0 0 0-2-2h-5v17.6h5a2 2 0 0 0 2-2V5.2Z"/>'
  };

  function icon(name, size, extra) {
    const p = PATHS[name] || PATHS.info;
    const s = size || 18;
    return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor"
      stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
      ${extra || ''}>${p}</svg>`;
  }

  /* ---------------------------------------------------------
     Toast
     --------------------------------------------------------- */

  function toastRoot() {
    let r = document.querySelector('.toast-root');
    if (!r) {
      r = document.createElement('div');
      r.className = 'toast-root';
      r.setAttribute('role', 'status');
      r.setAttribute('aria-live', 'polite');
      document.body.appendChild(r);
    }
    return r;
  }

  let toastTimer = 0;
  function toast(message, type, duration) {
    const root = toastRoot();
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' toast--' + type : '');
    const ic = type === 'ok' ? 'checkCircle' : type === 'danger' ? 'alert' : type === 'warn' ? 'alert' : 'info';
    el.innerHTML = `<span class="toast__icon">${icon(ic, 16)}</span><span>${U.esc(message)}</span>`;
    root.appendChild(el);

    // 最多同时 3 条
    while (root.children.length > 3) root.firstElementChild.remove();

    const ttl = duration || (type === 'danger' ? 3600 : 2600);
    clearTimeout(toastTimer);
    setTimeout(() => {
      el.classList.add('toast--out');
      setTimeout(() => el.remove(), 240);
    }, ttl);
  }

  /* ---------------------------------------------------------
     弹窗（含焦点陷阱）
     --------------------------------------------------------- */

  const FOCUSABLE = 'a[href],button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])';

  let openLayers = [];

  function modal(opts) {
    const layer = document.createElement('div');
    layer.className = 'modal-layer';
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    if (opts.labelledBy) layer.setAttribute('aria-labelledby', opts.labelledBy);

    const sizeCls = opts.size === 'sm' ? ' modal--sm' : opts.size === 'lg' ? ' modal--lg' : '';
    const showClose = opts.dismissible !== false;

    layer.innerHTML = `
      <div class="modal${sizeCls}" role="document">
        <div class="modal__head">
          <div>
            <h2 class="modal__title" id="${opts.labelledBy || 'modal-title-' + Date.now()}">${opts.title || ''}</h2>
            ${opts.sub ? `<p class="modal__sub">${opts.sub}</p>` : ''}
          </div>
          ${showClose ? `<button class="modal__close" type="button" aria-label="关闭">${icon('x', 17)}</button>` : ''}
        </div>
        <div class="modal__body">${opts.body || ''}</div>
        ${opts.foot === null ? '' : `<div class="modal__foot">${opts.foot || ''}</div>`}
      </div>`;

    document.body.appendChild(layer);
    document.body.style.overflow = 'hidden';

    const prevFocus = document.activeElement;
    const modalEl = layer.querySelector('.modal');

    function close(result) {
      layer.style.animation = 'fadeIn .16s reverse';
      layer.querySelector('.modal').style.animation = 'popIn .16s reverse';
      setTimeout(() => {
        layer.remove();
        openLayers = openLayers.filter(l => l !== close);
        if (!openLayers.length) document.body.style.overflow = '';
        if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) {}
      }, 150);
      if (opts.onClose) opts.onClose(result);
    }

    openLayers.push(close);

    const closeBtn = layer.querySelector('.modal__close');
    if (closeBtn) closeBtn.addEventListener('click', () => close(null));

    if (opts.dismissible !== false) {
      layer.addEventListener('mousedown', e => {
        if (e.target === layer) close(null);
      });
    }

    // 焦点陷阱
    layer.addEventListener('keydown', e => {
      if (e.key === 'Tab') {
        const items = [...modalEl.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    // 自动聚焦
    requestAnimationFrame(() => {
      const target = opts.autofocus ? layer.querySelector(opts.autofocus) : layer.querySelector(FOCUSABLE);
      if (target) target.focus();
      else modalEl.setAttribute('tabindex', '-1');
    });

    return { el: layer, modal: modalEl, close };
  }

  function confirmDialog(opts) {
    return new Promise(resolve => {
      let settled = false;
      const m = modal({
        size: 'sm',
        title: opts.title || '确认操作',
        body: `<p style="color:var(--ink-2)">${opts.message || ''}</p>`,
        foot: `<button class="btn" type="button" data-act="no">${opts.cancelText || '再想想'}</button>
               <button class="btn ${opts.danger ? 'btn--danger' : 'btn--primary'}" type="button" data-act="yes">${opts.confirmText || '确认'}</button>`,
        autofocus: '[data-act="no"]',
        onClose: () => { if (!settled) { settled = true; resolve(false); } }
      });
      m.el.querySelector('[data-act="yes"]').addEventListener('click', () => {
        settled = true; m.close(); resolve(true);
      });
      m.el.querySelector('[data-act="no"]').addEventListener('click', () => {
        settled = true; m.close(); resolve(false);
      });
    });
  }

  // 全局 ESC
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && openLayers.length) {
      e.stopPropagation();
      const fn = openLayers[openLayers.length - 1];
      fn(null);
    }
  });

  /* ---------------------------------------------------------
     手写签名板
     --------------------------------------------------------- */

  function SignaturePad(canvas) {
    const ctx = canvas.getContext('2d');
    const wrap = canvas.closest('.sign-pad');
    let drawing = false;
    let hasInk = false;
    let last = null;

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const data = hasInk ? canvas.toDataURL() : null;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#1b2b28';
      if (data) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height);
        img.src = data;
      }
    }

    function pos(e) {
      const r = canvas.getBoundingClientRect();
      const p = e.touches ? e.touches[0] : e;
      return { x: p.clientX - r.left, y: p.clientY - r.top };
    }

    function start(e) {
      e.preventDefault();
      drawing = true;
      wrap.classList.add('is-active');
      last = pos(e);
      // 点一个点
      ctx.beginPath();
      ctx.arc(last.x, last.y, 1.2, 0, Math.PI * 2);
      ctx.fillStyle = '#1b2b28';
      ctx.fill();
      if (!hasInk) { hasInk = true; wrap.classList.add('has-ink'); }
      emit();
    }

    function move(e) {
      if (!drawing) return;
      e.preventDefault();
      const p = pos(e);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      // 二次平滑
      const mx = (last.x + p.x) / 2;
      const my = (last.y + p.y) / 2;
      ctx.quadraticCurveTo(last.x, last.y, mx, my);
      ctx.stroke();
      last = p;
      emit();
    }

    function end() {
      if (!drawing) return;
      drawing = false;
      wrap.classList.remove('is-active');
      emit();
    }

    function emit() {
      canvas.dispatchEvent(new CustomEvent('sign:change', { detail: { empty: !hasInk } }));
    }

    canvas.addEventListener('pointerdown', e => {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件不支持捕获 */ }
      start(e);
    });
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', end);

    let rt;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(resize, 180);
    });

    resize();

    return {
      clear() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        hasInk = false;
        wrap.classList.remove('has-ink');
        emit();
      },
      get empty() { return !hasInk; },
      /** 导出压缩后的 dataURL */
      toDataURL() {
        if (!hasInk) return null;
        const off = document.createElement('canvas');
        const ratio = 320 / canvas.width;
        off.width = 320;
        off.height = Math.round(canvas.height * ratio);
        const o = off.getContext('2d');
        o.fillStyle = '#fff';
        o.fillRect(0, 0, off.width, off.height);
        o.drawImage(canvas, 0, 0, off.width, off.height);
        return off.toDataURL('image/jpeg', 0.72);
      },
      isEmpty: () => !hasInk
    };
  }

  /* ---------------------------------------------------------
     图表（SVG，零依赖）
     --------------------------------------------------------- */

  /** 柱状图：data = [{label, count, done}] */
  function barChart(container, data, opts) {
    opts = opts || {};
    const W = 560, H = opts.height || 190;
    const padL = 34, padR = 10, padT = 14, padB = 26;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const max = Math.max(1, ...data.map(d => d.count));
    const step = innerW / data.length;
    const bw = Math.min(34, step * 0.52);

    const ticks = 4;
    let grid = '';
    for (let i = 0; i <= ticks; i++) {
      const v = Math.round(max * i / ticks);
      const y = padT + innerH - (innerH * i / ticks);
      grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e8e2d8" stroke-width="1" stroke-dasharray="${i === 0 ? '0' : '3 4'}"/>`;
      grid += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#a8b5b1">${v}</text>`;
    }

    let bars = '';
    data.forEach((d, i) => {
      const h = innerH * (d.count / max);
      const x = padL + step * i + (step - bw) / 2;
      const y = padT + innerH - h;
      const doneH = innerH * ((d.done || 0) / max);
      bars += `<g class="bar-g" data-i="${i}">
        <rect x="${x}" y="${padT}" width="${bw}" height="${innerH}" fill="transparent"/>
        <rect x="${x}" y="${y}" width="${bw}" height="${Math.max(h, d.count ? 2 : 0)}" rx="4" fill="url(#barGrad)" opacity=".95">
        </rect>
        ${d.done ? `<rect x="${x}" y="${padT + innerH - doneH}" width="${bw}" height="${Math.max(doneH, 2)}" rx="4" fill="#0f6b5f"/>` : ''}
        <text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#7d918c">${d.label}</text>
        <text x="${x + bw / 2}" y="${y - 5}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#455954" opacity="${d.count ? 1 : 0}">${d.count}</text>
      </g>`;
    });

    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img"
           aria-label="近 7 日预约趋势柱状图" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#8dc4b8"/>
            <stop offset="100%" stop-color="#c9e3dc"/>
          </linearGradient>
        </defs>
        ${grid}${bars}
      </svg>`;
  }

  /** 环形图：segments = [{label, value, color}] */
  function donutChart(container, segments, opts) {
    opts = opts || {};
    const size = 168, r = 62, cx = size / 2, cy = size / 2, sw = 20;
    const total = segments.reduce((s, x) => s + x.value, 0) || 1;
    const C = 2 * Math.PI * r;
    let offset = 0;
    let arcs = '';
    segments.forEach(seg => {
      if (!seg.value) return;
      const frac = seg.value / total;
      const dash = frac * C;
      arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="${sw}"
        stroke-dasharray="${Math.max(dash - 3, 0)} ${C - Math.max(dash - 3, 0)}"
        stroke-dashoffset="${-offset}" stroke-linecap="round"
        transform="rotate(-90 ${cx} ${cy})"/>`;
      offset += dash;
    });

    const centerLabel = opts.centerValue != null ? opts.centerValue : total;
    const centerSub = opts.centerLabel || '总预约';

    container.innerHTML = `
      <div class="donut-wrap">
        <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="预约状态分布">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#f2ece3" stroke-width="${sw}"/>
          ${arcs}
          <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="24" font-weight="700" fill="#1b2b28">${centerLabel}</text>
          <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="10" fill="#7d918c">${centerSub}</text>
        </svg>
        <ul class="legend">
          ${segments.map(s => `<li><i style="background:${s.color}"></i><span>${s.label}</span><b>${s.value}</b></li>`).join('')}
        </ul>
      </div>`;
  }

  /** 横向条形：items = [{label, value, sub}] */
  function hBarChart(container, items, opts) {
    opts = opts || {};
    const max = Math.max(1, ...items.map(i => i.value));
    container.innerHTML = `<ul class="hbars">${items.map(it => `
      <li>
        <div class="hbars__top">
          <span class="hbars__label">${U.esc(it.label)}</span>
          <span class="hbars__val">${U.esc(it.sub != null ? it.sub : it.value)}</span>
        </div>
        <div class="hbars__track">
          <div class="hbars__fill" style="width:${Math.max(it.value / max * 100, it.value ? 3 : 0)}%;${it.color ? 'background:' + it.color : ''}"></div>
        </div>
      </li>`).join('')}</ul>`;
  }

  /* ---------------------------------------------------------
     其他辅助
     --------------------------------------------------------- */

  /** 状态徽章 */
  function statusBadge(status) {
    const s = global.AX.STATUS[status] || { label: status, cls: 'muted' };
    return `<span class="badge badge--${s.cls}">${s.label}</span>`;
  }

  function crisisBadge(level) {
    if (!level) return '<span class="badge badge--muted badge--plain">未评估</span>';
    const c = global.AX.CRISIS[level];
    return `<span class="badge badge--${c.cls}">${c.label}</span>`;
  }

  /** 渲染星级 */
  function starsHtml(rating, size) {
    const s = size || 14;
    let out = '';
    for (let i = 1; i <= 5; i++) {
      out += `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="${i <= rating ? '#d99b28' : '#e0d9cd'}"
        aria-hidden="true"><path d="m12 3.4 2.5 5.2 5.6.8-4 4 .9 5.7-5-2.8-5 2.8.9-5.7-4-4 5.6-.8L12 3.4Z"/></svg>`;
    }
    return `<span class="stars-static" role="img" aria-label="${rating} 星">${out}</span>`;
  }

  /** 复制到剪贴板 */
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('已复制到剪贴板', 'ok');
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast('已复制到剪贴板', 'ok'); } catch (e2) { toast('复制失败', 'danger'); }
      ta.remove();
    }
  }

  global.AX.ui = {
    icon, toast, modal, confirm: confirmDialog, SignaturePad,
    barChart, donutChart, hBarChart,
    statusBadge, crisisBadge, starsHtml, copy
  };

})(window);
