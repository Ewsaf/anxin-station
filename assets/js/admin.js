/* ============================================================
   安心驿站 · 后台（管理员 / 咨询师 / 引导师）
   ============================================================ */

(function () {
  'use strict';

  const U = window.AX.util;
  const UI = window.AX.ui;
  const ST = window.AX.store;
  const icon = UI.icon;
  const toast = UI.toast;
  const esc = U.esc;

  ST.init();

  window.addEventListener('anxin-state-change', () => {
    if (typeof render === 'function') render();
  });

  let applyingSite = false;
  window.addEventListener('anxin-site-change', (event) => {
    if (applyingSite) return;
    applyingSite = true;
    try {
      if (typeof renderSidebar === 'function' && sidebar) renderSidebar();
      const detail = event && event.detail;
      if (detail && window.AX_SITE && window.AX_SITE.apply) window.AX_SITE.apply(detail);
    } finally {
      applyingSite = false;
    }
  });

  /* ---------------------------------------------------------
     角色与菜单
     --------------------------------------------------------- */

  const ROLES = {
    admin: {
      name: '张管理员',
      short: '管',
      label: '管理员',
      desc: '全局权限',
      menus: [
        { group: '总览', items: [{ k: 'dashboard', label: '工作台', ic: 'grid' }] },
        {
          group: '预约与来访', items: [
            { k: 'appointments', label: '预约管理', ic: 'calendar' },
            { k: 'blacklist', label: '黑名单', ic: 'shield' }
          ]
        },
        {
          group: '运营', items: [
            { k: 'schedule', label: '排班管理', ic: 'clock' },
            { k: 'counselors', label: '咨询师信息', ic: 'users' },
            { k: 'stats', label: '统计分析', ic: 'chart' },
            { k: 'notify', label: '通知中心', ic: 'bell' },
            { k: 'config', label: '系统配置', ic: 'settings' }
          ]
        }
      ]
    },
    counselor: {
      name: '陈静',
      short: '陈',
      label: '咨询师',
      desc: '仅本人数据',
      menus: [
        {
          group: '我的工作', items: [
            { k: 'c-today', label: '今日预约', ic: 'calendar' },
            { k: 'c-all', label: '全部来访', ic: 'file' },
            { k: 'c-records', label: '陪伴记录', ic: 'book' }
          ]
        },
        {
          group: '服务管理', items: [
            { k: 'c-evals', label: '我的评价', ic: 'star' },
            { k: 'c-shifts', label: '换班申请', ic: 'refresh' }
          ]
        }
      ]
    },
    guide: {
      name: '王阿姨',
      short: '王',
      label: '引导师',
      desc: '现场管理',
      menus: [
        {
          group: '现场', items: [
            { k: 'g-checkin', label: '今日到场', ic: 'checkCircle' },
            { k: 'g-walkin', label: '信息补录', ic: 'edit' }
          ]
        }
      ]
    }
  };

  const PAGE_META = {
    dashboard: { title: '工作台', sub: '今日预约与关键指标一览', crumb: ['运营总览'] },
    appointments: { title: '预约管理', sub: '查看、筛选与导出全部来访预约', crumb: ['预约与来访'] },
    blacklist: { title: '黑名单管理', sub: '按证件号约束，期满自动解除', crumb: ['预约与来访'] },
    schedule: { title: '排班管理', sub: '咨询师值班表维护，与预约日历联动', crumb: ['运营'] },
    counselors: { title: '咨询师信息', sub: '基本信息、标识信息与公开设置', crumb: ['运营'] },
    stats: { title: '统计分析', sub: '预约、评价与咨询量的多维统计', crumb: ['运营'] },
    notify: { title: '通知中心', sub: '一键下发暂停咨询通知与历史记录', crumb: ['运营'] },
    config: { title: '系统配置', sub: '时段规则、文档内容与功能开关', crumb: ['运营'] },
    'c-today': { title: '今日预约', sub: '今日排班对应的来访安排', crumb: ['我的工作'] },
    'c-all': { title: '全部来访', sub: '与本人相关的全部预约记录', crumb: ['我的工作'] },
    'c-records': { title: '陪伴记录', sub: '撰写与查阅咨询陪伴记录', crumb: ['我的工作'] },
    'c-evals': { title: '我的评价', sub: '来访者对本人服务的评价', crumb: ['服务管理'] },
    'c-shifts': { title: '换班申请', sub: '提交与查看换班审批状态', crumb: ['服务管理'] },
    'g-checkin': { title: '今日到场', sub: '核对信息后确认到场，可撤回', crumb: ['现场'] },
    'g-walkin': { title: '信息补录', sub: '为未预约到访者现场登记', crumb: ['现场'] }
  };

  const S = {
    role: 'admin',
    page: 'dashboard',
    search: '',
    apptFilter: { status: 'all', room: 'all', period: 'all' },
    selectedAppts: [],
    selectedCounselors: [],
    notifyConfig: {
      wecom: { enabled: false, targets: ['授权人'] },
      email: { enabled: false, recipients: [] },
      sms: { enabled: false, endpoint: '', method: 'GET', phoneParam: 'phone', messageParam: 'message' },
      staff: {},
      template: '',
    },
    pageNo: 1,
    pageSize: 10,
    scheduleWeekOffset: 0,
    scheduleDate: '',          // 排班工作台当前查看日期
    scheduleView: 'month',     // 排班视图：month / week / list
    scheduleCounselor: '',     // 排班咨询师筛选
    configTab: 'site',         // 系统设置当前分组
    statPeriod: 'month'
  };

  let hooks = [];

  /* ---------------------------------------------------------
     DOM 引用
     --------------------------------------------------------- */

  const shell = document.getElementById('shell');
  const sidebar = document.getElementById('sidebar');
  const topEl = document.getElementById('adminTop');
  const bodyEl = document.getElementById('adminBody');

  /* ---------------------------------------------------------
     侧边栏
     --------------------------------------------------------- */

  function renderSidebar() {
    const role = ROLES[S.role];
    const counts = {
      appointments: ST.state.appointments.filter(a => a.date === U.key(U.today())).length,
      blacklist: ST.state.blacklist.filter(b => b.status === 'active').length,
      'c-today': ST.state.appointments.filter(a => a.date === U.key(U.today()) && a.counselorId === 'c1').length,
      'c-records': ST.state.records.filter(r => r.counselorId === 'c1').length,
      'g-checkin': ST.state.appointments.filter(a => a.date === U.key(U.today())).length
    };

    sidebar.innerHTML = `
      <div class="sidebar__brand">
        <span class="sidebar__glyph" data-site-logo>安</span>
        <div>
          <div class="sidebar__name" data-site-name>安心驿站</div>
          <div class="sidebar__sub">Management</div>
        </div>
      </div>

      <nav class="sidebar__nav" aria-label="后台导航">
        ${role.menus.map(g => `
          <div class="nav-group">
            <div class="nav-group__label">${esc(g.group)}</div>
            ${g.items.map(it => `
              <button class="nav-item" data-act="nav" data-page="${it.k}"
                ${S.page === it.k ? 'aria-current="page"' : ''}>
                ${icon(it.ic, 17)}
                <span>${esc(it.label)}</span>
                ${counts[it.k] ? `<span class="nav-item__count">${counts[it.k]}</span>` : ''}
              </button>`).join('')}
          </div>`).join('')}
      </nav>

      <div class="sidebar__foot">
        <a class="user-chip" data-port-link="user" data-port-path="/" href="http://127.0.0.1:3001/" style="text-decoration:none">
          <span class="user-chip__av">${esc(role.short)}</span>
          <span style="flex:1;min-width:0">
            <span class="user-chip__n">${esc(role.name)}</span>
            <span class="user-chip__r">${esc(role.label)} · ${esc(role.desc)}</span>
          </span>
          ${icon('logout', 15)}
        </a>
      </div>`;
  }

  /* ---------------------------------------------------------
     顶部栏
     --------------------------------------------------------- */

  function renderTop() {
    const meta = PAGE_META[S.page] || PAGE_META.dashboard;
    const unread = ST.state.notices.filter(n => !n.read).length;

    topEl.innerHTML = `
      <button class="admin-top__menu" data-act="nav-toggle" aria-label="打开导航">${icon('menu', 20)}</button>
      <div class="crumb">
        <span class="crumb__mid">${esc(meta.crumb[0])}</span>
        <span class="crumb__sep crumb__mid">/</span>
        <span class="crumb__now">${esc(meta.title)}</span>
      </div>
      <div class="admin-top__right">
        <div class="search-box">
          ${icon('search', 15)}
          <input type="search" id="globalSearch" placeholder="搜索姓名 / 手机号 / 编号" value="${esc(S.search)}"
            aria-label="全局搜索">
        </div>
        <label class="role-switch">
          ${icon('user', 14)}
          <span class="sr-only">切换角色</span>
          <select id="roleSelect" aria-label="切换角色">
            ${Object.entries(ROLES).map(([k, v]) =>
              `<option value="${k}" ${S.role === k ? 'selected' : ''}>${v.label}</option>`).join('')}
          </select>
        </label>
        <button class="bell-btn" data-act="notify" aria-label="通知">
          ${icon('bell', 17)}
          ${unread ? '<span class="bell-btn__dot"></span>' : ''}
        </button>
      </div>`;
  }

  /* ---------------------------------------------------------
     通用部件
     --------------------------------------------------------- */

  function statCard(opts) {
    return `
      <article class="stat-card ${opts.cls || ''}">
        <div class="stat-card__label">${opts.icon ? icon(opts.icon, 13) : ''}${esc(opts.label)}</div>
        <div class="stat-card__val">${opts.value}<span class="stat-card__unit">${opts.unit || ''}</span></div>
        <div class="stat-card__foot">${opts.foot || ''}</div>
        ${opts.spark || ''}
      </article>`;
  }

  function miniSpark(values, color) {
    const w = 62, h = 26;
    const max = Math.max(1, ...values);
    const pts = values.map((v, i) =>
      `${(i / (values.length - 1)) * w},${h - (v / max) * (h - 4) - 2}`).join(' ');
    return `<svg class="stat-card__spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <polyline points="${pts}" fill="none" stroke="${color || '#0f6b5f'}" stroke-width="1.6"
        stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  function emptyState(title, text, actLabel, act) {
    return `<div class="empty">
      <div class="empty__icon">${icon('file', 22)}</div>
      <div class="empty__title">${esc(title)}</div>
      <div class="empty__text">${esc(text || '')}</div>
      ${actLabel ? `<button class="btn btn--sm btn--primary" data-act="${act}">${esc(actLabel)}</button>` : ''}
    </div>`;
  }

  /* ---------------------------------------------------------
     数据筛选
     --------------------------------------------------------- */

  function filteredAppointments() {
    let list = ST.state.appointments.slice();

    if (S.role === 'counselor') list = list.filter(a => a.counselorId === 'c1');

    const f = S.apptFilter;
    if (f.status !== 'all') list = list.filter(a => a.status === f.status);
    if (f.room !== 'all') list = list.filter(a => a.roomId === f.room);
    if (f.period !== 'all') {
      list = list.filter(a => {
        const d = U.dayDiff(a.date);
        if (f.period === 'today') return d === 0;
        if (f.period === 'week') return d >= -7 && d <= 7;
        if (f.period === 'future') return d >= 0;
        if (f.period === 'past') return d < 0;
        return true;
      });
    }

    const q = S.search.trim().toLowerCase();
    if (q) {
      list = list.filter(a =>
        (a.name || '').toLowerCase().includes(q) ||
        (a.phone || '').includes(q) ||
        (a.idNo || '').includes(q) ||
        (a.id || '').toLowerCase().includes(q)
      );
    }

    return list.sort((x, y) => (y.date + y.slot).localeCompare(x.date + x.slot));
  }

  function selectedAppointmentIds() {
    return S.selectedAppts.filter(id => ST.state.appointments.some(a => a.id === id));
  }

  function paged(list) {
    const total = list.length;
    const pages = Math.max(1, Math.ceil(total / S.pageSize));
    if (S.pageNo > pages) S.pageNo = pages;
    const start = (S.pageNo - 1) * S.pageSize;
    return { rows: list.slice(start, start + S.pageSize), total, pages, start };
  }

  function pagerHtml(pg) {
    if (pg.total === 0) return '';
    const nums = [];
    const from = Math.max(1, Math.min(pg.pages - 2, S.pageNo - 1));
    const to = Math.min(pg.pages, from + 2);
    for (let i = from; i <= to; i++) nums.push(i);

    return `<div class="pager">
      <span>共 ${pg.total} 条 · 第 ${S.pageNo} / ${pg.pages} 页</span>
      <div class="pager__pages">
        <button class="pager__btn" data-act="page" data-p="${S.pageNo - 1}" ${S.pageNo <= 1 ? 'disabled' : ''} aria-label="上一页">
          ${icon('chevronLeft', 13)}
        </button>
        ${nums.map(n => `<button class="pager__btn" data-act="page" data-p="${n}" aria-current="${n === S.pageNo}">${n}</button>`).join('')}
        <button class="pager__btn" data-act="page" data-p="${S.pageNo + 1}" ${S.pageNo >= pg.pages ? 'disabled' : ''} aria-label="下一页">
          ${icon('chevronRight', 13)}
        </button>
      </div>
    </div>`;
  }

  function apptTable(list, opts) {
    opts = opts || {};
    const pg = paged(list);

    if (!pg.rows.length) {
      return emptyState('没有符合条件的记录', '试试调整筛选条件或搜索关键词');
    }

    const rows = pg.rows.map(a => {
      const room = ST.room(a.roomId);
      const c = ST.counselor(a.counselorId);
      return `<tr data-act="row" data-id="${a.id}">
        ${opts.mode === 'admin' ? `<td><input type="checkbox" data-act="sel-one" data-id="${a.id}" ${S.selectedAppts.includes(a.id) ? 'checked' : ''} aria-label="选择该预约"></td>` : ''}
        <td>
          <div class="cell-user">
            <span class="cell-user__av">${esc((a.name || '?').slice(0, 1))}</span>
            <span>
              <span class="cell-user__n">${esc(a.name)}</span>
              <span class="cell-user__m">${U.maskPhone(a.phone)}</span>
            </span>
          </div>
        </td>
        <td><div class="time-cell">${esc(a.date.slice(5))} ${esc(a.slot)}<span>${esc(room.name)}</span></div></td>
        <td>${c ? esc(c.name) : '<span class="muted">未分配</span>'}</td>
        <td>${esc(a.serviceType || '—')}</td>
        <td>${UI.statusBadge(a.status)}</td>
        <td>${a.crisis ? UI.crisisBadge(a.crisis) : '<span class="muted tiny">—</span>'}</td>
        <td class="is-right">
          <div class="cell-actions">
            <button class="btn btn--sm btn--ghost" data-act="detail" data-id="${a.id}">查看</button>
            ${opts.mode === 'admin' ? `
              <button class="btn btn--sm" data-act="appt-edit" data-id="${a.id}">编辑</button>
              ${a.checkedIn
                ? `<button class="btn btn--sm btn--danger" data-act="revoke" data-id="${a.id}">撤回</button>`
                : `<button class="btn btn--sm btn--primary" data-act="arrive" data-id="${a.id}">到场</button>`}
              ${!['done', 'noshow', 'cancelled'].includes(a.status)
                ? `<button class="btn btn--sm btn--danger" data-act="appt-cancel" data-id="${a.id}">取消</button>` : ''}
            ` : ''}
            ${opts.mode === 'counselor' ? `<button class="btn btn--sm" data-act="crisis" data-id="${a.id}">分级</button>` : ''}
            ${opts.mode === 'guide' ? (a.checkedIn
              ? `<button class="btn btn--sm btn--danger" data-act="revoke" data-id="${a.id}">撤回</button>`
              : `<button class="btn btn--sm btn--primary" data-act="arrive" data-id="${a.id}">已到场</button>`) : ''}
            ${!opts.mode || opts.mode === 'admin' ? `<button class="btn btn--sm" data-act="export-one" data-id="${a.id}">导出</button>` : ''}
          </div>
        </td>
      </tr>`;
    }).join('');

    const selected = selectedAppointmentIds();
    const allChecked = pg.rows.length > 0 && pg.rows.every(r => selected.includes(r.id));
    const hasSelected = selected.length > 0;

    return `
      ${opts.mode === 'admin' ? `
        <div class="batch-bar">
          <span class="batch-bar__count">已选 <b>${selected.length}</b> 条</span>
          <button class="btn btn--sm" data-act="batch-edit" ${hasSelected ? '' : 'disabled'}>批量编辑</button>
          <button class="btn btn--sm" data-act="batch-arrive" ${hasSelected ? '' : 'disabled'}>批量到场</button>
          <button class="btn btn--sm" data-act="batch-revoke" ${hasSelected ? '' : 'disabled'}>批量撤回</button>
          <button class="btn btn--sm btn--danger" data-act="batch-cancel" ${hasSelected ? '' : 'disabled'}>批量取消</button>
          <button class="btn btn--sm" data-act="batch-export" ${hasSelected ? '' : 'disabled'}>导出所选</button>
          <button class="btn btn--sm btn--ghost" data-act="batch-clear" ${hasSelected ? '' : 'disabled'}>清空选择</button>
        </div>` : ''}
      <div class="table-wrap ${opts.tall ? 'table-wrap--tall' : ''}">
        <table class="table">
          <thead><tr>
            ${opts.mode === 'admin' ? `<th style="width:34px"><input type="checkbox" data-act="sel-all" ${allChecked ? 'checked' : ''} aria-label="全选本页"></th>` : ''}
            <th>来访者</th><th>时间 / 咨询室</th><th>咨询师</th><th>类型</th>
            <th>状态</th><th>危机</th><th class="is-right">操作</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${pagerHtml(pg)}`;
  }

  /* ---------------------------------------------------------
     页面 · 工作台
     --------------------------------------------------------- */

  function pageDashboard() {
    const s = ST.stats();
    const today = U.key(U.today());
    const todays = ST.state.appointments
      .filter(a => a.date === today)
      .sort((x, y) => x.slot.localeCompare(y.slot));

    const crisisList = ST.state.appointments.filter(a => a.crisis === 'high');

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">工作台</h1>
          <p class="page-head__d">${U.key(new Date())} ${U.weekCN(new Date())} · 今日 ${todays.length} 个预约，${s.crisis} 例高危需关注</p>
        </div>
        <div class="page-head__actions">
          <button class="btn btn--sm" data-act="export-all">${icon('download', 14)} 导出总表</button>
          <button class="btn btn--sm btn--primary" data-act="broadcast">${icon('send', 14)} 一键通知</button>
        </div>
      </div>

      <div class="stat-grid">
        ${statCard({
          label: '总预约数', value: s.total, unit: '单', icon: 'calendar',
          foot: `<span class="stat-card__trend is-up">${icon('activity', 11)} 今日 +${todays.length}</span> 较上期`,
          spark: miniSpark(s.last7.map(d => d.count))
        })}
        ${statCard({
          label: '已确认预约', value: s.confirmed, unit: '单', icon: 'checkCircle', cls: 'stat-card--brand',
          foot: `<span class="stat-card__trend is-up">${Math.round(s.confirmed / Math.max(1, s.total) * 100)}%</span> 确认率`
        })}
        ${statCard({
          label: '到访率', value: s.arrivalRate, unit: '%', icon: 'users',
          foot: `已到访 ${s.arrived} 人 · 爽约 ${s.noshow} 次`
        })}
        ${statCard({
          label: '高危预警', value: s.crisis, unit: '例', icon: 'alert', cls: 'stat-card--accent',
          foot: s.crisis ? `<span class="stat-card__trend is-down">需即时介入</span>` : '暂无高危个案'
        })}
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card__head">
            <h2 class="card__title">近 7 日预约趋势</h2>
            <div class="chart-legend">
              <span><i style="background:#b7d8d0"></i>预约量</span>
              <span><i style="background:#0f6b5f"></i>已到访</span>
            </div>
          </div>
          <div class="card__body" id="chartTrend"></div>
        </section>

        <section class="card">
          <div class="card__head">
            <h2 class="card__title">预约状态分布</h2>
            <button class="btn btn--sm btn--ghost" data-act="nav" data-page="stats">详情 ${icon('chevronRight', 12)}</button>
          </div>
          <div class="card__body" id="chartDist"></div>
        </section>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card__head">
            <h2 class="card__title">今日安排</h2>
            <button class="btn btn--sm btn--ghost" data-act="nav" data-page="appointments">全部 ${icon('chevronRight', 12)}</button>
          </div>
          <div class="card__body card__body--flush" id="todayList">
            ${todays.length ? `<div class="table-wrap">
              <table class="table">
                <thead><tr><th>时间</th><th>来访者</th><th>咨询室</th><th>状态</th></tr></thead>
                <tbody>${todays.slice(0, 6).map(a => `
                  <tr data-act="detail" data-id="${a.id}">
                    <td class="time-cell">${esc(a.slot)}<span>${esc(a.endSlot || '')}</span></td>
                    <td><span class="cell-strong">${esc(a.name)}</span> <span class="tiny muted">${esc(a.serviceType || '')}</span></td>
                    <td>${esc(ST.room(a.roomId).name)}</td>
                    <td>${UI.statusBadge(a.status)}</td>
                  </tr>`).join('')}</tbody>
              </table></div>` : `<div class="admin-empty">今日暂无预约</div>`}
          </div>
        </section>

        <section class="card">
          <div class="card__head">
            <h2 class="card__title">危机关注</h2>
            <span class="badge badge--danger">${crisisList.length} 例高危</span>
          </div>
          <div class="card__body" id="crisisList">
            ${crisisList.length ? `<ul class="col" style="gap:0">
              ${crisisList.slice(0, 5).map(a => `
                <li class="row" style="align-items:flex-start;gap:10px;padding:11px 0;border-bottom:1px solid var(--line)">
                  <span class="list-item__icon" style="background:var(--danger-soft);color:var(--danger);width:28px;height:28px">${icon('alert', 14)}</span>
                  <div style="flex:1;min-width:0">
                    <div style="font-size:var(--t-sm);font-weight:600">${esc(a.name)} · ${esc(a.date.slice(5))} ${esc(a.slot)}</div>
                    <div class="t2xs muted" style="margin-top:2px">咨询师：${esc((ST.counselor(a.counselorId) || {}).name || '—')}</div>
                  </div>
                  <button class="btn btn--sm btn--ghost" data-act="detail" data-id="${a.id}">查看</button>
                </li>`).join('')}
            </ul>` : `<div class="admin-empty">暂无高危个案</div>`}
          </div>
        </section>
      </div>`;
  }

  /* ---------------------------------------------------------
     页面 · 预约管理
     --------------------------------------------------------- */

  function pageAppointments() {
    const list = filteredAppointments();
    const f = S.apptFilter;

    const statusChips = [
      { k: 'all', label: '全部' },
      ...Object.entries(window.AX.STATUS).map(([k, v]) => ({ k, label: v.label }))
    ];

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">预约管理</h1>
          <p class="page-head__d">共 ${list.length} 条记录，支持按状态、咨询室与时间范围筛选</p>
        </div>
        <div class="page-head__actions">
          <button class="btn btn--sm" data-act="export-filtered">${icon('download', 14)} 导出当前结果</button>
          <button class="btn btn--sm" data-act="appt-add">${icon('plus', 14)} 新增预约</button>
          <button class="btn btn--sm btn--primary" data-act="broadcast">${icon('send', 14)} 批量通知</button>
        </div>
      </div>

      <section class="card">
        <div class="filter-bar">
          ${statusChips.map(c => `<button class="chip" data-act="f-status" data-v="${c.k}"
            aria-pressed="${f.status === c.k}">${c.label}</button>`).join('')}
          <div class="filter-bar__spacer"></div>
          <select class="mini-select" data-act="f-room" aria-label="按咨询室筛选">
            <option value="all" ${f.room === 'all' ? 'selected' : ''}>全部咨询室</option>
            ${window.AX.ROOMS.map(r => `<option value="${r.id}" ${f.room === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}
          </select>
          <select class="mini-select" data-act="f-period" aria-label="按时间筛选">
            <option value="all" ${f.period === 'all' ? 'selected' : ''}>全部时间</option>
            <option value="today" ${f.period === 'today' ? 'selected' : ''}>今天</option>
            <option value="week" ${f.period === 'week' ? 'selected' : ''}>前后 7 天</option>
            <option value="future" ${f.period === 'future' ? 'selected' : ''}>未来</option>
            <option value="past" ${f.period === 'past' ? 'selected' : ''}>已过期</option>
          </select>
        </div>
        <div id="apptTable">${apptTable(list, { tall: true, mode: 'admin' })}</div>
      </section>`;
  }

  /* ---------------------------------------------------------
     页面 · 黑名单
     --------------------------------------------------------- */

  function pageBlacklist() {
    const list = ST.state.blacklist.slice().sort((a, b) => b.startAt.localeCompare(a.startAt));
    const active = list.filter(b => b.status === 'active');

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">黑名单管理</h1>
          <p class="page-head__d">当前 ${active.length} 条生效中 · 按证件号约束，期满自动解除</p>
        </div>
        <div class="page-head__actions">
          <button class="btn btn--sm btn--primary" data-act="bl-add">${icon('plus', 14)} 手动纳入</button>
        </div>
      </div>

      <div class="notice-block notice-block--brand" style="margin:0 0 16px">
        ${icon('shield', 16)}
        <div>
          <b>自动判定规则</b>：3 个月内累计 <b>${ST.state.config.blacklistNoshow} 次爽约</b>，
          或累计 <b>${ST.state.config.blacklistLateCancel} 次</b>未提前 ${ST.state.config.cancelHours} 小时取消，
          系统将按证件号自动纳入黑名单，<b>${ST.state.config.blacklistMonths} 个月</b>内不可预约。
        </div>
      </div>

      <section class="card">
        <div class="card__body card__body--flush">
          ${list.length ? `<div class="table-wrap">
            <table class="table">
              <thead><tr>
                <th>来访者</th><th>证件号</th><th>原因</th><th>起始</th><th>到期</th><th>状态</th><th class="is-right">操作</th>
              </tr></thead>
              <tbody>
                ${list.map(b => `<tr>
                  <td><div class="cell-user__n">${esc(b.name)}</div><div class="cell-user__m">${U.maskPhone(b.phone)}</div></td>
                  <td class="mono" style="font-size:12px">${U.maskId(b.idNo)}</td>
                  <td>${esc(b.reason)}<div class="t2xs muted">${b.auto ? '系统自动判定' : '管理员手动纳入'}</div></td>
                  <td class="tiny">${esc(b.startAt)}</td>
                  <td class="tiny">${esc(b.endAt)}</td>
                  <td>${b.status === 'active'
                    ? '<span class="badge badge--danger">生效中</span>'
                    : b.status === 'expired'
                      ? '<span class="badge badge--muted">已到期</span>'
                      : '<span class="badge badge--ok">已解除</span>'}</td>
                  <td class="is-right">
                    ${b.status === 'active' ? `<button class="btn btn--sm btn--danger" data-act="bl-lift" data-id="${b.id}">提前解除</button>` : '<span class="tiny muted">—</span>'}
                  </td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>` : emptyState('黑名单为空', '暂无处于观察期的来访者')}
        </div>
      </section>`;
  }

  /* ---------------------------------------------------------
     页面 · 排班管理
     --------------------------------------------------------- */

  const OPS_SHIFTS = [
    { key: 'morning', label: '上午班', time: '09:00–11:50', start: '09:00', end: '09:50' },
    { key: 'afternoon', label: '下午班', time: '13:00–17:50', start: '13:00', end: '13:50' },
    { key: 'evening', label: '晚间班', time: '19:00–20:50', start: '19:00', end: '19:50' }
  ];

  function scheduleShift(r) {
    const t = String((r && r.startTime) || '');
    if (!t) return 'morning';
    if (t < '12:00') return 'morning';
    if (t < '18:00') return 'afternoon';
    return 'evening';
  }

  function shiftMeta(key) {
    return OPS_SHIFTS.find(s => s.key === key) || OPS_SHIFTS[0];
  }

  function mondayOf(d) {
    const x = U.parse(U.key(d));
    const day = x.getDay() || 7;
    return U.addDays(x, 1 - day);
  }

  function monthCells(anchor) {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const start = mondayOf(first);
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = U.addDays(start, i);
      cells.push({
        date: d,
        key: U.key(d),
        current: d.getMonth() === anchor.getMonth(),
        weekend: d.getDay() === 0 || d.getDay() === 6,
        today: U.key(d) === U.key(U.today())
      });
    }
    return cells;
  }

  function weekDaysOf(anchor) {
    const start = mondayOf(anchor);
    return Array.from({ length: 7 }, (_, i) => {
      const d = U.addDays(start, i);
      return { date: d, key: U.key(d), name: U.weekCN(d), today: U.key(d) === U.key(U.today()) };
    });
  }

  function opsChip(r, compact, actions) {
    const meta = shiftMeta(scheduleShift(r));
    const name = (ST.counselor(r.counselorId) || {}).name || '未分配';
    const stopped = r.status === 'stopped';
    const full = !stopped && Number(r.remaining) <= 0;
    const state = stopped ? '停诊' : full ? '已满' : '';
    return `<div class="ops-chip ops-chip--${meta.key} ${compact ? 'is-compact' : ''} ${stopped ? 'is-stopped' : ''}"
                 title="${esc(name)} ${esc(r.startTime)}–${esc(r.endTime)}，容量 ${r.capacity}，已约 ${r.booked}">
              <span class="ops-chip__avatar">${esc(name.slice(0, 1))}</span>
              <span class="ops-chip__body">
                <span class="ops-chip__row">
                  <span class="ops-chip__name">${esc(name)}</span>
                  ${state ? `<span class="ops-chip__state ${full ? 'is-full' : ''}">${state}</span>` : ''}
                </span>
                <span class="ops-chip__meta">
                  <span>${esc(r.startTime)}–${esc(r.endTime || '')}</span>
                  <span class="ops-chip__num">${r.booked}/${r.capacity}</span>
                </span>
              </span>
              ${actions ? `<span class="ops-chip__act">${actions}</span>` : ''}
            </div>`;
  }

  function shiftSchedulePage(delta) {
    const base = U.parse(S.scheduleDate || U.key(U.today()));
    const view = S.scheduleView || 'month';
    let next;
    if (view === 'month') {
      const target = new Date(base.getFullYear(), base.getMonth() + delta, 1);
      const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
      target.setDate(Math.min(base.getDate(), last));
      next = target;
    } else {
      next = U.addDays(base, delta * (view === 'week' ? 7 : 1));
    }
    S.scheduleDate = U.key(next);
  }

  function pageSchedule() {
    const date = S.scheduleDate || U.key(U.today());
    S.scheduleDate = date;
    S.scheduleView = S.scheduleView || 'month';
    const view = S.scheduleView;
    const anchor = U.parse(date);
    const allRows = ST.schedulesOf('', S.scheduleCounselor);
    const rows = ST.schedulesOf(date, S.scheduleCounselor);
    const grouped = rows.reduce((acc, r) => {
      const name = (ST.counselor(r.counselorId) || {}).name || '未分配';
      (acc[name] = acc[name] || []).push(r);
      return acc;
    }, {});

    const openCount = allRows.filter(r => r.status !== 'stopped' && r.remaining > 0).length;
    const stoppedCount = allRows.filter(r => r.status === 'stopped' || r.remaining <= 0).length;
    const bookedCount = allRows.reduce((sum, r) => sum + Number(r.booked || 0), 0);

    const navTitle = view === 'month'
      ? `${anchor.getFullYear()} 年 ${anchor.getMonth() + 1} 月`
      : view === 'week'
        ? (() => {
          const days = weekDaysOf(anchor);
          return `${days[0].key} ~ ${days[6].key}`;
        })()
        : `${date} 排班清单`;

    const viewSwitch = `
      <div class="ops-sched__switch" role="tablist" aria-label="排班视图">
        <button class="ops-sched__tab ${view === 'month' ? 'is-active' : ''}" data-act="sch-view" data-view="month">月视图</button>
        <button class="ops-sched__tab ${view === 'week' ? 'is-active' : ''}" data-act="sch-view" data-view="week">周视图</button>
        <button class="ops-sched__tab ${view === 'list' ? 'is-active' : ''}" data-act="sch-view" data-view="list">列表</button>
      </div>`;

    const monthView = `
      <div class="ops-cal">
        ${['一', '二', '三', '四', '五', '六', '日'].map(w => `<div class="ops-cal__wd">周${w}</div>`).join('')}
        ${monthCells(anchor).map(c => {
          const list = allRows.filter(r => r.date === c.key);
          return `<div class="ops-cal__cell ${c.current ? '' : 'is-other'} ${c.weekend ? 'is-weekend' : ''} ${c.today ? 'is-today' : ''} ${c.key === date ? 'is-selected' : ''}"
                       data-act="sch-cal-day" data-date="${c.key}">
                    <div class="ops-cal__date">${c.date.getDate()}</div>
                    <div class="ops-cal__chips">
                      ${list.slice(0, 3).map(r => opsChip(r, true)).join('')}
                      ${list.length > 3 ? `<span class="ops-cal__more">+${list.length - 3} 个时段</span>` : ''}
                    </div>
                  </div>`;
        }).join('')}
      </div>`;

    const weekView = `
      <div class="ops-week">
        <table class="ops-week__table">
          <thead>
            <tr>
              <th class="ops-week__shift-head">班次</th>
              ${weekDaysOf(anchor).map(d => `<th class="${d.today ? 'is-today' : ''}"><span>${d.name}</span><small>${d.key.slice(5)}</small></th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${OPS_SHIFTS.map(shift => `
              <tr>
                <th class="ops-week__shift">
                  <span>${shift.label}</span>
                  <small>${shift.time}</small>
                </th>
                ${weekDaysOf(anchor).map(d => {
                  const list = allRows.filter(r => r.date === d.key && scheduleShift(r) === shift.key);
                  return `<td class="${d.today ? 'is-today' : ''}">
                    ${list.length ? list.map(r => opsChip(r, false, r.status === 'stopped'
                      ? `<button data-act="sch-resume" data-id="${r.id}">恢复</button>`
                      : `<button data-act="sch-stop" data-id="${r.id}">停诊</button>`)).join('') : `<button class="ops-cell-add" data-act="sch-cell" data-date="${d.key}" data-shift="${shift.key}">+ 排班</button>`}
                  </td>`;
                }).join('')}
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;

    const listView = `
      <div class="ops-list">
        <table class="table">
          <thead><tr><th>日期</th><th>班次</th><th>咨询师</th><th>时段</th><th>服务</th><th>容量</th><th>已约</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            ${allRows.length ? allRows.map(r => `
              <tr>
                <td>${esc(r.date)}</td>
                <td><span class="ops-shift-tag ops-shift-tag--${scheduleShift(r)}">${shiftMeta(scheduleShift(r)).label}</span></td>
                <td>${esc((ST.counselor(r.counselorId) || {}).name || '未分配')}</td>
                <td>${esc(r.startTime)}–${esc(r.endTime)}</td>
                <td>${esc(r.serviceType || '个体咨询')}</td>
                <td>${r.capacity}</td>
                <td>${r.booked}</td>
                <td>${r.status === 'stopped' ? '<span class="badge badge--danger badge--plain">停诊</span>' : r.remaining <= 0 ? '<span class="badge badge--warn badge--plain">已满</span>' : '<span class="badge badge--ok badge--plain">可约</span>'}</td>
                <td>${r.status === 'stopped'
                  ? `<button class="btn btn--xs" data-act="sch-resume" data-id="${r.id}">恢复</button>`
                  : `<button class="btn btn--xs" data-act="sch-stop" data-id="${r.id}">停诊</button>`}</td>
              </tr>`).join('') : `<tr><td colspan="9" class="admin-empty">暂无排班</td></tr>`}
          </tbody>
        </table>
      </div>`;

    const slotStatus = r => r.status === 'stopped'
      ? '<span class="badge badge--danger badge--plain">停诊</span>'
      : r.remaining <= 0
        ? '<span class="badge badge--warn badge--plain">已满</span>'
        : '<span class="badge badge--ok badge--plain">可约</span>';

    const slotList = Object.keys(grouped).length
      ? Object.keys(grouped).map(name => `
          <div class="sched-group">
            <p class="sched-group__t">${esc(name)} <span class="sched-group__n">${grouped[name].length} 个时段</span></p>
            <div class="sched-grid">
              ${grouped[name].map(r => `
                <div class="sched-slot ${r.status === 'stopped' ? 'is-stopped' : ''}">
                  <div class="sched-slot__main">
                    <div class="sched-slot__t">${esc(r.startTime)}–${esc(r.endTime)} · ${esc(r.serviceType || '个体咨询')}</div>
                    <div class="sched-slot__m">容量 ${r.capacity} · 已约 ${r.booked} · 剩余 ${r.remaining}</div>
                  </div>
                  <div class="sched-slot__side">
                    ${slotStatus(r)}
                    ${r.status === 'stopped'
                      ? `<button class="sched-slot__act sched-slot__act--on" data-act="sch-resume" data-id="${r.id}">恢复</button>`
                      : `<button class="sched-slot__act" data-act="sch-stop" data-id="${r.id}">停诊</button>`}
                  </div>
                </div>`).join('')}
            </div>
          </div>`).join('')
      : emptyState('当日暂无排班', '点击「发布排班」新增可约时段', 'sch-pub');

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">排班管理</h1>
          <p class="page-head__d">咨询师值班表维护，与预约日历联动 · 手机端实时可见</p>
        </div>
        <div class="page-head__actions">
          <button class="btn btn--sm" data-act="sch-import">${icon('upload', 14)} 导入排班</button>
          <button class="btn btn--sm" data-act="notify-duty">${icon('bell', 14)} 通知值班人员</button>
          <button class="btn btn--sm btn--primary" data-act="sch-pub">${icon('plus', 14)} 发布排班</button>
        </div>
      </div>

      <section class="card">
        <div class="card__body">
          <div class="ops-sched__toolbar">
            ${viewSwitch}
            <div class="ops-sched__nav">
              <button class="btn btn--sm" data-act="sch-prev" aria-label="上一页">${icon('arrowLeft', 14)}</button>
              <strong>${navTitle}</strong>
              <button class="btn btn--sm" data-act="sch-next" aria-label="下一页">${icon('arrowRight', 14)}</button>
              <button class="btn btn--sm" data-act="sch-today">今天</button>
            </div>
            <div class="ops-sched__filters">
              <select class="select" data-act="sch-counselor" aria-label="咨询师筛选">
                <option value="">全部咨询师</option>
                ${window.AX.COUNSELORS.map(c => `<option value="${c.id}" ${S.scheduleCounselor === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
              </select>
              <input class="input" type="date" data-act="sch-date" value="${date}" aria-label="选择日期">
            </div>
          </div>
          <div class="ops-sched__stats">
            <span>排班时段 <b>${allRows.length}</b></span>
            <span>可约 <b>${openCount}</b></span>
            <span>已满 / 停诊 <b>${stoppedCount}</b></span>
            <span>累计已约 <b>${bookedCount}</b></span>
          </div>
        </div>
      </section>

      <section class="card" style="margin-top:14px">
        <div class="card__body card__body--flush">
          ${view === 'month' ? monthView : view === 'week' ? weekView : listView}
        </div>
      </section>

      <section class="card" style="margin-top:14px">
        <div class="card__head"><h2 class="card__title">${date} 当日时段</h2>
          <span class="badge badge--brand badge--plain">${rows.length} 个时段</span></div>
        <div class="card__body">${slotList}</div>
      </section>

      <div class="grid-2" style="margin-top:14px">
        <section class="card">
          <div class="card__head"><h2 class="card__title">批量调整</h2></div>
          <div class="card__body">
            <p class="tiny muted" style="margin-bottom:10px">统一调整当日（可指定咨询师）所有时段的容量。</p>
            <div class="sched-batch-row">
              <div class="sched-field">
                <label class="field__label" for="batch-cap">目标容量</label>
                <input class="input" type="number" id="batch-cap" min="1" max="${ST.state.config.maxScheduleCapacity || 3}" value="2">
              </div>
              <div class="sched-field">
                <label class="field__label" for="batch-csl">咨询师</label>
                <select class="select" id="batch-csl">
                  <option value="">全部咨询师</option>
                  ${window.AX.COUNSELORS.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}
                </select>
              </div>
            </div>
            <button class="btn btn--primary btn--sm" data-act="sch-batch" style="margin-top:10px">批量调整当日容量</button>
          </div>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">冲突检测说明</h2></div>
          <div class="card__body">
            <p class="tiny muted" style="line-height:1.9">
              同一咨询师同日重叠时段、容量超过系统上限（${ST.state.config.maxScheduleCapacity || 3} 人）、与午休/晚休屏蔽区间冲突时，
              发布会在数据层被阻断并回传具体原因；界面在发布前提供「冲突预检」。
            </p>
            <button class="btn btn--ghost btn--sm" data-act="sch-demo" style="margin-top:10px">演示：发布重叠时段并查看阻断提示</button>
          </div>
        </section>
      </div>

      <div class="notice-block" style="margin-top:14px">
        ${icon('info', 15)}
        <div>发布 / 停诊 / 批量调整的结果会同步到手机端预约日历；导入 CSV 排班表列格式：咨询师,日期,开始时间,结束时间（或旧格式：咨询师,日期,班次）。</div>
      </div>`;
  }


  /* ---------------------------------------------------------
     页面 · 咨询师信息
     --------------------------------------------------------- */

  function pageCounselors() {
    const list = window.AX.COUNSELORS;
    const selected = S.selectedCounselors.filter(id => list.some(c => c.id === id));
    const allChecked = list.length > 0 && list.every(c => selected.includes(c.id));
    const hasSelected = selected.length > 0;
    const activeCount = list.filter(c => c.status !== 'disabled').length;
    const publicCount = list.filter(c => c.public && c.status !== 'disabled').length;

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">咨询师 / 值班人员</h1>
          <p class="page-head__d">${list.length} 位在册 · ${activeCount} 位在职 · ${publicCount} 位公开展示 · 咨询师即值班人员，通知联系方式在此统一维护</p>
        </div>
        <div class="page-head__actions">
          <button class="btn btn--sm btn--primary" data-act="cs-new">${icon('plus', 15)} 新增咨询师</button>
        </div>
      </div>

      <div class="batch-bar">
        <span class="batch-bar__count">已选 <b>${selected.length}</b> 位</span>
        <button class="btn btn--sm" data-act="cs-batch-edit" ${hasSelected ? '' : 'disabled'}>批量编辑</button>
        <button class="btn btn--sm" data-act="cs-batch-active" ${hasSelected ? '' : 'disabled'}>批量启用</button>
        <button class="btn btn--sm" data-act="cs-batch-disable" ${hasSelected ? '' : 'disabled'}>批量停用</button>
        <button class="btn btn--sm" data-act="cs-batch-public" ${hasSelected ? '' : 'disabled'}>批量公开</button>
        <button class="btn btn--sm" data-act="cs-batch-hide" ${hasSelected ? '' : 'disabled'}>批量隐藏</button>
        <button class="btn btn--sm btn--danger" data-act="cs-batch-delete" ${hasSelected ? '' : 'disabled'}>批量删除</button>
        <button class="btn btn--sm btn--ghost" data-act="cs-batch-clear" ${hasSelected ? '' : 'disabled'}>清空选择</button>
      </div>

      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th style="width:34px"><input type="checkbox" data-act="cs-sel-all" ${allChecked ? 'checked' : ''} aria-label="全选咨询师"></th>
            <th>姓名 / 资质</th>
            <th>擅长领域</th>
            <th>联系方式（企微 / 邮箱 / 手机）</th>
            <th>状态</th>
            <th>公开</th>
            <th class="is-right">操作</th>
          </tr></thead>
          <tbody>
            ${list.length ? list.map(c => {
              const disabled = c.status === 'disabled';
              const contact = [c.wecomChat ? '企微 ' + c.wecomChat : '', c.email, c.phone].filter(Boolean).join(' · ') || '<span class="muted">未配置</span>';
              return `<tr class="${disabled ? 'is-muted' : ''}">
                <td><input type="checkbox" data-act="cs-sel-one" data-id="${c.id}" ${selected.includes(c.id) ? 'checked' : ''} aria-label="选择 ${esc(c.name)}"></td>
                <td>
                  <div class="cell-strong"><span class="counselor-card__av" style="display:inline-flex;width:26px;height:26px;margin-right:8px;vertical-align:middle">${esc((c.name || '?').slice(0, 1))}</span>${esc(c.name)}</div>
                  <div class="t2xs muted">${esc(c.title || '—')} · ${c.years || 0} 年</div>
                </td>
                <td><div class="row row--wrap" style="gap:4px">${(c.tags || []).map(t => `<span class="badge badge--brand badge--plain">${esc(t)}</span>`).join('') || '<span class="muted">—</span>'}</div></td>
                <td class="t2xs">${contact}</td>
                <td><span class="badge ${disabled ? 'badge--muted' : 'badge--ok'} badge--plain">${disabled ? '已停用' : '在职'}</span></td>
                <td><label class="switch" title="是否对来访者公开"><input type="checkbox" data-act="toggle-public" data-id="${c.id}" ${c.public ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span class="switch__track"></span></label></td>
                <td class="is-right">
                  <button class="btn btn--sm" data-act="cs-edit" data-id="${c.id}">编辑</button>
                  <button class="btn btn--sm btn--danger" data-act="cs-delete" data-id="${c.id}">删除</button>
                </td>
              </tr>`;
            }).join('') : '<tr><td colspan="7" class="muted" style="text-align:center;padding:28px">暂无咨询师，点击右上角「新增咨询师」开始</td></tr>'}
          </tbody>
        </table>
      </div>`;
  }

  /* ---------------------------------------------------------
     页面 · 统计分析
     --------------------------------------------------------- */

  function pageStats() {
    const s = ST.stats();
    const evals = ST.state.evaluations;

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">统计分析</h1>
          <p class="page-head__d">共 ${s.total} 单预约 · ${evals.length} 条评价 · 平均 ${s.evals.avg} 分</p>
        </div>
        <div class="page-head__actions">
          <button class="btn btn--sm" data-act="report" data-type="week">生成周报</button>
          <button class="btn btn--sm" data-act="report" data-type="month">生成月报</button>
          <button class="btn btn--sm btn--primary" data-act="report" data-type="year">${icon('download', 14)} 生成年报</button>
        </div>
      </div>

      <div class="stat-grid">
        ${statCard({ label: '预约总量', value: s.total, unit: '单', icon: 'calendar', foot: `近 7 日 ${s.last7.reduce((a, b) => a + b.count, 0)} 单` })}
        ${statCard({ label: '到访率', value: s.arrivalRate, unit: '%', icon: 'users', cls: 'stat-card--brand', foot: `爽约率 ${s.noshowRate}%` })}
        ${statCard({ label: '平均评分', value: s.evals.avg, unit: '分', icon: 'star', foot: `好评率 ${s.evals.goodRate}%` })}
        ${statCard({ label: '黑名单', value: s.blacklistActive, unit: '人', icon: 'shield', cls: 'stat-card--accent', foot: '生效中' })}
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card__head"><h2 class="card__title">近 7 日预约趋势</h2></div>
          <div class="card__body" id="stTrend"></div>
        </section>
        <section class="card">
          <div class="card__head"><h2 class="card__title">性别比例</h2></div>
          <div class="card__body" id="stGender"></div>
        </section>
      </div>

      <div class="grid-2 grid-2--even">
        <section class="card">
          <div class="card__head"><h2 class="card__title">年龄分布</h2></div>
          <div class="card__body" id="stAge"></div>
        </section>
        <section class="card">
          <div class="card__head"><h2 class="card__title">咨询师咨询量</h2></div>
          <div class="card__body" id="stCounselor"></div>
        </section>
      </div>

      <section class="card" style="margin-bottom:16px">
        <div class="card__head">
          <h2 class="card__title">服务评价统计</h2>
          <div class="segmented" role="tablist" aria-label="统计周期">
            ${[['week', '按周'], ['month', '按月'], ['quarter', '按季']].map(([k, l]) =>
              `<button class="segmented__item" data-act="stat-period" data-v="${k}"
                aria-selected="${S.statPeriod === k}">${l}</button>`).join('')}
          </div>
        </div>
        <div class="card__body card__body--flush" id="stPeriod"></div>
      </section>

      <section class="card">
        <div class="card__head"><h2 class="card__title">咨询师维度明细</h2></div>
        <div class="card__body card__body--flush">
          <div class="table-wrap">
            <table class="table">
              <thead><tr>
                <th>咨询师</th><th class="is-right">总预约</th><th class="is-right">已完成</th>
                <th class="is-right">咨询时长</th><th class="is-right">评价数</th>
                <th class="is-right">平均分</th><th class="is-right">好评率</th>
              </tr></thead>
              <tbody>
                ${s.byCounselor.map(c => `<tr>
                  <td><div class="cell-user">
                    <span class="cell-user__av">${esc(c.name.slice(0, 1))}</span>
                    <span class="cell-user__n">${esc(c.name)}</span>
                  </div></td>
                  <td class="is-right">${c.total}</td>
                  <td class="is-right">${c.done}</td>
                  <td class="is-right mono">${c.hours} h</td>
                  <td class="is-right">${c.evals}</td>
                  <td class="is-right"><b>${c.avg}</b></td>
                  <td class="is-right">${c.goodRate}%</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </section>`;
  }

  /* ---------------------------------------------------------
     页面 · 通知中心
     --------------------------------------------------------- */

  function pageNotify() {
    const list = ST.state.notices.slice(0, 20);

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">通知中心</h1>
          <p class="page-head__d">小程序订阅消息与短信双通道下发</p>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card__head"><h2 class="card__title">发送通知</h2></div>
          <div class="card__body">
            <div class="col" style="gap:14px">
              <div class="field">
                <label class="field__label" for="bc-title">通知标题</label>
                <input class="input" id="bc-title" value="关于暂停线下咨询服务的通知" placeholder="如：台风预警暂停咨询">
              </div>
              <div class="field">
                <label class="field__label" for="bc-body">通知内容</label>
                <textarea class="textarea" id="bc-body" placeholder="请填写通知正文">因受强台风影响，本周四至周五线下咨询服务暂停，已预约的来访可选择改期或取消，驿站将全额顺延，不计入爽约。给您带来不便，敬请谅解。</textarea>
              </div>
              <div class="field">
                <span class="field__label">发送渠道</span>
                <div class="row row--wrap" style="gap:16px">
                  <label class="switch"><input type="checkbox" id="ch-mini" checked><span class="switch__track"></span><span class="switch__label">小程序订阅消息</span></label>
                  <label class="switch"><input type="checkbox" id="ch-sms" checked><span class="switch__track"></span><span class="switch__label">短信</span></label>
                </div>
              </div>
              <div class="field">
                <span class="field__label">发送对象</span>
                <div class="choice-grid">
                  <label class="choice"><input type="radio" name="aud" value="future" checked>
                    <span class="choice__title">未来预约来访</span><span class="choice__desc">${ST.state.appointments.filter(a => U.dayDiff(a.date) >= 0).length} 人</span></label>
                  <label class="choice"><input type="radio" name="aud" value="all">
                    <span class="choice__title">全部来访</span><span class="choice__desc">${new Set(ST.state.appointments.map(a => a.idNo)).size} 人</span></label>
                </div>
              </div>
              <button class="btn btn--primary btn--block" data-act="send-broadcast">${icon('send', 14)} 立即发送</button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card__head">
            <h2 class="card__title">发送记录</h2>
            <span class="tiny muted">${list.length} 条</span>
          </div>
          <div class="card__body card__body--flush" style="max-height:520px;overflow-y:auto">
            ${list.length ? list.map(n => `
              <div style="padding:14px 16px;border-bottom:1px solid var(--line)">
                <div class="row row--between" style="margin-bottom:5px">
                  <span style="font-size:var(--t-sm);font-weight:600">${esc(n.title)}</span>
                  <span class="badge badge--${n.type === 'crisis' ? 'danger' : 'ok'} badge--plain">${n.type === 'crisis' ? '预警' : '已发送'}</span>
                </div>
                <p class="tiny muted" style="line-height:1.6">${esc((n.body || '').slice(0, 68))}${(n.body || '').length > 68 ? '…' : ''}</p>
                <div class="t2xs muted" style="margin-top:6px">
                  ${esc(n.at || '')}${n.audience ? ` · 触达 ${n.audience} 人` : ''}
                  ${n.channels ? ` · ${n.channels.join(' + ')}` : ''}
                </div>
              </div>`).join('') : '<div class="admin-empty">暂无发送记录</div>'}
          </div>
        </section>
      </div>`;
  }

  /* ---------------------------------------------------------
     页面 · 系统配置
     --------------------------------------------------------- */

  /* ---------------------------------------------------------
     页面 · 系统设置（分组设置中心）
     --------------------------------------------------------- */

  const SET_GROUPS = [
    { k: 'site', label: '站点与品牌', desc: '名称 · Logo · 端口', ic: 'settings' },
    { k: 'booking', label: '预约时段', desc: '开放范围 · 屏蔽时段', ic: 'clock' },
    { k: 'risk', label: '到访与风控', desc: '爽约 · 黑名单 · 围栏', ic: 'shield' },
    { k: 'display', label: '展示开关', desc: '来访端可见内容', ic: 'eye' },
    { k: 'content', label: '文档内容', desc: '须知 · 同意书 · 提醒', ic: 'book' },
    { k: 'notify', label: '通知渠道', desc: '企微 · 邮件 · 短信', ic: 'bell' },
  ];

  function pageConfig() {
    const tab = SET_GROUPS.find(g => g.k === S.configTab) || SET_GROUPS[0];
    const panel = {
      site: panelSite,
      booking: panelBooking,
      risk: panelRisk,
      display: panelDisplay,
      content: panelContent,
      notify: panelNotify,
    }[tab.k]();

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">系统设置</h1>
          <p class="page-head__d">按类别管理，每组独立保存 · 当前：${tab.label}</p>
        </div>
      </div>

      <div class="set-layout">
        <nav class="set-nav" aria-label="设置分类">
          <div class="set-nav__t">设置分类</div>
          ${SET_GROUPS.map(g => `
            <button class="set-nav__item ${g.k === tab.k ? 'is-active' : ''}" data-act="cfg-tab" data-tab="${g.k}"
              ${g.k === tab.k ? 'aria-current="page"' : ''}>
              <span class="set-nav__ic">${icon(g.ic, 16)}</span>
              <span class="set-nav__tx"><b>${g.label}</b><small>${g.desc}</small></span>
              ${icon('chevronRight', 14)}
            </button>`).join('')}
        </nav>

        <section class="set-panel">${panel}</section>
      </div>`;
  }

  function setSection(title, desc, body, foot) {
    return `
      <div class="set-section">
        <div class="set-section__head">
          <h2>${title}</h2>
          ${desc ? `<p>${desc}</p>` : ''}
        </div>
        <div class="set-section__body">${body}</div>
        ${foot ? `<div class="set-section__foot">${foot}</div>` : ''}
      </div>`;
  }

  function setSaveBar(hint, button) {
    return `<div class="set-savebar"><span class="set-savebar__hint">${hint}</span>${button}</div>`;
  }

  function panelSite() {
    const site = window.AX_SITE ? window.AX_SITE.get() : { siteName: '安心驿站', logo: '安', logoImage: '', userPort: 3001, adminPort: 3002 };
    return setSection('站点与品牌', '保存后立即生效；端口变化会自动切换监听并跳转',
      `
      <div class="cfg-grid">
        <div class="field">
          <label class="field__label" for="site-name">网站名称</label>
          <input class="input" id="site-name" value="${esc(site.siteName)}">
          <span class="field__hint">同步更新页面标题、品牌文字与 favicon</span>
        </div>
        <div class="field">
          <label class="field__label" for="site-logo">Logo 文字</label>
          <input class="input" id="site-logo" maxlength="4" value="${esc(site.logo)}">
          <span class="field__hint">未设置图片时显示此文字</span>
        </div>
        <div class="field">
          <label class="field__label" for="site-logo-image">Logo 图片地址（可选）</label>
          <input class="input" id="site-logo-image" value="${esc(site.logoImage)}" placeholder="https://... 或 /assets/...">
          <span class="field__hint">填写后优先显示图片</span>
        </div>
        <div class="field">
          <label class="field__label" for="site-user-port">用户端端口</label>
          <input class="input" id="site-user-port" type="number" min="1" max="65535" value="${site.userPort}">
        </div>
        <div class="field">
          <label class="field__label" for="site-admin-port">管理端端口</label>
          <input class="input" id="site-admin-port" type="number" min="1" max="65535" value="${site.adminPort}">
        </div>
      </div>`,
      setSaveBar(`${icon('info', 14)} 两个端口不能相同；改端口后浏览器会跳到新地址`,
        `<button class="btn btn--primary" data-act="site-save">${icon('check', 15)} 保存并热生效</button>`));
  }

  function panelBooking() {
    const c = ST.state.config;
    return setSection('预约时段规则', '决定日历上可选的时段与屏蔽范围',
      `
      <div class="cfg-grid">
        <div class="field">
          <label class="field__label" for="cfg-advance">提前开放天数</label>
          <input class="input" id="cfg-advance" type="number" min="1" max="30" value="${c.advanceDays}" data-cfg="advanceDays">
          <span class="field__hint">如 7 表示今天可约到 7 天后</span>
        </div>
        <div class="field">
          <label class="field__label" for="cfg-open">开放时间</label>
          <input class="input" id="cfg-open" type="time" value="${c.openTime}" data-cfg="openTime">
        </div>
        <div class="field">
          <label class="field__label" for="cfg-close">关闭时间</label>
          <input class="input" id="cfg-close" type="time" value="${c.closeTime}" data-cfg="closeTime">
        </div>
        <div class="field">
          <label class="field__label" for="cfg-dur">单次时长（分钟）</label>
          <input class="input" id="cfg-dur" type="number" min="20" max="120" step="5" value="${c.duration}" data-cfg="duration">
        </div>
        <div class="field">
          <label class="field__label" for="cfg-gap">时段间隔（分钟）</label>
          <input class="input" id="cfg-gap" type="number" min="0" max="30" step="5" value="${c.gap}" data-cfg="gap">
        </div>
        <div class="field">
          <label class="field__label" for="cfg-notice">须知阅读秒数</label>
          <input class="input" id="cfg-notice" type="number" min="0" max="15" value="${c.noticeSeconds}" data-cfg="noticeSeconds">
        </div>
      </div>

      <div class="set-subblock">
        <div class="cfg-row__t">屏蔽时段（午休 / 晚休）</div>
        <div class="cfg-row__d">该区间内不生成可预约时段；增删后立即保存</div>
        <div class="blocked-list" style="margin-top:9px" id="blockedList">
          ${c.blocked.map((b, i) => `<span class="blocked-item">${b.start} – ${b.end}
            <button data-act="blocked-del" data-i="${i}" aria-label="删除">${icon('x', 11)}</button></span>`).join('')}
        </div>
        <button class="btn btn--sm" style="margin-top:11px" data-act="blocked-add">${icon('plus', 13)} 添加屏蔽时段</button>
      </div>

      <div class="set-subblock">
        <div class="cfg-row__d">时隙预览（当前配置将生成以下可约时段）</div>
        <div class="row row--wrap" style="gap:6px;margin-top:9px">
          ${ST.slotList().map(s => `<span class="chip" style="cursor:default">${s.start}</span>`).join('')}
        </div>
      </div>`,
      `<div class="set-savebar">
        <button class="btn btn--sm btn--ghost" data-act="cfg-reset">恢复业务配置默认值</button>
        <button class="btn btn--primary" data-act="cfg-save">${icon('check', 15)} 保存预约规则</button>
      </div>`);
  }

  function panelRisk() {
    const c = ST.state.config;
    return setSection('到访与风控', '自动判定阈值，改动后对新记录生效',
      `
      <div class="cfg-grid">
        <div class="field">
          <label class="field__label" for="cfg-late">超时爽约阈值（分钟）</label>
          <input class="input" id="cfg-late" type="number" min="0" max="60" value="${c.lateMinutes}" data-cfg="lateMinutes">
        </div>
        <div class="field">
          <label class="field__label" for="cfg-cancelh">提前取消免计次（小时）</label>
          <input class="input" id="cfg-cancelh" type="number" min="1" max="72" value="${c.cancelHours}" data-cfg="cancelHours">
        </div>
        <div class="field">
          <label class="field__label" for="cfg-bln">爽约次数阈值</label>
          <input class="input" id="cfg-bln" type="number" min="1" max="10" value="${c.blacklistNoshow}" data-cfg="blacklistNoshow">
        </div>
        <div class="field">
          <label class="field__label" for="cfg-blm">黑名单时长（月）</label>
          <input class="input" id="cfg-blm" type="number" min="1" max="24" value="${c.blacklistMonths}" data-cfg="blacklistMonths">
        </div>
        <div class="field">
          <label class="field__label" for="cfg-fence">打卡围栏（米）</label>
          <input class="input" id="cfg-fence" type="number" min="50" max="1000" step="10" value="${c.roomFence}" data-cfg="roomFence">
        </div>
      </div>`,
      setSaveBar(`${icon('info', 14)} 阈值只影响之后的判定，历史记录不变`,
        `<button class="btn btn--primary" data-act="cfg-save">${icon('check', 15)} 保存风控规则</button>`));
  }

  function panelDisplay() {
    const c = ST.state.config;
    return setSection('展示开关', '控制来访者端展示哪些内容',
      `
      <div class="cfg-row">
        <div><div class="cfg-row__t">展示咨询师推荐</div>
          <div class="cfg-row__d">在预约页展示愿意公开信息的咨询师及值班日期</div></div>
        <label class="switch"><input type="checkbox" data-cfg="showCounselor" ${c.showCounselor ? 'checked' : ''}>
          <span class="switch__track"></span></label>
      </div>
      <div class="cfg-row">
        <div><div class="cfg-row__t">展示咨询类型</div>
          <div class="cfg-row__d">可先隐藏，后续按需打开</div></div>
        <label class="switch"><input type="checkbox" data-cfg="showServiceType" ${c.showServiceType ? 'checked' : ''}>
          <span class="switch__track"></span></label>
      </div>
      <div class="cfg-row">
        <div><div class="cfg-row__t">法定节假日提示</div>
          <div class="cfg-row__d">节假日自动提示是否屏蔽非开放时段预约入口</div></div>
        <label class="switch"><input type="checkbox" data-cfg="holidayBlock" ${c.holidayBlock ? 'checked' : ''}>
          <span class="switch__track"></span></label>
      </div>`,
      setSaveBar(`${icon('info', 14)} 开关与其他设置一样，点击保存后生效`,
        `<button class="btn btn--primary" data-act="cfg-save">${icon('check', 15)} 保存展示设置</button>`));
  }

  function panelContent() {
    const docs = ST.state.docs;
    return setSection('文档内容', '每份文档单独保存，版本号自动递增并留痕',
      `
      <div class="col" style="gap:18px">
        ${[['notice', '预约须知'], ['consent', '知情同意书'], ['recordTip', '陪伴记录提醒弹窗']].map(([k, label]) => `
          <div class="field set-doc">
            <div class="row row--between">
              <label class="field__label" for="doc-${k}">${label}
                <span class="badge badge--muted badge--plain">${esc(docs[k].version || 'v1.0')} · ${esc(docs[k].updated || '')}</span>
              </label>
              <button class="btn btn--sm btn--ghost" data-act="doc-save" data-key="${k}">${icon('check', 13)} 保存此文档</button>
            </div>
            <textarea class="textarea mono" id="doc-${k}" style="min-height:150px;font-size:12px;line-height:1.7"
              spellcheck="false">${esc(docs[k].html)}</textarea>
            <span class="field__hint">支持 HTML 片段（h4 / p / ol / li / b）</span>
          </div>`).join('')}
      </div>`);
  }

  function panelNotify() {
    const notify = S.notifyConfig || {};
    const nw = notify.wecom || {};
    const ne = notify.email || {};
    const ns = notify.sms || {};
    const ws = nw.server || {};
    const es = ne.server || {};
    const ss = ns.server || {};
    const wm = ws.mode || 'connector';
    const em = es.mode || 'connector';
    const sp = ss.provider || 'custom';

    return setSection('通知渠道', '配置服务器连接 → 选择接收对象 → 启用渠道；敏感口令留空表示不修改',
      `
      <div class="set-channels">
        <!-- ============ 企业微信 ============ -->
        <div class="set-channel set-channel--server">
          <div class="set-channel__head">
            <span class="set-channel__ic">${icon('bell', 16)}</span>
            <label class="set-channel__title"><input type="checkbox" id="notify-wecom" ${nw.enabled ? 'checked' : ''}> 企业微信应用消息</label>
            <span class="set-channel__badge">${wm === 'app' ? '自建应用' : '已连接套件'}</span>
          </div>

          <div class="field">
            <label class="field__label" for="notify-wecom-mode">连接模式</label>
            <select class="select" id="notify-wecom-mode">
              <option value="connector" ${wm === 'connector' ? 'selected' : ''}>企业微信连接器（当前已授权，开箱即用）</option>
              <option value="app" ${wm === 'app' ? 'selected' : ''}>自建应用（CorpID + Secret + AgentID）</option>
            </select>
            <span class="field__hint">连接器模式无需填服务器参数；自建应用使用企业微信官方 API 发送</span>
          </div>

          <div class="set-server-fields" data-server-for="wecom" ${wm === 'app' ? '' : 'hidden'}>
            <div class="cfg-grid">
              <div class="field">
                <label class="field__label" for="wecom-corp-id">CorpID（企业 ID）</label>
                <input class="input mono" id="wecom-corp-id" value="${esc(ws.corpId || '')}" placeholder="wwxxxxxxxxxxxxxxxx">
              </div>
              <div class="field">
                <label class="field__label" for="wecom-agent-id">AgentID（应用 ID）</label>
                <input class="input mono" id="wecom-agent-id" value="${esc(ws.agentId || '')}" placeholder="1000002">
              </div>
              <div class="field" style="grid-column:1/-1">
                <label class="field__label" for="wecom-secret">Secret（应用凭证）</label>
                <input class="input mono" id="wecom-secret" type="password" value="${esc(ws.secret || '')}" placeholder="${ws.secret ? '已配置，留空表示不修改' : '请输入应用 Secret'}">
              </div>
              <div class="field" style="grid-column:1/-1">
                <label class="field__label" for="wecom-api-base">API 地址（可选）</label>
                <input class="input mono" id="wecom-api-base" value="${esc(ws.apiBase || 'https://qyapi.weixin.qq.com')}">
              </div>
            </div>
          </div>

          <div class="field" style="margin-top:14px">
            <label class="field__label" for="notify-wecom-targets">接收目标</label>
            <input class="input" id="notify-wecom-targets" value="${esc((nw.targets || []).join('、'))}" placeholder="授权人、群名称 或 自建应用成员 UserID">
            <span class="field__hint">连接器模式填「授权人 / 群名称」；自建应用模式填成员 UserID，多个用顿号分隔</span>
          </div>
        </div>

        <!-- ============ 邮箱 ============ -->
        <div class="set-channel set-channel--server">
          <div class="set-channel__head">
            <span class="set-channel__ic">${icon('file', 16)}</span>
            <label class="set-channel__title"><input type="checkbox" id="notify-email" ${ne.enabled ? 'checked' : ''}> 邮箱通知</label>
            <span class="set-channel__badge">${em === 'smtp' ? 'SMTP 服务器' : '企业微信邮箱'}</span>
          </div>

          <div class="field">
            <label class="field__label" for="notify-email-mode">邮件服务器</label>
            <select class="select" id="notify-email-mode">
              <option value="connector" ${em === 'connector' ? 'selected' : ''}>企业微信邮箱（已连接套件）</option>
              <option value="smtp" ${em === 'smtp' ? 'selected' : ''}>自定义 SMTP 服务器</option>
            </select>
          </div>

          <div class="set-server-fields" data-server-for="email" ${em === 'smtp' ? '' : 'hidden'}>
            <div class="cfg-grid">
              <div class="field" style="grid-column:1/-1">
                <label class="field__label" for="smtp-host">SMTP 服务器地址</label>
                <input class="input mono" id="smtp-host" value="${esc(es.host || '')}" placeholder="smtp.example.com">
              </div>
              <div class="field">
                <label class="field__label" for="smtp-port">端口</label>
                <input class="input" id="smtp-port" type="number" min="1" max="65535" value="${es.port || 465}">
              </div>
              <div class="field">
                <label class="field__label" for="smtp-secure">使用 SSL/TLS</label>
                <select class="select" id="smtp-secure">
                  <option value="1" ${es.secure !== false ? 'selected' : ''}>是（465 端口常用）</option>
                  <option value="0" ${es.secure === false ? 'selected' : ''}>否（25/587 端口，STARTTLS）</option>
                </select>
              </div>
              <div class="field">
                <label class="field__label" for="smtp-user">SMTP 账号</label>
                <input class="input mono" id="smtp-user" value="${esc(es.user || '')}" placeholder="notify@example.com">
              </div>
              <div class="field">
                <label class="field__label" for="smtp-password">SMTP 口令 / 授权码</label>
                <input class="input mono" id="smtp-password" type="password" value="${esc(es.password || '')}" placeholder="${es.password ? '已配置，留空表示不修改' : '请输入授权码'}">
              </div>
              <div class="field" style="grid-column:1/-1">
                <label class="field__label" for="smtp-from">发件人地址（可选）</label>
                <input class="input" id="smtp-from" value="${esc(es.from || '')}" placeholder="留空则使用 SMTP 账号">
              </div>
            </div>
          </div>

          <div class="field" style="margin-top:14px">
            <label class="field__label" for="notify-email-recipients">收件人</label>
            <input class="input" id="notify-email-recipients" value="${esc((ne.recipients || []).join('、'))}" placeholder="name@example.com（多个用顿号分隔）">
            <span class="field__hint">也可在下方值班人员联系方式中按人配置邮箱</span>
          </div>
        </div>

        <!-- ============ 短信 ============ -->
        <div class="set-channel set-channel--server">
          <div class="set-channel__head">
            <span class="set-channel__ic">${icon('phone', 16)}</span>
            <label class="set-channel__title"><input type="checkbox" id="notify-sms" ${ns.enabled ? 'checked' : ''}> 短信通知</label>
            <span class="set-channel__badge">${sp === 'aliyun' ? '阿里云' : sp === 'tencent' ? '腾讯云' : '自定义网关'}</span>
          </div>

          <div class="field">
            <label class="field__label" for="notify-sms-provider">短信服务商</label>
            <select class="select" id="notify-sms-provider">
              <option value="custom" ${sp === 'custom' ? 'selected' : ''}>自定义 HTTP 网关</option>
              <option value="aliyun" ${sp === 'aliyun' ? 'selected' : ''}>阿里云短信</option>
              <option value="tencent" ${sp === 'tencent' ? 'selected' : ''}>腾讯云短信</option>
            </select>
          </div>

          <div class="set-server-fields" data-server-for="sms" ${sp ? '' : 'hidden'}>
            <div class="cfg-grid">
              <div class="field" data-sms-field="custom" ${sp === 'custom' ? '' : 'hidden'} style="grid-column:1/-1">
                <label class="field__label" for="notify-sms-endpoint">网关地址</label>
                <input class="input mono" id="notify-sms-endpoint" value="${esc(ss.endpoint || ns.endpoint || '')}" placeholder="https://sms.example.com/send?access_key=...">
                <span class="field__hint">GET 用 {phone} / {message} 占位符；POST 用下方参数名发 JSON</span>
              </div>
              <div class="field" data-sms-field="custom" ${sp === 'custom' ? '' : 'hidden'} style="grid-column:1/-1">
                <label class="field__label" for="notify-sms-headers">自定义请求头（可选）</label>
                <textarea class="textarea mono" id="notify-sms-headers" rows="2" placeholder='{"Authorization": "Bearer xxx"}'>${esc(ss.headers || '')}</textarea>
                <span class="field__hint">支持 JSON 对象或「键: 值」每行一条</span>
              </div>
              <div class="field" data-sms-field="custom" ${sp === 'custom' ? '' : 'hidden'}>
                <label class="field__label" for="notify-sms-method">请求方式</label>
                <select class="select" id="notify-sms-method">
                  <option ${(ss.method || ns.method) === 'GET' ? 'selected' : ''}>GET</option>
                  <option ${(ss.method || ns.method) === 'POST' ? 'selected' : ''}>POST</option>
                </select>
              </div>
              <div class="field" data-sms-field="custom" ${sp === 'custom' ? '' : 'hidden'}>
                <label class="field__label" for="notify-sms-phone-param">手机号参数名</label>
                <input class="input" id="notify-sms-phone-param" value="${esc(ss.phoneParam || ns.phoneParam || 'phone')}">
              </div>
              <div class="field" data-sms-field="custom" ${sp === 'custom' ? '' : 'hidden'}>
                <label class="field__label" for="notify-sms-message-param">内容参数名</label>
                <input class="input" id="notify-sms-message-param" value="${esc(ss.messageParam || ns.messageParam || 'message')}">
              </div>

              <div class="field" data-sms-field="cloud" ${sp === 'custom' ? 'hidden' : ''}>
                <label class="field__label" for="sms-access-key">${sp === 'tencent' ? 'SecretId' : 'AccessKey ID'}</label>
                <input class="input mono" id="sms-access-key" value="${esc(ss.accessKey || '')}">
              </div>
              <div class="field" data-sms-field="cloud" ${sp === 'custom' ? 'hidden' : ''}>
                <label class="field__label" for="sms-secret">${sp === 'tencent' ? 'SecretKey' : 'AccessKey Secret'}</label>
                <input class="input mono" id="sms-secret" type="password" value="${esc(ss.secret || '')}" placeholder="${ss.secret ? '已配置，留空表示不修改' : '请输入密钥'}">
              </div>
              <div class="field" data-sms-field="cloud" ${sp === 'custom' ? 'hidden' : ''}>
                <label class="field__label" for="sms-sign-name">短信签名</label>
                <input class="input" id="sms-sign-name" value="${esc(ss.signName || '')}" placeholder="如：安心驿站">
              </div>
              <div class="field" data-sms-field="cloud" ${sp === 'custom' ? 'hidden' : ''}>
                <label class="field__label" for="sms-template-id">模板 ID</label>
                <input class="input mono" id="sms-template-id" value="${esc(ss.templateId || '')}" placeholder="SMS_123456789">
              </div>
              <div class="field" data-sms-field="tencent" ${sp === 'tencent' ? '' : 'hidden'} style="grid-column:1/-1">
                <label class="field__label" for="sms-app-id">腾讯云 SmsSdkAppId</label>
                <input class="input mono" id="sms-app-id" value="${esc(ss.endpoint || '')}" placeholder="1400000001（填在网关地址栏亦可）">
                <span class="field__hint">腾讯云用此字段作为 SmsSdkAppId，与上方网关地址共用</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="set-subblock">
        <div class="cfg-row__t">值班人员联系方式</div>
        <div class="cfg-row__d">咨询师即值班人员，联系方式统一在「咨询师 / 值班人员」页维护，此处无需重复填写</div>
        <div class="notice-block notice-block--brand" style="margin-top:10px">
          <div>通知时自动从咨询师档案带入企业微信、邮箱与手机号。</div>
          <button class="btn btn--sm" data-act="nav" data-page="counselors" style="margin-top:8px">前往咨询师管理 →</button>
        </div>
      </div>

      <div class="set-subblock">
        <label class="field__label" for="notify-template">通知模板</label>
        <textarea class="textarea" id="notify-template" rows="3" placeholder="可用变量：{date} {shift} {names} {message}">${esc(notify.template || '')}</textarea>
      </div>`,
      `<div class="set-savebar">
        <button class="btn" data-act="notify-test">${icon('send', 15)} 测试已启用渠道</button>
        <button class="btn btn--primary" data-act="notify-save">${icon('check', 15)} 保存通知设置</button>
      </div>`);
  }

  /* ---------------------------------------------------------
  /* ---------------------------------------------------------
     页面 · 咨询师端
     --------------------------------------------------------- */

  function pageCToday() {
    const today = U.key(U.today());
    const list = ST.state.appointments
      .filter(a => a.counselorId === 'c1')
      .sort((x, y) => (y.date + y.slot).localeCompare(x.date + x.slot));

    const todays = list.filter(a => a.date === today);

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">今日预约</h1>
          <p class="page-head__d">${today} ${U.weekCN(U.today())} · 今日 ${todays.length} 位来访</p>
        </div>
        <div class="page-head__actions">
          <button class="btn btn--sm" data-act="nav" data-page="c-records">${icon('book', 14)} 写陪伴记录</button>
        </div>
      </div>

      ${todays.length ? `<div class="grid-3" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">
        ${todays.map(a => `
          <section class="card">
            <div class="card__body">
              <div class="row row--between" style="margin-bottom:10px">
                <span class="time-cell" style="font-size:var(--t-lg)">${esc(a.slot)}<span>${esc(ST.room(a.roomId).name)}</span></span>
                ${UI.statusBadge(a.status)}
              </div>
              <div class="cell-user" style="margin-bottom:10px">
                <span class="cell-user__av">${esc(a.name.slice(0, 1))}</span>
                <span>
                  <span class="cell-user__n">${esc(a.name)} · ${esc(a.gender)} · ${a.age} 岁</span>
                  <span class="cell-user__m">${U.maskPhone(a.phone)}</span>
                </span>
              </div>
              <p class="tiny muted" style="line-height:1.65;margin-bottom:11px;min-height:38px">
                ${esc((a.problem || '').slice(0, 42))}${(a.problem || '').length > 42 ? '…' : ''}
              </p>
              <div class="row" style="gap:7px">
                <button class="btn btn--sm" data-act="detail" data-id="${a.id}">详情</button>
                <button class="btn btn--sm" data-act="crisis" data-id="${a.id}">${icon('alert', 12)} 危机分级</button>
                <button class="btn btn--sm btn--primary" data-act="record" data-id="${a.id}">写记录</button>
              </div>
            </div>
          </section>`).join('')}
      </div>` : `<section class="card"><div class="card__body">${emptyState('今日暂无预约', '可以在「全部来访」中查看历史记录')}</div></section>`}

      <section class="card" style="margin-top:16px">
        <div class="card__head"><h2 class="card__title">近期来访</h2></div>
        <div class="card__body card__body--flush">
          ${apptTable(list.filter(a => a.date !== today).slice(0, 10), { mode: 'counselor' })}
        </div>
      </section>`;
  }

  function pageCAll() {
    const list = filteredAppointments();
    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">全部来访</h1>
          <p class="page-head__d">与本人相关的 ${list.length} 条预约</p>
        </div>
      </div>
      <section class="card">
        <div class="card__body card__body--flush">
          ${apptTable(list, { mode: 'counselor', tall: true })}
        </div>
      </section>`;
  }

  function pageCRecords() {
    const appts = ST.state.appointments
      .filter(a => a.counselorId === 'c1' && ['arrived', 'done', 'noshow'].includes(a.status))
      .sort((x, y) => (y.date + y.slot).localeCompare(x.date + x.slot));

    const records = ST.state.records.filter(r => r.counselorId === 'c1');
    const written = new Set(records.map(r => r.apptId));
    const pending = appts.filter(a => !written.has(a.id));

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">陪伴记录</h1>
          <p class="page-head__d">已撰写 ${records.length} 篇 · 待撰写 ${pending.length} 篇</p>
        </div>
      </div>

      ${pending.length ? `<section class="card" style="margin-bottom:16px">
        <div class="card__head">
          <h2 class="card__title">待撰写</h2>
          <span class="badge badge--warn">${pending.length} 待处理</span>
        </div>
        <div class="card__body card__body--flush">
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>来访者</th><th>时间</th><th>咨询室</th><th>状态</th><th class="is-right">操作</th></tr></thead>
              <tbody>${pending.map(a => `<tr>
                <td><div class="cell-user__n">${esc(a.name)}</div><div class="cell-user__m">${esc(a.serviceType || '')}</div></td>
                <td class="time-cell">${esc(a.date.slice(5))} ${esc(a.slot)}</td>
                <td>${esc(ST.room(a.roomId).name)}</td>
                <td>${UI.statusBadge(a.status)}</td>
                <td class="is-right"><button class="btn btn--sm btn--primary" data-act="record" data-id="${a.id}">撰写</button></td>
              </tr>`).join('')}</tbody>
            </table>
          </div>
        </div>
      </section>` : ''}

      <section class="card">
        <div class="card__head"><h2 class="card__title">已撰写记录</h2></div>
        <div class="card__body card__body--flush">
          ${records.length ? records.map(r => {
            const a = ST.state.appointments.find(x => x.id === r.apptId);
            return `<div style="padding:15px 17px;border-bottom:1px solid var(--line)">
              <div class="row row--between" style="margin-bottom:7px">
                <span style="font-size:var(--t-sm);font-weight:700">${esc(a ? a.name : '—')}
                  <span class="tiny muted" style="font-weight:500"> · ${esc(a ? a.date + ' ' + a.slot : '')}</span></span>
                <div class="row" style="gap:7px">
                  ${UI.crisisBadge(r.crisis)}
                  <button class="btn btn--sm btn--ghost" data-act="record-edit" data-id="${r.apptId}">编辑</button>
                </div>
              </div>
              <p class="tiny" style="color:var(--ink-2);line-height:1.7">${esc((r.content || '').slice(0, 120))}${(r.content || '').length > 120 ? '…' : ''}</p>
              <div class="t2xs muted" style="margin-top:5px">${esc(r.createdAt || '')}</div>
            </div>`;
          }).join('') : '<div class="admin-empty">暂无陪伴记录</div>'}
        </div>
      </section>`;
  }

  function pageCEvals() {
    const evs = ST.state.evaluations
      .filter(e => e.counselorId === 'c1')
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const avg = evs.length ? (evs.reduce((s, e) => s + e.rating, 0) / evs.length).toFixed(1) : '—';
    const good = evs.length ? Math.round(evs.filter(e => e.rating >= 4).length / evs.length * 100) : 0;

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">我的评价</h1>
          <p class="page-head__d">仅展示来访者对本人的评价，共 ${evs.length} 条</p>
        </div>
      </div>

      <div class="stat-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        ${statCard({ label: '平均评分', value: avg, unit: '分', icon: 'star' })}
        ${statCard({ label: '好评率', value: good, unit: '%', icon: 'heart', cls: 'stat-card--brand' })}
        ${statCard({ label: '评价总数', value: evs.length, unit: '条', icon: 'file' })}
      </div>

      <section class="card">
        <div class="card__body card__body--flush">
          ${evs.length ? evs.map(e => {
            const a = ST.state.appointments.find(x => x.id === e.apptId);
            return `<div style="padding:16px 18px;border-bottom:1px solid var(--line)">
              <div class="row row--between" style="margin-bottom:7px">
                <div class="row" style="gap:8px">
                  ${UI.starsHtml(e.rating, 13)}
                  <span class="tiny muted">${esc(a ? a.date : '')}</span>
                </div>
                <span class="t2xs muted">${esc(e.createdAt || '')}</span>
              </div>
              ${e.tags && e.tags.length ? `<div class="row row--wrap" style="gap:5px;margin-bottom:7px">
                ${e.tags.map(t => `<span class="badge badge--brand badge--plain">${esc(t)}</span>`).join('')}</div>` : ''}
              <p class="tiny" style="color:var(--ink-2);line-height:1.7">${esc(e.content || '未填写文字评价')}</p>
            </div>`;
          }).join('') : emptyState('暂无评价', '咨询结束后来访者可提交评价')}
        </div>
      </section>`;
  }

  function pageCShifts() {
    const reqs = ST.state.shiftRequests || [];
    const mySchedules = ST.state.schedules
      .filter(s => s.counselorId === 'c1' && U.dayDiff(s.date) >= 0)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 8);

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">换班申请</h1>
          <p class="page-head__d">提交后由管理员审批，通过后自动更新排班</p>
        </div>
        <div class="page-head__actions">
          <button class="btn btn--sm btn--primary" data-act="shift-new">${icon('plus', 14)} 发起申请</button>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card__head"><h2 class="card__title">我的排班</h2></div>
          <div class="card__body card__body--flush">
            ${mySchedules.length ? `<div class="table-wrap"><table class="table">
              <thead><tr><th>日期</th><th>班次</th><th class="is-right">操作</th></tr></thead>
              <tbody>${mySchedules.map(s => `<tr>
                <td class="time-cell">${esc(s.date)}<span>${U.weekCN(U.parse(s.date))}</span></td>
                <td>${s.shift === 'morning' ? '上午 9:00–13:00' : '下午 13:00–21:00'}</td>
                <td class="is-right"><button class="btn btn--sm btn--ghost" data-act="shift-new" data-date="${s.date}">换班</button></td>
              </tr>`).join('')}</tbody>
            </table></div>` : '<div class="admin-empty">暂无排班</div>'}
          </div>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">申请记录</h2></div>
          <div class="card__body card__body--flush">
            ${reqs.length ? reqs.map(r => `<div style="padding:14px 16px;border-bottom:1px solid var(--line)">
              <div class="row row--between" style="margin-bottom:5px">
                <span style="font-size:var(--t-sm);font-weight:600">${esc(r.fromDate)} → ${esc(r.toDate)}</span>
                <span class="badge badge--${r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'danger' : 'warn'}">
                  ${r.status === 'approved' ? '已批准' : r.status === 'rejected' ? '已驳回' : '待审批'}</span>
              </div>
              <p class="tiny muted">${esc(r.reason || '')}</p>
            </div>`).join('') : '<div class="admin-empty">暂无申请记录</div>'}
          </div>
        </section>
      </div>`;
  }

  /* ---------------------------------------------------------
     页面 · 引导师端
     --------------------------------------------------------- */

  function pageGCheckin() {
    const today = U.key(U.today());
    const list = ST.state.appointments
      .filter(a => a.date === today)
      .sort((x, y) => x.slot.localeCompare(y.slot));

    const arrived = list.filter(a => a.checkedIn).length;

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">今日到场</h1>
          <p class="page-head__d">${today} · 共 ${list.length} 人，已到场 ${arrived} 人</p>
        </div>
        <div class="page-head__actions">
          <button class="btn btn--sm" data-act="nav" data-page="g-walkin">${icon('plus', 14)} 现场补录</button>
        </div>
      </div>

      <div class="stat-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        ${statCard({ label: '今日预约', value: list.length, unit: '人', icon: 'calendar' })}
        ${statCard({ label: '已到场', value: arrived, unit: '人', icon: 'checkCircle', cls: 'stat-card--brand' })}
        ${statCard({ label: '未到场', value: list.length - arrived, unit: '人', icon: 'clock', cls: 'stat-card--accent' })}
      </div>

      <section class="card">
        <div class="card__head">
          <h2 class="card__title">到场名单</h2>
          <span class="tiny muted">扫码到场的来访，请在核对信息后点击「已到场」</span>
        </div>
        <div class="card__body card__body--flush">
          ${list.length ? `<div class="table-wrap">
            <table class="table">
              <thead><tr>
                <th>时间</th><th>来访者</th><th>咨询室</th><th>打卡方式</th><th>状态</th><th class="is-right">操作</th>
              </tr></thead>
              <tbody>${list.map(a => `<tr>
                <td class="time-cell">${esc(a.slot)}<span>${esc(a.endSlot || '')}</span></td>
                <td><div class="cell-user">
                  <span class="cell-user__av">${esc(a.name.slice(0, 1))}</span>
                  <span><span class="cell-user__n">${esc(a.name)}</span>
                  <span class="cell-user__m">${U.maskPhone(a.phone)}</span></span>
                </div></td>
                <td>${esc(ST.room(a.roomId).name)}</td>
                <td>${a.checkinMethod === 'scan' ? '<span class="badge badge--info">扫码</span>'
                  : a.checkinMethod === 'manual' ? '<span class="badge badge--muted">后台确认</span>'
                  : '<span class="tiny muted">—</span>'}</td>
                <td>${UI.statusBadge(a.status)}</td>
                <td class="is-right">
                  <div class="cell-actions">
                    ${a.checkedIn
                      ? `<button class="btn btn--sm btn--danger" data-act="revoke" data-id="${a.id}">撤回</button>`
                      : `<button class="btn btn--sm btn--primary" data-act="arrive" data-id="${a.id}">已到场</button>`}
                    <button class="btn btn--sm btn--ghost" data-act="detail" data-id="${a.id}">详情</button>
                  </div>
                </td>
              </tr>`).join('')}</tbody>
            </table>
          </div>` : emptyState('今日暂无预约', '可点击「现场补录」为未预约来访登记')}
        </div>
      </section>`;
  }

  function pageGWalkin() {
    const slots = ST.slotList();
    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">信息补录</h1>
          <p class="page-head__d">为未预约到访者现场登记，提交后直接记为已到场</p>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card__head"><h2 class="card__title">现场登记表</h2></div>
          <div class="card__body">
            <div class="col" style="gap:14px">
              <div class="cfg-grid" style="gap:13px">
                <div class="field">
                  <label class="field__label" for="w-name">姓名 <span class="field__req">*</span></label>
                  <input class="input" id="w-name" placeholder="来访者姓名">
                </div>
                <div class="field">
                  <label class="field__label" for="w-gender">性别</label>
                  <select class="select" id="w-gender"><option>女</option><option>男</option><option>其他</option></select>
                </div>
                <div class="field">
                  <label class="field__label" for="w-age">年龄</label>
                  <input class="input" id="w-age" type="number" min="1" max="120" placeholder="周岁">
                </div>
                <div class="field">
                  <label class="field__label" for="w-phone">手机号</label>
                  <input class="input" id="w-phone" inputmode="numeric" maxlength="11" placeholder="11 位手机号">
                </div>
                <div class="field" style="grid-column:1/-1">
                  <label class="field__label" for="w-idno">证件号</label>
                  <input class="input" id="w-idno" placeholder="身份证 / 港澳台证件 / 护照">
                </div>
                <div class="field">
                  <label class="field__label" for="w-room">咨询室</label>
                  <select class="select" id="w-room">
                    ${window.AX.ROOMS.map(r => `<option value="${r.id}">${r.name}</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label class="field__label" for="w-slot">时段</label>
                  <select class="select" id="w-slot">
                    ${slots.map(s => `<option>${s.start}</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label class="field__label" for="w-counselor">咨询师</label>
                  <select class="select" id="w-counselor">
                    <option value="">未分配</option>
                    ${window.AX.COUNSELORS.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
                  </select>
                </div>
                <div class="field" style="grid-column:1/-1">
                  <label class="field__label" for="w-problem">问题描述</label>
                  <textarea class="textarea" id="w-problem" placeholder="现场了解到的来访诉求"></textarea>
                </div>
              </div>
              <button class="btn btn--primary btn--block" data-act="walkin-save">${icon('check', 15)} 提交并记为已到场</button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">今日补录记录</h2></div>
          <div class="card__body card__body--flush">
            ${(() => {
              const list = ST.state.appointments.filter(a => a.bookingType === 'walkin');
              return list.length ? `<div class="table-wrap"><table class="table">
                <thead><tr><th>来访者</th><th>时段</th><th>咨询室</th></tr></thead>
                <tbody>${list.slice(0, 10).map(a => `<tr>
                  <td><div class="cell-user__n">${esc(a.name)}</div><div class="cell-user__m">${U.maskPhone(a.phone)}</div></td>
                  <td class="time-cell">${esc(a.date.slice(5))} ${esc(a.slot)}</td>
                  <td>${esc(ST.room(a.roomId).name)}</td>
                </tr>`).join('')}</tbody>
              </table></div>` : '<div class="admin-empty">暂无补录记录</div>';
            })()}
          </div>
        </section>
      </div>`;
  }

  /* ---------------------------------------------------------
     渲染调度
     --------------------------------------------------------- */

  const PAGES = {
    dashboard: pageDashboard,
    appointments: pageAppointments,
    blacklist: pageBlacklist,
    schedule: pageSchedule,
    counselors: pageCounselors,
    stats: pageStats,
    notify: pageNotify,
    config: pageConfig,
    'c-today': pageCToday,
    'c-all': pageCAll,
    'c-records': pageCRecords,
    'c-evals': pageCEvals,
    'c-shifts': pageCShifts,
    'g-checkin': pageGCheckin,
    'g-walkin': pageGWalkin
  };

  function render() {
    renderSidebar();
    renderTop();

    const fn = PAGES[S.page] || pageDashboard;
    bodyEl.innerHTML = fn();

    const fns = hooks;
    hooks = [];
    fns.forEach(f => { try { f(); } catch (e) { console.error(e); } });

    drawCharts();
  }

  function afterRender(fn) { hooks.push(fn); }

  /* ---------------------------------------------------------
     图表绘制
     --------------------------------------------------------- */

  function drawCharts() {
    const s = ST.stats();

    const trend = document.getElementById('chartTrend');
    if (trend) UI.barChart(trend, s.last7);

    const dist = document.getElementById('chartDist');
    if (dist) {
      UI.donutChart(dist, [
        { label: '待确认', value: s.dist.pending, color: '#d9a441' },
        { label: '已确认', value: s.dist.confirmed, color: '#5b93bf' },
        { label: '已到访', value: s.dist.arrived, color: '#2f7d5d' },
        { label: '已完成', value: s.dist.done, color: '#0f6b5f' },
        { label: '爽约', value: s.dist.noshow, color: '#b0423a' },
        { label: '已取消', value: s.dist.cancelled, color: '#c3b9a9' }
      ], { centerValue: s.total, centerLabel: '总预约' });
    }

    const stTrend = document.getElementById('stTrend');
    if (stTrend) UI.barChart(stTrend, s.last7);

    const stGender = document.getElementById('stGender');
    if (stGender) {
      const total = s.gender['女'] + s.gender['男'] + (s.gender['其他'] || 0);
      UI.donutChart(stGender, [
        { label: '女性', value: s.gender['女'], color: '#0f6b5f' },
        { label: '男性', value: s.gender['男'], color: '#6fb0a4' },
        { label: '其他', value: s.gender['其他'] || 0, color: '#d9c9b4' }
      ], { centerValue: total, centerLabel: '来访人次' });
    }

    const stAge = document.getElementById('stAge');
    if (stAge) UI.hBarChart(stAge, s.ageBuckets.map(b => ({ label: b.label, value: b.count })));

    const stC = document.getElementById('stCounselor');
    if (stC) UI.hBarChart(stC, s.byCounselor.map(c => ({
      label: c.name, value: c.done, sub: `${c.done} 次 · ${c.hours}h`
    })));

    const stP = document.getElementById('stPeriod');
    if (stP) {
      const rows = s.byPeriod(S.statPeriod);
      stP.innerHTML = rows.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>周期</th><th class="is-right">评价数</th><th class="is-right">平均分</th><th class="is-right">好评率</th></tr></thead>
        <tbody>${rows.map(r => `<tr>
          <td class="cell-strong">${esc(r.period)}</td>
          <td class="is-right">${r.count}</td>
          <td class="is-right"><b>${r.avg}</b></td>
          <td class="is-right">${r.goodRate}%</td>
        </tr>`).join('')}</tbody></table></div>` : '<div class="admin-empty">暂无评价数据</div>';
    }
  }

  /* ---------------------------------------------------------
     事件
     --------------------------------------------------------- */

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const id = el.dataset.id;

    const nav = page => { S.page = page; S.pageNo = 1; render(); };

    switch (act) {
      case 'nav':
        if (el.dataset.page) nav(el.dataset.page);
        break;

      case 'nav-toggle':
        shell.classList.toggle('is-nav-open');
        break;

      case 'page':
        S.pageNo = Number(el.dataset.p);
        render();
        break;

      case 'f-status':
        S.apptFilter.status = el.dataset.v;
        S.pageNo = 1;
        render();
        break;

      case 'stat-period':
        S.statPeriod = el.dataset.v;
        render();
        break;

      case 'detail':
        openDetail(id);
        break;

      case 'appt-add':
        openAppointmentEditor();
        break;

      case 'appt-edit':
        openAppointmentEditor(id);
        break;

      case 'appt-cancel': {
        const a = ST.state.appointments.find(x => x.id === id);
        if (!a) return;
        UI.confirm({
          title: '取消该预约？',
          message: `${a.name} · ${a.date} ${a.slot}。取消后将释放该时段，并按规则判断是否计入未提前取消。`,
          confirmText: '确认取消',
          danger: true
        }).then(ok => {
          if (!ok) return;
          const result = ST.cancelAppointment(a.id);
          toast(result.ok ? '已取消该预约' : (result.message || '取消失败'), result.ok ? 'warn' : 'danger');
          render();
        });
        break;
      }

      case 'batch-clear':
        S.selectedAppts = [];
        render();
        break;

      case 'batch-edit':
        openBatchAppointmentEditor();
        break;

      case 'batch-arrive': {
        const ids = selectedAppointmentIds();
        if (!ids.length) return;
        UI.confirm({
          title: `批量确认 ${ids.length} 条预约到场？`,
          message: '所选预约将统一记为已到访，可随后逐条或批量撤回。',
          confirmText: '确认到场'
        }).then(ok => {
          if (!ok) return;
          const result = ST.batchUpdateAppointments(ids, { status: 'arrived' });
          toast(`已确认 ${result.changed} 条到场`, 'ok');
          S.selectedAppts = [];
          render();
        });
        break;
      }

      case 'batch-revoke': {
        const ids = selectedAppointmentIds();
        if (!ids.length) return;
        const result = ST.batchUpdateAppointments(ids, { status: 'confirmed' });
        toast(`已撤回 ${result.changed} 条到场记录`, 'warn');
        S.selectedAppts = [];
        render();
        break;
      }

      case 'batch-cancel': {
        const ids = selectedAppointmentIds();
        if (!ids.length) return;
        UI.confirm({
          title: `批量取消 ${ids.length} 条预约？`,
          message: '已结束的预约会被自动跳过；其余按系统规则判断是否计入未提前取消。',
          confirmText: '批量取消',
          danger: true
        }).then(ok => {
          if (!ok) return;
          const result = ST.batchCancelAppointments(ids);
          toast(`已取消 ${result.changed} 条${result.late ? `，其中 ${result.late} 条未提前取消` : ''}`, 'warn');
          S.selectedAppts = [];
          render();
        });
        break;
      }

      case 'batch-export': {
        const ids = selectedAppointmentIds();
        if (!ids.length) return;
        exportAppointments(ST.state.appointments.filter(a => ids.includes(a.id)), '所选预约');
        break;
      }

      case 'crisis':
        openCrisis(id);
        break;

      case 'record':
      case 'record-edit':
        openRecord(id);
        break;

      case 'arrive': {
        const a = ST.state.appointments.find(x => x.id === id);
        if (!a) return;
        UI.confirm({
          title: '确认来访已到场？',
          message: `${a.name} · ${a.slot} · ${ST.room(a.roomId).name}。请核对身份信息后确认，确认后可在列表中撤回。`,
          confirmText: '确认到场'
        }).then(ok => {
          if (!ok) return;
          ST.setArrival(id, true, true);
          toast(`${a.name} 已记为到场`, 'ok');
          render();
        });
        break;
      }

      case 'revoke':
        ST.setArrival(id, false, true);
        toast('已撤回到场记录', 'warn');
        render();
        break;

      case 'bl-add':
        openBlacklistAdd();
        break;

      case 'bl-lift':
        UI.confirm({
          title: '提前解除黑名单？',
          message: '解除后该证件号可立即恢复预约，此操作将记录在审计日志中。',
          confirmText: '解除',
          danger: true
        }).then(ok => {
          if (!ok) return;
          ST.removeBlacklist(id);
          toast('已解除', 'ok');
          render();
        });
        break;

      case 'blocked-del': {
        const i = Number(el.dataset.i);
        const blocked = ST.state.config.blocked.slice();
        blocked.splice(i, 1);
        ST.setConfig({ blocked });
        render();
        break;
      }

      case 'blocked-add':
        openBlockedAdd();
        break;

      case 'cfg-tab':
        S.configTab = el.dataset.tab;
        render();
        break;

      case 'cfg-save':
        saveConfig();
        break;
      case 'site-save':
        saveSiteConfig();
        break;

      case 'notify-save':
        saveNotifyConfig();
        break;

      case 'notify-test':
        testNotifyChannels();
        break;

      case 'notify-duty':
        openDutyNotify();
        break;

      case 'cfg-reset':
        UI.confirm({
          title: '恢复默认配置？',
          message: '所有时段规则、爽约阈值与功能开关将回到初始值，文档内容不受影响。',
          confirmText: '恢复默认',
          danger: true
        }).then(ok => {
          if (!ok) return;
          ST.setConfig(JSON.parse(JSON.stringify(ST.DEFAULT_CONFIG)));
          toast('已恢复默认配置', 'ok');
          render();
        });
        break;

      case 'doc-save': {
        const key = el.dataset.key;
        const ta = document.getElementById('doc-' + key);
        const cur = ST.state.docs[key].version || 'v1.0';
        const num = parseFloat(cur.replace('v', '')) || 1;
        ST.setDoc(key, ta.value, 'v' + (num + 0.1).toFixed(1));
        toast('已保存，版本已递增', 'ok');
        render();
        break;
      }

      case 'sch-prev':
        shiftSchedulePage(-1);
        render();
        break;
      case 'sch-next':
        shiftSchedulePage(1);
        render();
        break;
      case 'sch-today':
        S.scheduleDate = U.key(U.today());
        render();
        break;
      case 'sch-day':
      case 'sch-cal-day':
        S.scheduleDate = el.dataset.date;
        render();
        break;
      case 'sch-view': {
        const view = el.dataset.view;
        S.scheduleView = ['month', 'week', 'list'].includes(view) ? view : 'month';
        render();
        break;
      }
      case 'sch-cell': {
        const shift = shiftMeta(el.dataset.shift);
        openSchedulePublish({
          date: el.dataset.date,
          startTime: shift.start,
          endTime: shift.end,
          repeatDays: 1
        });
        break;
      }
      case 'sch-import':
        openScheduleImport();
        break;
      case 'sch-pub':
        openSchedulePublish();
        break;
      case 'sch-demo':
        openSchedulePublish({
          counselorId: window.AX.COUNSELORS[0].id,
          date: S.scheduleDate || U.key(U.today()),
          startTime: '09:00',
          endTime: '09:50',
          serviceType: window.AX.SERVICE_TYPES[0],
          capacity: 1,
          repeatDays: 1
        });
        break;
      case 'sch-stop':
        setScheduleStatus(el.dataset.id, 'stopped', '停诊');
        break;
      case 'sch-resume':
        setScheduleStatus(el.dataset.id, 'open', '恢复可约');
        break;
      case 'sch-batch': {
        const cap = Number(document.getElementById('batch-cap').value) || 1;
        const csl = document.getElementById('batch-csl').value;
        const res = ST.batchAdjustSchedule({ date: S.scheduleDate, counselorId: csl, capacity: cap });
        toast(res.message, 'ok');
        render();
        break;
      }

      case 'export-all':
        exportAppointments(ST.state.appointments, '全部预约');
        break;

      case 'export-filtered':
        exportAppointments(filteredAppointments(), '筛选结果');
        break;

      case 'export-one': {
        const a = ST.state.appointments.find(x => x.id === id);
        if (a) exportAppointments([a], a.name + '-预约');
        break;
      }

      case 'broadcast':
        nav('notify');
        break;

      case 'notify':
        nav('notify');
        break;

      case 'send-broadcast': {
        const title = document.getElementById('bc-title').value.trim();
        const body = document.getElementById('bc-body').value.trim();
        const channels = [];
        if (document.getElementById('ch-mini').checked) channels.push('小程序');
        if (document.getElementById('ch-sms').checked) channels.push('短信');
        if (!title || !body) { toast('请填写标题与内容', 'danger'); return; }
        if (!channels.length) { toast('请至少选择一个发送渠道', 'danger'); return; }
        UI.confirm({
          title: '确认发送通知？',
          message: `将向 ${ST.state.appointments.filter(a => U.dayDiff(a.date) >= 0).length} 位未来预约来访通过 ${channels.join(' + ')} 发送，发送后不可撤回。`,
          confirmText: '确认发送'
        }).then(ok => {
          if (!ok) return;
          ST.broadcast(title, body, channels);
          toast(`已通过 ${channels.join(' + ')} 下发`, 'ok');
          render();
        });
        break;
      }

      case 'report':
        genReport(el.dataset.type);
        break;

      case 'shift-new':
        openShiftRequest(el.dataset.date);
        break;

      case 'walkin-save':
        saveWalkIn();
        break;

      case 'toggle-public': {
        const c = window.AX.COUNSELORS.find(x => x.id === id);
        if (!c) break;
        const res = ST.updateCounselor(id, { public: el.checked });
        if (!res.ok) { toast(res.message || '操作失败', 'danger'); break; }
        toast(`${c.name} 的简介已${el.checked ? '公开' : '隐藏'}`, 'ok');
        break;
      }

      case 'cs-new':
        openCounselorEditor(null);
        break;

      case 'cs-edit':
        openCounselorEditor(id);
        break;

      case 'cs-delete': {
        const c = window.AX.COUNSELORS.find(x => x.id === id);
        if (!c) break;
        UI.confirm({
          title: `删除咨询师「${c.name}」？`,
          message: '删除后该咨询师不再出现在排班与来访端；历史预约与记录会保留但显示为未分配。此操作不可撤销。',
          confirmText: '确认删除',
          danger: true
        }).then(ok => {
          if (!ok) return;
          const res = ST.deleteCounselor(id);
          if (!res.ok) { toast(res.message || '删除失败', 'danger'); return; }
          S.selectedCounselors = S.selectedCounselors.filter(x => x !== id);
          toast(`已删除 ${c.name}`, 'ok');
          render();
        });
        break;
      }

      case 'cs-batch-edit':
        if (!S.selectedCounselors.length) break;
        openCounselorBatchEditor();
        break;

      case 'cs-batch-active':
      case 'cs-batch-disable': {
        if (!S.selectedCounselors.length) break;
        const status = el.dataset.act === 'cs-batch-active' ? 'active' : 'disabled';
        const res = ST.batchUpdateCounselors(S.selectedCounselors, { status });
        toast(res.ok ? `已批量${status === 'active' ? '启用' : '停用'} ${res.changed} 项` : '操作失败', res.ok ? 'ok' : 'danger');
        render();
        break;
      }

      case 'cs-batch-public':
      case 'cs-batch-hide': {
        if (!S.selectedCounselors.length) break;
        const isPublic = el.dataset.act === 'cs-batch-public';
        const res = ST.batchUpdateCounselors(S.selectedCounselors, { public: isPublic });
        toast(res.ok ? `已批量${isPublic ? '公开' : '隐藏'} ${res.changed} 项` : '操作失败', res.ok ? 'ok' : 'danger');
        render();
        break;
      }

      case 'cs-batch-delete': {
        if (!S.selectedCounselors.length) break;
        const ids = S.selectedCounselors.slice();
        UI.confirm({
          title: `批量删除 ${ids.length} 位咨询师？`,
          message: '删除后这些咨询师不再出现在排班与来访端；历史预约与记录会保留但显示为未分配。此操作不可撤销。',
          confirmText: '确认删除',
          danger: true
        }).then(ok => {
          if (!ok) return;
          const res = ST.batchDeleteCounselors(ids);
          if (!res.ok) { toast(res.message || '删除失败', 'danger'); return; }
          S.selectedCounselors = [];
          toast(`已删除 ${res.changed} 位咨询师`, 'ok');
          render();
        });
        break;
      }

      case 'cs-batch-clear':
        S.selectedCounselors = [];
        render();
        break;
    }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.act === 'sel-one') {
      const id = t.dataset.id;
      if (t.checked && !S.selectedAppts.includes(id)) S.selectedAppts.push(id);
      if (!t.checked) S.selectedAppts = S.selectedAppts.filter(x => x !== id);
      render();
      return;
    }
    if (t.dataset.act === 'sel-all') {
      const ids = paged(filteredAppointments()).rows.map(a => a.id);
      if (t.checked) {
        ids.forEach(id => { if (!S.selectedAppts.includes(id)) S.selectedAppts.push(id); });
      } else {
        S.selectedAppts = S.selectedAppts.filter(id => !ids.includes(id));
      }
      render();
      return;
    }
    if (t.dataset.act === 'cs-sel-one') {
      const id = t.dataset.id;
      if (t.checked && !S.selectedCounselors.includes(id)) S.selectedCounselors.push(id);
      if (!t.checked) S.selectedCounselors = S.selectedCounselors.filter(x => x !== id);
      render();
      return;
    }
    if (t.dataset.act === 'cs-sel-all') {
      const ids = window.AX.COUNSELORS.map(c => c.id);
      if (t.checked) {
        ids.forEach(id => { if (!S.selectedCounselors.includes(id)) S.selectedCounselors.push(id); });
      } else {
        S.selectedCounselors = S.selectedCounselors.filter(id => !ids.includes(id));
      }
      render();
      return;
    }
    // 通知服务器模式切换：仅切换字段显隐，不重绘（保留已填内容）
    if (t.id === 'notify-wecom-mode') {
      const box = document.querySelector('[data-server-for="wecom"]');
      if (box) box.hidden = t.value !== 'app';
      const badge = document.querySelector('.set-channel--server .set-channel__badge');
      if (badge) badge.textContent = t.value === 'app' ? '自建应用' : '已连接套件';
      return;
    }
    if (t.id === 'notify-email-mode') {
      const box = document.querySelector('[data-server-for="email"]');
      if (box) box.hidden = t.value !== 'smtp';
      const badges = document.querySelectorAll('.set-channel--server .set-channel__badge');
      if (badges[1]) badges[1].textContent = t.value === 'smtp' ? 'SMTP 服务器' : '企业微信邮箱';
      return;
    }
    if (t.id === 'notify-sms-provider') {
      const box = document.querySelector('[data-server-for="sms"]');
      if (box) box.hidden = false;
      document.querySelectorAll('[data-sms-field]').forEach(el => {
        const kind = el.getAttribute('data-sms-field');
        el.hidden = kind === 'custom' ? t.value !== 'custom' : t.value === 'custom';
        if (kind === 'tencent') el.hidden = t.value !== 'tencent';
      });
      const badges = document.querySelectorAll('.set-channel--server .set-channel__badge');
      if (badges[2]) badges[2].textContent = { custom: '自定义网关', aliyun: '阿里云', tencent: '腾讯云' }[t.value] || '自定义网关';
      return;
    }
    if (t.id === 'roleSelect') {
      S.role = t.value;
      S.page = ROLES[S.role].menus[0].items[0].k;
      S.pageNo = 1;
      render();
      toast(`已切换为${ROLES[S.role].label}视角`, 'ok');
      return;
    }
    if (t.dataset.act === 'f-room') {
      S.apptFilter.room = t.value; S.pageNo = 1; render();
    }
    if (t.dataset.act === 'f-period') {
      S.apptFilter.period = t.value; S.pageNo = 1; render();
    }
    if (t.dataset.act === 'sch-counselor') {
      S.scheduleCounselor = t.value; render();
    }
    if (t.dataset.act === 'sch-date') {
      if (/^\d{4}-\d{2}-\d{2}$/.test(t.value)) { S.scheduleDate = t.value; render(); }
    }
  });

  document.addEventListener('input', U.debounce(e => {
    if (e.target.id === 'globalSearch') {
      S.search = e.target.value;
      S.pageNo = 1;
      // 当前页有表格时局部刷新，保持输入焦点
      const wrap = document.getElementById('apptTable');
      if (wrap) {
        wrap.innerHTML = apptTable(filteredAppointments(), { tall: true });
      }
    }
  }, 220));

  // 打开抽屉时点击遮罩关闭
  document.addEventListener('click', e => {
    if (e.target.classList.contains('nav-scrim') || (e.target === shell && shell.classList.contains('is-nav-open'))) {
      shell.classList.remove('is-nav-open');
    }
    if (e.target.closest('.nav-item')) shell.classList.remove('is-nav-open');
  });

  /* ---------------------------------------------------------
     详情弹窗
     --------------------------------------------------------- */

  function openBatchAppointmentEditor() {
    const ids = selectedAppointmentIds();
    if (!ids.length) return;

    const m = UI.modal({
      title: '批量编辑预约',
      sub: `已选 ${ids.length} 条 · 选择“保持不变”的字段不会被修改`,
      size: 'lg',
      body: `
        <div class="cfg-grid" style="gap:13px">
          <div class="field">
            <label class="field__label" for="ba-status">预约状态</label>
            <select class="select" id="ba-status">
              <option value="">保持不变</option>
              ${Object.entries(window.AX.STATUS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="ba-counselor">咨询师</label>
            <select class="select" id="ba-counselor">
              <option value="">保持不变</option>
              <option value="__none__">未分配</option>
              ${window.AX.COUNSELORS.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="ba-room">咨询室</label>
            <select class="select" id="ba-room">
              <option value="">保持不变</option>
              ${window.AX.ROOMS.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="ba-service">咨询类型</label>
            <select class="select" id="ba-service">
              <option value="">保持不变</option>
              ${window.AX.SERVICE_TYPES.map(s => `<option>${esc(s)}</option>`).join('')}
            </select>
          </div>
        </div>
        <p class="tiny muted" style="margin:14px 0 0;line-height:1.7">
          批量修改不会改日期和时段，避免造成时段冲突。修改会一次性写入服务端并同步到用户端。
        </p>`,
      foot: `
        <button class="btn" data-act="no">取消</button>
        <button class="btn btn--primary" data-act="yes">批量保存</button>`
    });

    const q = selector => m.el.querySelector(selector);
    q('[data-act="no"]').addEventListener('click', () => m.close());
    q('[data-act="yes"]').addEventListener('click', () => {
      const patch = {};
      const status = q('#ba-status').value;
      const counselor = q('#ba-counselor').value;
      const room = q('#ba-room').value;
      const service = q('#ba-service').value;
      if (status) patch.status = status;
      if (counselor === '__none__') patch.counselorId = '';
      else if (counselor) patch.counselorId = counselor;
      if (room) patch.roomId = room;
      if (service) patch.serviceType = service;
      if (!Object.keys(patch).length) { toast('请至少选择一个要修改的字段', 'danger'); return; }
      const result = ST.batchUpdateAppointments(ids, patch);
      if (!result.ok) { toast(result.message || '批量保存失败', 'danger'); return; }
      m.close();
      toast(`已批量更新 ${result.changed} 条预约，用户端已同步`, 'ok');
      S.selectedAppts = [];
      render();
    });
  }

  function openAppointmentEditor(id) {
    const a = id ? ST.state.appointments.find(x => x.id === id) : null;
    if (id && !a) return;
    const slots = ST.slotList();
    const selectedSlot = a ? a.slot : (slots[0] && slots[0].start);
    const roomId = a ? a.roomId : (window.AX.ROOMS[0] && window.AX.ROOMS[0].id);
    const counselorId = a ? (a.counselorId || '') : '';
    const status = a ? a.status : 'confirmed';

    const m = UI.modal({
      title: a ? '编辑预约' : '新增预约',
      sub: a ? `${a.name} · ${a.date} ${a.slot}` : '管理员后台创建，保存后即时同步到用户端',
      size: 'lg',
      body: `
        <div class="cfg-grid" style="gap:13px">
          <div class="field">
            <label class="field__label" for="ae-name">来访者姓名 <span class="field__req">*</span></label>
            <input class="input" id="ae-name" value="${esc(a ? a.name : '')}" placeholder="请输入姓名">
          </div>
          <div class="field">
            <label class="field__label" for="ae-phone">手机号</label>
            <input class="input" id="ae-phone" value="${esc(a ? a.phone : '')}" placeholder="11 位手机号">
          </div>
          <div class="field">
            <label class="field__label" for="ae-date">预约日期 <span class="field__req">*</span></label>
            <input class="input" id="ae-date" type="date" value="${esc(a ? a.date : U.key(U.today()))}">
          </div>
          <div class="field">
            <label class="field__label" for="ae-slot">时段</label>
            <select class="select" id="ae-slot">
              ${slots.map(s => `<option value="${esc(s.start)}" ${s.start === selectedSlot ? 'selected' : ''}>${esc(s.start)}–${esc(s.end)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="ae-room">咨询室</label>
            <select class="select" id="ae-room">
              ${window.AX.ROOMS.map(r => `<option value="${r.id}" ${r.id === roomId ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="ae-counselor">咨询师</label>
            <select class="select" id="ae-counselor">
              <option value="">未分配</option>
              ${window.AX.COUNSELORS.map(c => `<option value="${c.id}" ${c.id === counselorId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="ae-service">咨询类型</label>
            <select class="select" id="ae-service">
              ${window.AX.SERVICE_TYPES.map(s => `<option ${s === (a ? a.serviceType : window.AX.SERVICE_TYPES[0]) ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="ae-status">预约状态</label>
            <select class="select" id="ae-status">
              ${Object.entries(window.AX.STATUS).map(([k, v]) => `<option value="${k}" ${k === status ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
            </select>
          </div>
          <div class="field" style="grid-column:1/-1">
            <label class="field__label" for="ae-problem">问题描述</label>
            <textarea class="textarea" id="ae-problem" placeholder="来访诉求或备注">${esc(a ? a.problem : '')}</textarea>
          </div>
        </div>`,
      foot: `
        <button class="btn" data-act="no">取消</button>
        <button class="btn btn--primary" data-act="yes">${a ? '保存修改' : '创建预约'}</button>`
    });

    const q = selector => m.el.querySelector(selector);
    q('[data-act="no"]').addEventListener('click', () => m.close());
    q('[data-act="yes"]').addEventListener('click', () => {
      const patch = {
        name: q('#ae-name').value.trim(),
        phone: q('#ae-phone').value.trim(),
        date: q('#ae-date').value,
        slot: q('#ae-slot').value,
        roomId: q('#ae-room').value,
        counselorId: q('#ae-counselor').value || null,
        serviceType: q('#ae-service').value,
        status: q('#ae-status').value,
        problem: q('#ae-problem').value.trim()
      };
      if (!patch.name) { toast('请填写来访者姓名', 'danger'); return; }
      const result = a ? ST.updateAppointment(a.id, patch) : ST.adminCreateAppointment(patch);
      if (!result.ok) { toast(result.message || '保存失败', 'danger'); return; }
      m.close();
      toast(a ? '预约已更新，用户端已同步' : '预约已创建，用户端已同步', 'ok');
      render();
    });
  }

  /* ---- 咨询师（值班人员）编辑弹窗 ---- */
  function openCounselorEditor(id) {
    const c = id ? window.AX.COUNSELORS.find(x => x.id === id) : null;
    if (id && !c) return;
    const m = UI.modal({
      title: c ? '编辑咨询师 / 值班人员' : '新增咨询师 / 值班人员',
      sub: c ? `${c.name} · 联系方式将用于值班通知` : '填写档案与通知联系方式，保存后立即生效',
      size: 'lg',
      body: `
        <div class="cfg-grid" style="gap:13px">
          <div class="field">
            <label class="field__label" for="ce-name">姓名 <span class="field__req">*</span></label>
            <input class="input" id="ce-name" value="${esc(c ? c.name : '')}" placeholder="如：陈静">
          </div>
          <div class="field">
            <label class="field__label" for="ce-title">资质 / 职称</label>
            <input class="input" id="ce-title" value="${esc(c ? c.title : '')}" placeholder="如：国家二级心理咨询师">
          </div>
          <div class="field">
            <label class="field__label" for="ce-years">从业年限</label>
            <input class="input" id="ce-years" type="number" min="0" value="${c ? (c.years || 0) : 0}">
          </div>
          <div class="field">
            <label class="field__label" for="ce-tags">擅长领域</label>
            <input class="input" id="ce-tags" value="${esc(c ? (c.tags || []).join('，') : '')}" placeholder="多个用逗号分隔">
          </div>
          <div class="field">
            <label class="field__label" for="ce-wecom">企业微信会话 / 授权人</label>
            <input class="input" id="ce-wecom" value="${esc(c ? c.wecomChat : '')}" placeholder="授权人 或 群名称">
            <span class="field__hint">发送企微通知时作为接收目标</span>
          </div>
          <div class="field">
            <label class="field__label" for="ce-email">邮箱</label>
            <input class="input" id="ce-email" value="${esc(c ? c.email : '')}" placeholder="用于接收邮件通知">
          </div>
          <div class="field">
            <label class="field__label" for="ce-phone">手机号</label>
            <input class="input" id="ce-phone" value="${esc(c ? c.phone : '')}" placeholder="用于接收短信通知">
          </div>
          <div class="field">
            <label class="field__label" for="ce-status">在职状态</label>
            <select class="select" id="ce-status">
              <option value="active" ${!c || c.status !== 'disabled' ? 'selected' : ''}>在职（参与排班通知）</option>
              <option value="disabled" ${c && c.status === 'disabled' ? 'selected' : ''}>停用（不参与）</option>
            </select>
          </div>
          <div class="field" style="grid-column:1/-1">
            <label class="switch">
              <input type="checkbox" id="ce-public" ${c && c.public ? 'checked' : ''}>
              <span class="switch__track"></span> 对来访者公开简介
            </label>
          </div>
        </div>`,
      foot: `
        <button class="btn" data-act="no">取消</button>
        <button class="btn btn--primary" data-act="yes">${c ? '保存修改' : '创建咨询师'}</button>`
    });
    const q = selector => m.el.querySelector(selector);
    q('[data-act="no"]').addEventListener('click', () => m.close());
    q('[data-act="yes"]').addEventListener('click', () => {
      const patch = {
        name: q('#ce-name').value.trim(),
        title: q('#ce-title').value.trim(),
        years: Number(q('#ce-years').value) || 0,
        tags: q('#ce-tags').value.trim(),
        wecomChat: q('#ce-wecom').value.trim(),
        email: q('#ce-email').value.trim(),
        phone: q('#ce-phone').value.trim(),
        status: q('#ce-status').value,
        public: q('#ce-public').checked,
      };
      if (!patch.name) { toast('请填写姓名', 'danger'); return; }
      const result = c ? ST.updateCounselor(c.id, patch) : ST.createCounselor(patch);
      if (!result.ok) { toast(result.message || '保存失败', 'danger'); return; }
      m.close();
      toast(c ? '咨询师档案已更新' : '咨询师已创建，可用于排班与通知', 'ok');
      render();
    });
  }

  function openCounselorBatchEditor() {
    const ids = S.selectedCounselors.slice();
    if (!ids.length) return;
    const m = UI.modal({
      title: `批量编辑 ${ids.length} 位咨询师`,
      sub: '留空的字段不修改；擅长领域将覆盖原有标签',
      size: 'lg',
      body: `
        <div class="cfg-grid" style="gap:13px">
          <div class="field">
            <label class="field__label" for="cbe-title">资质 / 职称</label>
            <input class="input" id="cbe-title" placeholder="留空则不修改">
          </div>
          <div class="field">
            <label class="field__label" for="cbe-years">从业年限</label>
            <input class="input" id="cbe-years" type="number" min="0" placeholder="留空则不修改">
          </div>
          <div class="field" style="grid-column:1/-1">
            <label class="field__label" for="cbe-tags">擅长领域（覆盖）</label>
            <input class="input" id="cbe-tags" placeholder="留空则不修改；多个用逗号分隔">
          </div>
          <div class="field">
            <label class="field__label" for="cbe-wecom">企业微信会话 / 授权人</label>
            <input class="input" id="cbe-wecom" placeholder="留空则不修改">
          </div>
          <div class="field">
            <label class="field__label" for="cbe-email">邮箱</label>
            <input class="input" id="cbe-email" placeholder="留空则不修改">
          </div>
          <div class="field" style="grid-column:1/-1">
            <label class="field__label" for="cbe-phone">手机号</label>
            <input class="input" id="cbe-phone" placeholder="留空则不修改">
          </div>
        </div>`,
      foot: `
        <button class="btn" data-act="no">取消</button>
        <button class="btn btn--primary" data-act="yes">应用修改</button>`
    });
    const q = selector => m.el.querySelector(selector);
    q('[data-act="no"]').addEventListener('click', () => m.close());
    q('[data-act="yes"]').addEventListener('click', () => {
      const patch = {};
      if (q('#cbe-title').value.trim()) patch.title = q('#cbe-title').value.trim();
      if (q('#cbe-years').value !== '') patch.years = Number(q('#cbe-years').value) || 0;
      if (q('#cbe-tags').value.trim()) patch.tags = q('#cbe-tags').value.trim();
      if (q('#cbe-wecom').value.trim()) patch.wecomChat = q('#cbe-wecom').value.trim();
      if (q('#cbe-email').value.trim()) patch.email = q('#cbe-email').value.trim();
      if (q('#cbe-phone').value.trim()) patch.phone = q('#cbe-phone').value.trim();
      if (!Object.keys(patch).length) { toast('未填写任何要修改的字段', 'warn'); return; }
      const result = ST.batchUpdateCounselors(ids, patch);
      if (!result.ok) { toast(result.message || '保存失败', 'danger'); return; }
      m.close();
      toast(`已批量更新 ${result.changed} 项`, 'ok');
      render();
    });
  }

  function openDetail(id) {
    const a = ST.state.appointments.find(x => x.id === id);
    if (!a) return;
    const room = ST.room(a.roomId);
    const c = ST.counselor(a.counselorId);
    const record = ST.state.records.find(r => r.apptId === a.id);
    const ev = ST.state.evaluations.find(e => e.apptId === a.id);

    const row = (k, v) => `<dt>${esc(k)}</dt><dd>${v}</dd>`;

    const m = UI.modal({
      title: a.name,
      sub: `${a.date} ${a.slot}–${a.endSlot || ''} · ${room.name}`,
      size: 'lg',
      body: `
        <div class="row row--wrap" style="gap:7px;margin-bottom:16px">
          ${UI.statusBadge(a.status)}
          ${a.crisis ? UI.crisisBadge(a.crisis) : ''}
          ${a.isMinor ? '<span class="badge badge--accent">未成年人</span>' : ''}
          ${a.bookingType === 'proxy' ? '<span class="badge badge--info">代预约</span>' : ''}
          ${a.bookingType === 'walkin' ? '<span class="badge badge--muted">现场补录</span>' : ''}
          ${a.lateCancel ? '<span class="badge badge--danger">未提前取消</span>' : ''}
        </div>

        <dl class="detail-grid">
          ${row('预约编号', `<span class="mono">${esc(a.id)}</span>`)}
          ${row('性别 / 年龄', `${esc(a.gender)} · ${a.age} 岁`)}
          ${row('手机号', `<span class="mono">${U.maskPhone(a.phone)}</span>`)}
          ${row('证件类型', esc({ idcard: '居民身份证', hkmo: '港澳来往内地通行证', tw: '台湾来往大陆通行证', passport: '护照' }[a.idType] || '—'))}
          ${row('证件号码', `<span class="mono">${U.maskId(a.idNo)}</span>`)}
          ${row('获取途径', esc(a.source || '—'))}
          ${row('咨询类型', esc(a.serviceType || '—'))}
          ${row('咨询师', c ? esc(c.name) : '未分配')}
          ${row('提交时间', esc(a.createdAt || '—'))}
          ${row('打卡', a.checkedIn
            ? `${esc(a.checkinAt || '')} · ${a.checkinMethod === 'scan' ? '扫码定位' : '后台确认'}`
            : '未打卡')}
          ${a.checkinCoords ? row('定位坐标', `<span class="mono tiny">${a.checkinCoords.lat.toFixed(5)}, ${a.checkinCoords.lng.toFixed(5)}</span>`) : ''}
        </dl>

        ${a.guardian ? `<div class="detail-block">
          <div class="detail-block__t">监护人信息</div>
          <p>${esc(a.guardian.name || '')} · ${esc(a.guardian.relation || '')} · <span class="mono">${U.maskPhone(a.guardian.phone)}</span></p>
        </div>` : ''}

        <div class="detail-block">
          <div class="detail-block__t">问题描述</div>
          <p>${esc(a.problem || '—')}</p>
        </div>

        ${record ? `<div class="detail-block">
          <div class="detail-block__t">陪伴记录 · ${UI.crisisBadge(record.crisis)}</div>
          <p>${esc(record.content)}</p>
          <p class="t2xs muted" style="margin-top:6px">${esc(record.createdAt || '')}</p>
        </div>` : ''}

        ${ev ? `<div class="detail-block">
          <div class="detail-block__t">服务评价</div>
          <div class="row" style="gap:8px;margin-bottom:6px">${UI.starsHtml(ev.rating, 13)}
            <span class="tiny muted">${esc(ev.createdAt || '')}</span></div>
          ${ev.tags && ev.tags.length ? `<div class="row row--wrap" style="gap:5px;margin-bottom:6px">
            ${ev.tags.map(t => `<span class="badge badge--brand badge--plain">${esc(t)}</span>`).join('')}</div>` : ''}
          <p>${esc(ev.content || '未填写文字评价')}</p>
        </div>` : ''}

        ${a.signature ? `<div class="detail-block">
          <div class="detail-block__t">手写签名</div>
          <img class="sig-img" src="${a.signature}" alt="来访者手写签名">
        </div>` : ''}`,
      foot: `
        <button class="btn" data-nav="close">关闭</button>
        ${S.role === 'admin' ? `
          <button class="btn" data-nav="edit">编辑预约</button>
          ${a.checkedIn
            ? `<button class="btn" data-nav="revoke">撤回到场</button>`
            : `<button class="btn" data-nav="arrive">确认到场</button>`}
        ` : ''}
        ${a.status !== 'cancelled' ? `<button class="btn btn--danger" data-nav="cancel">取消预约</button>` : ''}
        <button class="btn btn--primary" data-nav="export">导出该条</button>`
    });

    const layer = m.el;
    layer.querySelector('[data-nav="close"]').addEventListener('click', () => m.close());
    layer.querySelector('[data-nav="export"]').addEventListener('click', () => exportAppointments([a], a.name + '-预约'));
    const editBtn = layer.querySelector('[data-nav="edit"]');
    if (editBtn) {
      editBtn.addEventListener('click', () => { m.close(); openAppointmentEditor(a.id); });
    }
    const arriveBtn = layer.querySelector('[data-nav="arrive"]');
    if (arriveBtn) {
      arriveBtn.addEventListener('click', () => {
        ST.setArrival(a.id, true, true);
        m.close();
        toast(`${a.name} 已记为到场`, 'ok');
        render();
      });
    }
    const revokeBtn = layer.querySelector('[data-nav="revoke"]');
    if (revokeBtn) {
      revokeBtn.addEventListener('click', () => {
        ST.setArrival(a.id, false, true);
        m.close();
        toast('已撤回到场记录', 'warn');
        render();
      });
    }
    const cancelBtn = layer.querySelector('[data-nav="cancel"]');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        ST.cancelAppointment(a.id);
        m.close();
        toast('已取消该预约', 'warn');
        render();
      });
    }
  }

  function openCrisis(id) {
    const a = ST.state.appointments.find(x => x.id === id);
    if (!a) return;

    const opts = [
      { k: 'low', label: '低危', desc: '情绪稳定，无自伤他伤风险', cls: 'ok' },
      { k: 'mid', label: '中危', desc: '存在明显情绪困扰，需持续关注', cls: 'warn' },
      { k: 'high', label: '高危', desc: '存在自伤/他伤意念，需即时介入', cls: 'danger' }
    ];

    const m = UI.modal({
      title: '危机分级',
      sub: `${a.name} · ${a.date} ${a.slot}`,
      size: 'sm',
      body: `
        <div class="choice-grid" style="grid-template-columns:1fr">
          ${opts.map(o => `<label class="choice">
            <input type="radio" name="crisis" value="${o.k}" ${a.crisis === o.k ? 'checked' : ''}>
            <span class="choice__title">${o.label}
              ${o.k === 'high' ? '<span class="badge badge--danger badge--plain">触发预警</span>' : ''}</span>
            <span class="choice__desc">${o.desc}</span>
          </label>`).join('')}
        </div>
        <p class="tiny muted" style="margin-top:12px;line-height:1.65">
          标记为「高危」后将即时通知值班管理员，请确保已与来访者完成风险评估。
        </p>`,
      foot: `<button class="btn" data-act="no">取消</button>
             <button class="btn btn--primary" data-act="yes">保存分级</button>`
    });

    m.el.querySelector('[data-act="no"]').addEventListener('click', () => m.close());
    m.el.querySelector('[data-act="yes"]').addEventListener('click', () => {
      const picked = m.el.querySelector('input[name="crisis"]:checked');
      if (!picked) { toast('请选择一个等级', 'danger'); return; }
      ST.setCrisis(a.id, picked.value);
      m.close();
      toast(picked.value === 'high' ? '已标记高危，管理员已收到预警' : '危机分级已更新', picked.value === 'high' ? 'warn' : 'ok');
      render();
    });
  }

  function openRecord(id) {
    const a = ST.state.appointments.find(x => x.id === id);
    if (!a) return;
    const exist = ST.state.records.find(r => r.apptId === a.id);
    const tip = ST.state.docs.recordTip.html;

    const m = UI.modal({
      title: '陪伴记录',
      sub: `${a.name} · ${a.date} ${a.slot}`,
      size: 'lg',
      body: `
        <div class="notice-block notice-block--brand" style="margin:0 0 14px">
          ${icon('info', 15)}<div>${tip}</div>
        </div>
        <div class="field">
          <label class="field__label" for="rec-text">记录内容</label>
          <textarea class="textarea" id="rec-text" style="min-height:170px"
            placeholder="主诉 / 咨询过程 / 风险评估 / 后续建议">${esc(exist ? exist.content : '')}</textarea>
        </div>
        <div class="field" style="margin-top:14px">
          <span class="field__label">危机等级</span>
          <div class="choice-grid">
            ${[['low', '低危'], ['mid', '中危'], ['high', '高危']].map(([k, l]) => `
              <label class="choice" style="flex-direction:row;align-items:center;gap:7px">
                <input type="radio" name="r-crisis" value="${k}"
                  ${(exist ? exist.crisis : a.crisis || 'low') === k ? 'checked' : ''}>
                <span class="choice__title" style="font-size:var(--t-sm)">${l}</span>
              </label>`).join('')}
          </div>
        </div>`,
      foot: `<button class="btn" data-act="no">取消</button>
             <button class="btn btn--primary" data-act="yes">保存记录</button>`
    });

    m.el.querySelector('[data-act="no"]').addEventListener('click', () => m.close());
    m.el.querySelector('[data-act="yes"]').addEventListener('click', () => {
      const text = m.el.querySelector('#rec-text').value.trim();
      const crisis = m.el.querySelector('input[name="r-crisis"]:checked').value;
      if (text.length < 10) { toast('记录内容至少 10 个字', 'danger'); return; }
      ST.saveRecord(a.id, text, crisis);
      m.close();
      toast('陪伴记录已保存', 'ok');
      render();
    });
  }

  function openBlacklistAdd() {
    const m = UI.modal({
      title: '手动纳入黑名单',
      sub: '按证件号约束，期内不可预约',
      body: `
        <div class="col" style="gap:13px">
          <div class="field">
            <label class="field__label" for="bl-name">姓名</label>
            <input class="input" id="bl-name" placeholder="来访者姓名">
          </div>
          <div class="field">
            <label class="field__label" for="bl-idno">证件号 <span class="field__req">*</span></label>
            <input class="input" id="bl-idno" placeholder="身份证 / 港澳台证件号">
          </div>
          <div class="field">
            <label class="field__label" for="bl-phone">手机号</label>
            <input class="input" id="bl-phone" inputmode="numeric" maxlength="11">
          </div>
          <div class="field">
            <label class="field__label" for="bl-months">约束时长（月）</label>
            <input class="input" id="bl-months" type="number" min="1" max="24" value="3">
          </div>
          <div class="field">
            <label class="field__label" for="bl-reason">原因</label>
            <input class="input" id="bl-reason" value="管理员手动纳入" placeholder="如：多次爽约且沟通无果">
          </div>
        </div>`,
      foot: `<button class="btn" data-act="no">取消</button>
             <button class="btn btn--danger" data-act="yes">确认纳入</button>`
    });

    m.el.querySelector('[data-act="no"]').addEventListener('click', () => m.close());
    m.el.querySelector('[data-act="yes"]').addEventListener('click', () => {
      const idNo = m.el.querySelector('#bl-idno').value.trim();
      if (idNo.length < 6) { toast('请填写有效证件号', 'danger'); return; }
      ST.addBlacklist({
        name: m.el.querySelector('#bl-name').value.trim(),
        idNo,
        phone: m.el.querySelector('#bl-phone').value.trim(),
        months: Number(m.el.querySelector('#bl-months').value) || 3,
        reason: m.el.querySelector('#bl-reason').value.trim()
      });
      m.close();
      toast('已纳入黑名单', 'ok');
      render();
    });
  }

  function openBlockedAdd() {
    const m = UI.modal({
      title: '添加屏蔽时段',
      size: 'sm',
      sub: '区间内不生成可约时段',
      body: `<div class="row" style="gap:12px">
        <div class="field" style="flex:1">
          <label class="field__label" for="bk-s">开始</label>
          <input class="input" id="bk-s" type="time" value="12:00">
        </div>
        <div class="field" style="flex:1">
          <label class="field__label" for="bk-e">结束</label>
          <input class="input" id="bk-e" type="time" value="13:00">
        </div>
      </div>`,
      foot: `<button class="btn" data-act="no">取消</button>
             <button class="btn btn--primary" data-act="yes">添加</button>`
    });

    m.el.querySelector('[data-act="no"]').addEventListener('click', () => m.close());
    m.el.querySelector('[data-act="yes"]').addEventListener('click', () => {
      const s = m.el.querySelector('#bk-s').value;
      const e = m.el.querySelector('#bk-e').value;
      if (!s || !e || U.toMin(e) <= U.toMin(s)) { toast('结束时间需晚于开始时间', 'danger'); return; }
      const blocked = ST.state.config.blocked.concat([{ start: s, end: e }]);
      ST.setConfig({ blocked });
      m.close();
      toast('已添加屏蔽时段', 'ok');
      render();
    });
  }

  function openShiftRequest(date) {
    const mySchedules = ST.state.schedules
      .filter(s => s.counselorId === 'c1' && U.dayDiff(s.date) >= 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    const m = UI.modal({
      title: '发起换班申请',
      size: 'sm',
      sub: '提交后由管理员审批',
      body: `
        <div class="col" style="gap:13px">
          <div class="field">
            <label class="field__label" for="sf-from">原排班</label>
            <select class="select" id="sf-from">
              ${mySchedules.map(s => `<option value="${s.date}" ${date === s.date ? 'selected' : ''}>
                ${s.date} ${U.weekCN(U.parse(s.date))} · ${s.shift === 'morning' ? '上午' : '下午'}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="sf-to">希望换到</label>
            <input class="input" id="sf-to" type="date" value="${U.key(U.addDays(U.today(), 7))}">
          </div>
          <div class="field">
            <label class="field__label" for="sf-reason">换班原因</label>
            <textarea class="textarea" id="sf-reason" placeholder="如：临时有培训安排"></textarea>
          </div>
        </div>`,
      foot: `<button class="btn" data-act="no">取消</button>
             <button class="btn btn--primary" data-act="yes">提交申请</button>`
    });

    m.el.querySelector('[data-act="no"]').addEventListener('click', () => m.close());
    m.el.querySelector('[data-act="yes"]').addEventListener('click', () => {
      ST.state.shiftRequests = ST.state.shiftRequests || [];
      ST.state.shiftRequests.unshift({
        id: U.uid('sr'),
        counselorId: 'c1',
        fromDate: m.el.querySelector('#sf-from').value,
        toDate: m.el.querySelector('#sf-to').value,
        reason: m.el.querySelector('#sf-reason').value.trim(),
        status: 'pending',
        at: U.key(U.today())
      });
      ST.persist();
      m.close();
      toast('换班申请已提交，等待管理员审批', 'ok');
      render();
    });
  }

  /** 停诊 / 恢复（带二次确认） */
  async function setScheduleStatus(id, status, label) {
    const ok = await UI.confirm({
      title: label + '时段',
      message: status === 'stopped'
        ? '停诊后手机端将不再展示该可约时段，已预约的来访不受影响。确认停诊？'
        : '恢复后该时段将重新出现在手机端预约日历中。确认恢复？',
      danger: status === 'stopped',
      confirmText: label
    });
    if (!ok) return;
    const res = ST.setScheduleStatus(id, status);
    toast(res.message, res.code === 0 ? 'ok' : 'danger');
    render();
  }

  /** 发布可约时段弹窗（参照心理咨询预约系统排班工作台） */
  function openSchedulePublish(prefill) {
    const d = Object.assign({
      counselorId: window.AX.COUNSELORS[0].id,
      date: S.scheduleDate || U.key(U.today()),
      startTime: '09:00',
      endTime: '09:50',
      serviceType: window.AX.SERVICE_TYPES[0],
      capacity: 1,
      repeatDays: 1
    }, prefill || {});

    const st = ST.slotList();
    const startOpts = st.map(s => `<option value="${s.start}" ${s.start === d.startTime ? 'selected' : ''}>${s.start}</option>`).join('');
    const endOpts = st.map(s => `<option value="${s.end}" ${s.end === d.endTime ? 'selected' : ''}>${s.end}</option>`).join('');

    const m = UI.modal({
      title: '发布可约时段',
      sub: '发布后手机端立即可见；周期排班按「天数」一次生成多日时段',
      size: 'lg',
      body: `
        <div class="sched-form">
          <div class="field">
            <label class="field__label" for="pb-csl">咨询师</label>
            <select class="select" id="pb-csl">
              ${window.AX.COUNSELORS.map(c => `<option value="${c.id}" ${c.id === d.counselorId ? 'selected' : ''}>${esc(c.name)} · ${esc(c.title)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="pb-date">日期</label>
            <input class="input" type="date" id="pb-date" value="${d.date}">
          </div>
          <div class="field">
            <label class="field__label" for="pb-start">开始时间</label>
            <select class="select" id="pb-start">${startOpts}</select>
          </div>
          <div class="field">
            <label class="field__label" for="pb-end">结束时间</label>
            <select class="select" id="pb-end">${endOpts}</select>
          </div>
          <div class="field">
            <label class="field__label" for="pb-svc">服务类型</label>
            <select class="select" id="pb-svc">
              ${window.AX.SERVICE_TYPES.map(s => `<option ${s === d.serviceType ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="pb-cap">容量（上限 ${ST.state.config.maxScheduleCapacity || 3}）</label>
            <input class="input" type="number" id="pb-cap" min="1" max="${ST.state.config.maxScheduleCapacity || 3}" value="${d.capacity}">
          </div>
          <div class="field">
            <label class="field__label" for="pb-repeat">周期排班天数</label>
            <input class="input" type="number" id="pb-repeat" min="1" max="14" value="${d.repeatDays}">
            <span class="field__hint">1 表示仅发布当天</span>
          </div>
        </div>
        <div id="pb-hint" class="sched-conflict-hint" hidden></div>`,
      foot: `<button class="btn" data-act="no">取消</button>
             <button class="btn" data-act="preview">冲突预检</button>
             <button class="btn btn--primary" data-act="yes">确认发布</button>`
    });

    const read = () => ({
      counselorId: m.el.querySelector('#pb-csl').value,
      date: m.el.querySelector('#pb-date').value,
      startTime: m.el.querySelector('#pb-start').value,
      endTime: m.el.querySelector('#pb-end').value,
      serviceType: m.el.querySelector('#pb-svc').value,
      capacity: Number(m.el.querySelector('#pb-cap').value) || 1,
      repeatDays: Number(m.el.querySelector('#pb-repeat').value) || 1
    });
    const showHint = hint => {
      const box = m.el.querySelector('#pb-hint');
      if (!hint.conflict) {
        box.hidden = false;
        box.className = 'sched-conflict-hint is-ok';
        box.textContent = '✓ 预检通过：当前时段无冲突，可以发布。';
      } else {
        box.hidden = false;
        box.className = 'sched-conflict-hint is-bad';
        box.textContent = '⚠ ' + hint.reason;
      }
    };

    m.el.querySelector('[data-act="no"]').addEventListener('click', () => m.close());
    m.el.querySelector('[data-act="preview"]').addEventListener('click', () => {
      showHint(ST.previewScheduleConflict(read()));
    });
    m.el.querySelector('[data-act="yes"]').addEventListener('click', () => {
      const input = read();
      const pre = ST.previewScheduleConflict(input);
      if (pre.conflict) { showHint(pre); return; }
      const res = ST.publishSchedule(input);
      toast(res.message, res.code === 0 ? 'ok' : 'danger');
      if (res.code === 0) { m.close(); S.scheduleDate = input.date; render(); }
    });
  }

  function openScheduleImport() {
    const m = UI.modal({
      title: '导入排班',
      sub: '新格式：咨询师,日期,开始时间,结束时间　兼容旧格式：咨询师,日期,班次（morning / afternoon）',
      size: 'lg',
      body: `
        <div class="field">
          <label class="field__label" for="imp-csv">粘贴排班内容</label>
          <textarea class="textarea mono" id="imp-csv" style="min-height:180px;font-size:12px"
            placeholder="陈静,2026-12-01,09:00,09:50&#10;林川,2026-12-01,10:00,10:50&#10;苏眠,2026-12-02,morning"></textarea>
          <span class="field__hint">同名咨询师自动匹配；同一咨询师同一天同一开始时间将被覆盖。</span>
        </div>`,
      foot: `<button class="btn" data-act="no">取消</button>
             <button class="btn btn--primary" data-act="yes">${icon('upload', 14)} 开始导入</button>`
    });

    m.el.querySelector('[data-act="no"]').addEventListener('click', () => m.close());
    m.el.querySelector('[data-act="yes"]').addEventListener('click', () => {
      const raw = m.el.querySelector('#imp-csv').value.trim();
      if (!raw) { toast('请粘贴排班内容', 'danger'); return; }

      let okCount = 0;
      let skip = 0;

      raw.split(/\r?\n/).forEach(line => {
        const parts = line.split(',').map(s => (s || '').trim());
        const [name, date, a, b] = parts;
        if (!name || !date) { skip++; return; }
        const c = window.AX.COUNSELORS.find(x => x.name === name);
        if (!c || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { skip++; return; }

        let startTime, endTime;
        if (/^\d{2}:\d{2}$/.test(a) && /^\d{2}:\d{2}$/.test(b)) {
          startTime = a; endTime = b;
        } else if (['morning', 'afternoon'].includes(a)) {
          startTime = a === 'morning' ? '09:00' : '19:00';
          endTime = a === 'morning' ? '09:50' : '19:50';
        } else { skip++; return; }

        const idx = ST.state.schedules.findIndex(s =>
          s.counselorId === c.id && s.date === date && s.startTime === startTime);
        const rec = {
          id: idx >= 0 ? ST.state.schedules[idx].id : U.uid('sc'),
          counselorId: c.id,
          date,
          shift: U.toMin(startTime) < 13 * 60 ? 'morning' : 'afternoon',
          startTime,
          endTime,
          serviceType: window.AX.SERVICE_TYPES[0],
          capacity: 1,
          status: 'open'
        };
        if (idx >= 0) ST.state.schedules[idx] = rec;
        else ST.state.schedules.push(rec);
        okCount++;
      });

      ST.persist();
      m.close();
      toast(`导入完成：成功 ${okCount} 条，跳过 ${skip} 条`, okCount ? 'ok' : 'warn');
      render();
    });
  }

  /* ---------------------------------------------------------
     配置保存
     --------------------------------------------------------- */

  function saveConfig() {
    const patch = {};
    bodyEl.querySelectorAll('[data-cfg]').forEach(input => {
      const key = input.dataset.cfg;
      const v = input.type === 'checkbox' ? input.checked : input.type === 'number' ? Number(input.value) : input.value;
      patch[key] = v;
    });

    if (patch.openTime && patch.closeTime && U.toMin(patch.closeTime) <= U.toMin(patch.openTime)) {
      toast('关闭时间需晚于开放时间', 'danger');
      return;
    }
    ST.setConfig(patch);
    toast('已保存，来访者端即时生效', 'ok');
    render();
  }

  async function saveSiteConfig() {
    const config = {
      siteName: document.getElementById('site-name').value.trim(),
      logo: document.getElementById('site-logo').value.trim(),
      logoImage: document.getElementById('site-logo-image').value.trim(),
      userPort: Number(document.getElementById('site-user-port').value),
      adminPort: Number(document.getElementById('site-admin-port').value),
    };
    if (!config.siteName) { toast('网站名称不能为空', 'danger'); return; }
    if (!Number.isInteger(config.userPort) || config.userPort < 1 || config.userPort > 65535) {
      toast('用户端端口不合法', 'danger'); return;
    }
    if (!Number.isInteger(config.adminPort) || config.adminPort < 1 || config.adminPort > 65535) {
      toast('管理端端口不合法', 'danger'); return;
    }
    if (config.userPort === config.adminPort) {
      toast('用户端和管理端不能使用同一个端口', 'danger'); return;
    }
    try {
      const token = localStorage.getItem('anxin.token') || '';
      const res = await fetch('/api/site-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) { toast(data.message || '站点设置保存失败', 'danger'); return; }
      if (window.AX_SITE && window.AX_SITE.apply) window.AX_SITE.apply(data);
      toast('站点设置已保存并热生效', 'ok');
      render();
      if (Number(location.port || 80) !== data.config.adminPort) {
        setTimeout(() => {
          location.replace(location.protocol + '//' + location.hostname + ':' + data.config.adminPort + '/admin');
        }, 800);
      }
    } catch (error) {
      toast('站点设置保存失败：' + (error && error.message ? error.message : '网络异常'), 'danger');
    }
  }

  function notifyHeaders() {
    return {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + (localStorage.getItem('anxin.token') || ''),
    };
  }

  function splitList(value) {
    return String(value || '').split(/[、,，;；\s]+/).map(x => x.trim()).filter(Boolean);
  }

  function enabledNotifyChannels() {
    const channels = [];
    if (document.getElementById('notify-wecom') && document.getElementById('notify-wecom').checked) channels.push('wecom');
    if (document.getElementById('notify-email') && document.getElementById('notify-email').checked) channels.push('email');
    if (document.getElementById('notify-sms') && document.getElementById('notify-sms').checked) channels.push('sms');
    return channels;
  }

  function collectNotifyConfig() {
    const g = id => (document.getElementById(id) || {}).value || '';
    // 值班人员联系方式以咨询师档案为唯一数据源，同步镜像到配置的 staff 供旧逻辑兼容
    const staff = {};
    window.AX.COUNSELORS.forEach(c => {
      staff[c.id] = { name: c.name, wecomChat: c.wecomChat || '', email: c.email || '', phone: c.phone || '' };
    });
    const smsProvider = g('notify-sms-provider') || 'custom';
    return {
      wecom: {
        enabled: !!document.getElementById('notify-wecom').checked,
        targets: splitList(g('notify-wecom-targets')),
        server: {
          mode: g('notify-wecom-mode') || 'connector',
          corpId: g('wecom-corp-id').trim(),
          agentId: g('wecom-agent-id').trim(),
          secret: g('wecom-secret').trim(),
          apiBase: g('wecom-api-base').trim() || 'https://qyapi.weixin.qq.com',
        },
      },
      email: {
        enabled: !!document.getElementById('notify-email').checked,
        recipients: splitList(g('notify-email-recipients')),
        server: {
          mode: g('notify-email-mode') || 'connector',
          host: g('smtp-host').trim(),
          port: Number(g('smtp-port')) || 465,
          secure: g('smtp-secure') !== '0',
          user: g('smtp-user').trim(),
          password: g('smtp-password').trim(),
          from: g('smtp-from').trim(),
        },
      },
      sms: {
        enabled: !!document.getElementById('notify-sms').checked,
        endpoint: g('notify-sms-endpoint').trim(),
        method: g('notify-sms-method') || 'GET',
        phoneParam: g('notify-sms-phone-param').trim() || 'phone',
        messageParam: g('notify-sms-message-param').trim() || 'message',
        server: {
          provider: smsProvider,
          endpoint: g('notify-sms-endpoint').trim() || g('sms-app-id').trim(),
          method: g('notify-sms-method') || 'GET',
          accessKey: g('sms-access-key').trim(),
          secret: g('sms-secret').trim(),
          signName: g('sms-sign-name').trim(),
          templateId: g('sms-template-id').trim(),
          headers: g('notify-sms-headers').trim(),
          phoneParam: g('notify-sms-phone-param').trim() || 'phone',
          messageParam: g('notify-sms-message-param').trim() || 'message',
        },
      },
      staff,
      template: g('notify-template'),
    };
  }

  function notifyResultText(result) {
    const labels = { wecom: '企业微信', email: '邮箱', sms: '短信' };
    const parts = Object.entries(result.results || {}).map(([key, item]) => {
      const sent = (item.sent || []).length;
      const failed = (item.failed || []).length;
      const reason = item.message ? `（${item.message}）` : '';
      return `${labels[key] || key} 成功 ${sent}、失败 ${failed}${reason}`;
    });
    return parts.join('；') || '没有渠道实际发送';
  }

  async function loadNotifyConfig() {
    try {
      const res = await fetch('/api/notify-config', { headers: notifyHeaders() });
      const data = await res.json();
      if (res.ok && data.ok && data.config) {
        S.notifyConfig = data.config;
        if (S.page === 'config') render();
      }
    } catch (error) {
      console.warn('[anxin] 通知配置加载失败', error);
    }
  }

  async function saveNotifyConfig() {
    try {
      const res = await fetch('/api/notify-config', {
        method: 'PUT',
        headers: notifyHeaders(),
        body: JSON.stringify(collectNotifyConfig()),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) { toast(data.message || '通知设置保存失败', 'danger'); return; }
      S.notifyConfig = data.config;
      toast('通知设置已保存', 'ok');
      render();
    } catch (error) {
      toast('通知设置保存失败：' + (error && error.message ? error.message : '网络异常'), 'danger');
    }
  }

  async function testNotifyChannels() {
    const channels = enabledNotifyChannels();
    if (!channels.length) { toast('请先启用至少一个通知渠道', 'danger'); return; }
    try {
      const res = await fetch('/api/notify/test', {
        method: 'POST',
        headers: notifyHeaders(),
        body: JSON.stringify({ channels }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) { toast(data.message || '测试发送失败', 'danger'); return; }
      toast('测试结果：' + notifyResultText(data.result || {}), data.result.ok ? 'ok' : 'warn');
    } catch (error) {
      toast('测试发送失败：' + (error && error.message ? error.message : '网络异常'), 'danger');
    }
  }

  function openDutyNotify() {
    const date = S.scheduleDate || U.key(U.today());
    const rows = ST.schedulesOf(date).filter(r => r.status !== 'stopped' && r.counselorId);
    const ids = [...new Set(rows.map(r => r.counselorId))];
    const cfg = S.notifyConfig || {};
    // 咨询师即值班人员，联系方式直接取自咨询师档案
    const recipients = ids.map(id => {
      const c = ST.counselor(id) || {};
      return {
        id,
        name: c.name || id,
        wecomChat: c.wecomChat || '',
        email: c.email || '',
        phone: c.phone || '',
      };
    });
    const m = UI.modal({
      title: '通知值班人员',
      sub: `${date} 共 ${recipients.length} 位值班人员`,
      size: 'lg',
      body: `
        <div class="cfg-grid" style="gap:13px">
          <div class="field">
            <label class="field__label" for="dn-date">通知日期</label>
            <input class="input" id="dn-date" type="date" value="${esc(date)}">
          </div>
          <div class="field">
            <label class="field__label" for="dn-shift">班次说明</label>
            <input class="input" id="dn-shift" value="当日值班" placeholder="如：上午班 / 全天">
          </div>
          <div class="field" style="grid-column:1/-1">
            <label class="field__label">通知渠道</label>
            <div class="row row--wrap" style="gap:12px">
              <label><input type="checkbox" id="dn-wecom" ${(cfg.wecom || {}).enabled ? 'checked' : ''}> 企业微信应用</label>
              <label><input type="checkbox" id="dn-email" ${(cfg.email || {}).enabled ? 'checked' : ''}> 邮箱</label>
              <label><input type="checkbox" id="dn-sms" ${(cfg.sms || {}).enabled ? 'checked' : ''}> 短信</label>
            </div>
          </div>
          <div class="field" style="grid-column:1/-1">
            <label class="field__label" for="dn-message">补充消息</label>
            <textarea class="textarea" id="dn-message" rows="3" placeholder="如：请提前 15 分钟到岗，带好转介记录">${esc(date)} 值班请注意准时到岗，如需调班请联系管理员。</textarea>
          </div>
          <div class="field" style="grid-column:1/-1">
            <label class="field__label">值班人员</label>
            <div class="notice-block notice-block--brand" style="margin:0">${recipients.length
              ? recipients.map(r => `<div>${esc(r.name)}：企微 ${esc(r.wecomChat || '未配置')} · 邮箱 ${esc(r.email || '未配置')} · 手机 ${esc(r.phone || '未配置')}</div>`).join('')
              : '<div>当日暂无排班人员</div>'}</div>
          </div>
        </div>`,
      foot: `
        <button class="btn" data-act="no">取消</button>
        <button class="btn btn--primary" data-act="yes">${icon('send', 15)} 发送通知</button>`
    });
    const q = selector => m.el.querySelector(selector);
    q('[data-act="no"]').addEventListener('click', () => m.close());
    q('[data-act="yes"]').addEventListener('click', async () => {
      const channels = [];
      if (q('#dn-wecom').checked) channels.push('wecom');
      if (q('#dn-email').checked) channels.push('email');
      if (q('#dn-sms').checked) channels.push('sms');
      if (!channels.length) { toast('请至少选择一个通知渠道', 'danger'); return; }
      const payload = {
        date: q('#dn-date').value,
        shift: q('#dn-shift').value.trim(),
        message: q('#dn-message').value.trim(),
        channels,
      };
      try {
        const res = await fetch('/api/notify/schedule', {
          method: 'POST',
          headers: notifyHeaders(),
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) { toast(data.message || '通知发送失败', 'danger'); return; }
        m.close();
        toast(`通知已处理：${notifyResultText(data.result || {})}`, data.result.ok ? 'ok' : 'warn');
      } catch (error) {
        toast('通知发送失败：' + (error && error.message ? error.message : '网络异常'), 'danger');
      }
    });
  }

  /* ---------------------------------------------------------
     导出
     --------------------------------------------------------- */

  function exportAppointments(list, label) {
    const rows = [
      ['预约编号', '日期', '时段', '结束', '咨询室', '来访者', '性别', '年龄', '手机号', '证件类型', '证件号',
        '预约类型', '获取途径', '咨询类型', '咨询师', '状态', '危机等级', '打卡时间', '打卡方式', '提交时间', '问题描述']
    ];

    list.forEach(a => {
      rows.push([
        a.id, a.date, a.slot, a.endSlot || '', ST.room(a.roomId).name,
        a.name, a.gender, a.age, a.phone,
        { idcard: '身份证', hkmo: '港澳通行证', tw: '台湾通行证', passport: '护照' }[a.idType] || '',
        a.idNo,
        { self: '本人', proxy: '代预约', minor: '未成年人', walkin: '现场补录' }[a.bookingType] || '',
        a.source || '', a.serviceType || '',
        (ST.counselor(a.counselorId) || {}).name || '未分配',
        (window.AX.STATUS[a.status] || {}).label || a.status,
        (window.AX.CRISIS[a.crisis] || {}).label || '未评估',
        a.checkinAt || '', a.checkinMethod === 'scan' ? '扫码' : a.checkinMethod === 'manual' ? '后台确认' : '',
        a.createdAt || '', (a.problem || '').replace(/[\r\n]+/g, ' ')
      ]);
    });

    U.csv(rows, `安心驿站_${label}_${U.key(U.today())}.csv`);
    toast(`已导出 ${list.length} 条记录`, 'ok');
  }

  function genReport(type) {
    const s = ST.stats();
    const label = { week: '周报', month: '月报', year: '年报' }[type];
    const now = new Date();

    const text = [
      `安心驿站心理咨询服务${label}`,
      `生成时间：${U.key(now)} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      '='.repeat(46),
      '',
      '【核心指标】',
      `  预约总量：${s.total} 单`,
      `  已确认：${s.confirmed} 单`,
      `  到访率：${s.arrivalRate}%`,
      `  爽约次数：${s.noshow} 次（爽约率 ${s.noshowRate}%）`,
      `  高危个案：${s.crisis} 例 / 中危 ${s.crisisMid} 例`,
      `  黑名单生效中：${s.blacklistActive} 人`,
      '',
      '【近 7 日预约】',
      ...s.last7.map(d => `  ${d.date}  ${d.count} 单（到访 ${d.done}）`),
      '',
      '【咨询师工作量】',
      ...s.byCounselor.map(c =>
        `  ${c.name}：预约 ${c.total} 单 / 完成 ${c.done} 次 / 时长 ${c.hours} 小时 / 平均 ${c.avg} 分 / 好评率 ${c.goodRate}%`),
      '',
      '【来访者画像】',
      `  性别：${Object.entries(s.gender).map(([k, v]) => `${k} ${v}`).join('，')}`,
      `  年龄：${s.ageBuckets.map(b => `${b.label} ${b.count}`).join('，')}`,
      '',
      '【服务评价】',
      `  评价总数：${s.evals.count} 条`,
      `  平均评分：${s.evals.avg} 分`,
      `  好评率：${s.evals.goodRate}%`,
      '',
      '─'.repeat(46),
      '本报告由安心驿站预约系统自动生成，数据来源为系统内预约与评价记录。'
    ].join('\n');

    U.download(`安心驿站_${label}_${U.key(now)}.txt`, text);
    toast(`${label}已生成并下载`, 'ok');
  }

  function saveWalkIn() {
    const g = id => document.getElementById(id).value.trim();
    const name = g('w-name');
    if (!name) { toast('请填写姓名', 'danger'); return; }
    const phone = g('w-phone');
    if (phone && !/^1[3-9]\d{9}$/.test(phone)) { toast('手机号格式不正确', 'danger'); return; }

    ST.addWalkIn({
      name,
      gender: g('w-gender'),
      age: g('w-age'),
      phone: phone || '—',
      idNo: g('w-idno') || U.uid('walkin'),
      roomId: g('w-room'),
      slot: g('w-slot'),
      counselorId: g('w-counselor') || null,
      problem: g('w-problem'),
      date: U.key(U.today())
    });

    toast(`${name} 已补录并记为到场`, 'ok');
    render();
  }

  /* ---------------------------------------------------------
     启动
     --------------------------------------------------------- */

  loadNotifyConfig();
  render();

  window.__admin = { S, render };

})();
