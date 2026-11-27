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
    pageNo: 1,
    pageSize: 10,
    scheduleWeekOffset: 0,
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
        <span class="sidebar__glyph">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
            stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20s-7.5-4.6-7.5-9.8A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 3C19.5 15.4 12 20 12 20Z"/>
          </svg>
        </span>
        <div>
          <div class="sidebar__name">安心驿站</div>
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
        <a class="user-chip" href="index.html" style="text-decoration:none">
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
            ${opts.mode === 'counselor' ? `<button class="btn btn--sm" data-act="crisis" data-id="${a.id}">分级</button>` : ''}
            ${opts.mode === 'guide' ? (a.checkedIn
              ? `<button class="btn btn--sm btn--danger" data-act="revoke" data-id="${a.id}">撤回</button>`
              : `<button class="btn btn--sm btn--primary" data-act="arrive" data-id="${a.id}">已到场</button>`) : ''}
            ${!opts.mode ? `<button class="btn btn--sm" data-act="export-one" data-id="${a.id}">导出</button>` : ''}
          </div>
        </td>
      </tr>`;
    }).join('');

    return `
      <div class="table-wrap ${opts.tall ? 'table-wrap--tall' : ''}">
        <table class="table">
          <thead><tr>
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
        <div id="apptTable">${apptTable(list, { tall: true })}</div>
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

  function pageSchedule() {
    const base = U.addDays(U.today(), S.scheduleWeekOffset * 7);
    const days = [];
    for (let i = 0; i < 7; i++) days.push(U.addDays(base, i));

    const shiftLabel = { morning: '上午', afternoon: '下午' };

    const cellHtml = (c, d) => {
      const key = U.key(d);
      const row = ST.state.schedules.find(s => s.counselorId === c.id && s.date === key);
      const cnt = ST.state.appointments.filter(a => a.date === key && a.counselorId === c.id).length;
      if (!row) return `<td style="text-align:center"><span class="tiny muted">休</span></td>`;
      return `<td style="text-align:center">
        <span class="badge badge--brand badge--plain">${shiftLabel[row.shift]}</span>
        ${cnt ? `<div class="t2xs muted" style="margin-top:3px">${cnt} 单</div>` : ''}
      </td>`;
    };

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">排班管理</h1>
          <p class="page-head__d">${U.key(days[0])} — ${U.key(days[6])} · 与预约日历联动</p>
        </div>
        <div class="page-head__actions">
          <button class="btn btn--sm" data-act="sch-prev" aria-label="上一周">${icon('arrowLeft', 14)}</button>
          <button class="btn btn--sm" data-act="sch-today">本周</button>
          <button class="btn btn--sm" data-act="sch-next" aria-label="下一周">${icon('arrowRight', 14)}</button>
          <button class="btn btn--sm btn--primary" data-act="sch-import">${icon('upload', 14)} 导入排班</button>
        </div>
      </div>

      <section class="card">
        <div class="card__body card__body--flush">
          <div class="table-wrap">
            <table class="table" style="min-width:760px">
              <thead><tr>
                <th style="width:172px">咨询师</th>
                ${days.map(d => `<th style="text-align:center">
                  ${U.weekCN(d)}<div class="t2xs muted" style="font-weight:500;text-transform:none">${d.getMonth() + 1}/${d.getDate()}</div>
                </th>`).join('')}
              </tr></thead>
              <tbody>
                ${window.AX.COUNSELORS.map(c => `<tr>
                  <td><div class="cell-user">
                    <span class="cell-user__av">${esc(c.name.slice(0, 1))}</span>
                    <span class="cell-user__n">${esc(c.name)}<div class="t2xs muted" style="font-weight:500">${esc(c.title)}</div></span>
                  </div></td>
                  ${days.map(d => cellHtml(c, d)).join('')}
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <div class="notice-block" style="margin-top:14px">
        ${icon('info', 15)}
        <div>支持导入 CSV 排班表（列：咨询师,日期,班次），历史排班可同步导入。导入后预约日历将同步可约状态。</div>
      </div>`;
  }

  /* ---------------------------------------------------------
     页面 · 咨询师信息
     --------------------------------------------------------- */

  function pageCounselors() {
    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">咨询师信息</h1>
          <p class="page-head__d">${window.AX.COUNSELORS.length} 位在册 · 公开信息将展示于来访者端</p>
        </div>
      </div>

      <div class="grid-3">
        ${window.AX.COUNSELORS.map(c => {
          const recs = ST.state.records.filter(r => r.counselorId === c.id).length;
          const evs = ST.state.evaluations.filter(e => e.counselorId === c.id);
          const avg = evs.length ? (evs.reduce((s, e) => s + e.rating, 0) / evs.length).toFixed(1) : '—';
          return `<section class="card">
            <div class="card__body">
              <div class="row" style="gap:12px;margin-bottom:12px">
                <span class="counselor-card__av" style="margin:0;width:44px;height:44px">${esc(c.name.slice(0, 1))}</span>
                <div style="flex:1;min-width:0">
                  <div style="font-size:var(--t-md);font-weight:700">${esc(c.name)}</div>
                  <div class="t2xs muted">${esc(c.title)} · ${c.years} 年</div>
                </div>
                <label class="switch" title="是否公开">
                  <input type="checkbox" ${c.public ? 'checked' : ''} data-act="toggle-public" data-id="${c.id}">
                  <span class="switch__track"></span>
                </label>
              </div>
              <div class="row row--wrap" style="gap:5px;margin-bottom:12px">
                ${c.tags.map(t => `<span class="badge badge--brand badge--plain">${esc(t)}</span>`).join('')}
              </div>
              <div class="row row--between" style="padding-top:10px;border-top:1px solid var(--line)">
                <span class="tiny muted">陪伴记录 ${recs} 篇</span>
                <span class="tiny muted">好评率 ${evs.length ? Math.round(evs.filter(e => e.rating >= 4).length / evs.length * 100) : 0}%</span>
                <span class="tiny strong">${avg} 分</span>
              </div>
            </div>
          </section>`;
        }).join('')}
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

  function pageConfig() {
    const c = ST.state.config;
    const docs = ST.state.docs;

    return `
      <div class="page-head">
        <div>
          <h1 class="page-head__t">系统配置</h1>
          <p class="page-head__d">修改后即时生效，同步影响来访者端展示</p>
        </div>
      </div>

      <div class="cfg-section">
        <div class="cfg-section__head">
          <div class="cfg-section__t">${icon('clock', 15)} 预约时段规则</div>
          <div class="cfg-section__d">决定日历上可选的时段与前缀</div>
        </div>
        <div class="cfg-section__body">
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

          <div class="row row--between" style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line)">
            <div>
              <div class="cfg-row__t">屏蔽时段（午休 / 晚休）</div>
              <div class="cfg-row__d">该区间内不生成可预约时段</div>
              <div class="blocked-list" style="margin-top:9px" id="blockedList">
                ${c.blocked.map((b, i) => `<span class="blocked-item">${b.start} – ${b.end}
                  <button data-act="blocked-del" data-i="${i}" aria-label="删除">${icon('x', 11)}</button></span>`).join('')}
              </div>
            </div>
            <button class="btn btn--sm" data-act="blocked-add">${icon('plus', 13)} 添加</button>
          </div>

          <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line)">
            <div class="cfg-row__d">时隙预览（当前配置将生成以下可约时段）</div>
            <div class="row row--wrap" style="gap:6px;margin-top:9px">
              ${ST.slotList().map(s => `<span class="chip" style="cursor:default">${s.start}</span>`).join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="cfg-section">
        <div class="cfg-section__head">
          <div class="cfg-section__t">${icon('shield', 15)} 爽约与黑名单</div>
          <div class="cfg-section__d">自动判定阈值，改动后对新记录生效</div>
        </div>
        <div class="cfg-section__body">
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
          </div>
        </div>
      </div>

      <div class="cfg-section">
        <div class="cfg-section__head">
          <div class="cfg-section__t">${icon('settings', 15)} 功能开关</div>
        </div>
        <div class="cfg-section__body">
          <div class="cfg-row">
            <div><div class="cfg-row__t">展示咨询师推荐</div>
              <div class="cfg-row__d">在预约页展示愿意公开信息的咨询师及值班日期</div></div>
            <label class="switch"><input type="checkbox" data-cfg-toggle="showCounselor" ${c.showCounselor ? 'checked' : ''}>
              <span class="switch__track"></span></label>
          </div>
          <div class="cfg-row">
            <div><div class="cfg-row__t">展示咨询类型</div>
              <div class="cfg-row__d">可先隐藏，后续按需打开</div></div>
            <label class="switch"><input type="checkbox" data-cfg-toggle="showServiceType" ${c.showServiceType ? 'checked' : ''}>
              <span class="switch__track"></span></label>
          </div>
          <div class="cfg-row">
            <div><div class="cfg-row__t">法定节假日提示</div>
              <div class="cfg-row__d">节假日自动提示是否屏蔽非开放时段预约入口</div></div>
            <label class="switch"><input type="checkbox" data-cfg-toggle="holidayBlock" ${c.holidayBlock ? 'checked' : ''}>
              <span class="switch__track"></span></label>
          </div>
        </div>
      </div>

      <div class="cfg-section">
        <div class="cfg-section__head">
          <div class="cfg-section__t">${icon('book', 15)} 文档内容</div>
          <div class="cfg-section__d">修改后版本号自动递增，旧版本留痕</div>
        </div>
        <div class="cfg-section__body">
          <div class="col" style="gap:14px">
            ${[['notice', '预约须知'], ['consent', '知情同意书'], ['recordTip', '陪伴记录提醒弹窗']].map(([k, label]) => `
              <div class="field">
                <div class="row row--between">
                  <label class="field__label" for="doc-${k}">${label}
                    <span class="badge badge--muted badge--plain">${esc(docs[k].version || 'v1.0')} · ${esc(docs[k].updated || '')}</span>
                  </label>
                  <button class="btn btn--sm btn--ghost" data-act="doc-save" data-key="${k}">${icon('check', 13)} 保存</button>
                </div>
                <textarea class="textarea mono" id="doc-${k}" style="min-height:130px;font-size:12px;line-height:1.7"
                  spellcheck="false">${esc(docs[k].html)}</textarea>
                <span class="field__hint">支持 HTML 片段（h4 / p / ol / li / b）</span>
              </div>`).join('')}
          </div>
        </div>
      </div>

      <div class="row" style="justify-content:flex-end;gap:9px">
        <button class="btn" data-act="cfg-reset">恢复默认</button>
        <button class="btn btn--primary" data-act="cfg-save">${icon('check', 15)} 保存全部配置</button>
      </div>`;
  }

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

      case 'cfg-save':
        saveConfig();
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
        S.scheduleWeekOffset -= 1;
        render();
        break;
      case 'sch-next':
        S.scheduleWeekOffset += 1;
        render();
        break;
      case 'sch-today':
        S.scheduleWeekOffset = 0;
        render();
        break;
      case 'sch-import':
        openScheduleImport();
        break;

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
        if (c) {
          c.public = el.checked;
          toast(`${c.name} 的简介已${c.public ? '公开' : '隐藏'}`, 'ok');
        }
        break;
      }
    }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'roleSelect') {
      S.role = t.value;
      S.page = ROLES[S.role].menus[0].items[0].k;
      S.pageNo = 1;
      render();
      toast(`已切换为${ROLES[S.role].label}视角`, 'ok');
      return;
    }
    if (t.dataset.cfgToggle) {
      ST.setConfig({ [t.dataset.cfgToggle]: t.checked });
      toast('已更新', 'ok');
      return;
    }
    if (t.dataset.act === 'f-room') {
      S.apptFilter.room = t.value; S.pageNo = 1; render();
    }
    if (t.dataset.act === 'f-period') {
      S.apptFilter.period = t.value; S.pageNo = 1; render();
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
        ${a.status !== 'cancelled' ? `<button class="btn btn--danger" data-nav="cancel">取消预约</button>` : ''}
        <button class="btn btn--primary" data-nav="export">导出该条</button>`
    });

    const layer = m.el;
    layer.querySelector('[data-nav="close"]').addEventListener('click', () => m.close());
    layer.querySelector('[data-nav="export"]').addEventListener('click', () => exportAppointments([a], a.name + '-预约'));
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

  function openScheduleImport() {
    const m = UI.modal({
      title: '导入排班',
      sub: 'CSV 格式：咨询师,日期,班次（morning / afternoon）',
      size: 'lg',
      body: `
        <div class="field">
          <label class="field__label" for="imp-csv">粘贴排班内容</label>
          <textarea class="textarea mono" id="imp-csv" style="min-height:180px;font-size:12px"
            placeholder="陈静,2026-12-01,morning&#10;林川,2026-12-01,afternoon&#10;苏眠,2026-12-02,morning"></textarea>
          <span class="field__hint">同名咨询师自动匹配；日期已存在的排班将被覆盖。</span>
        </div>`,
      foot: `<button class="btn" data-act="no">取消</button>
             <button class="btn btn--primary" data-act="yes">${icon('upload', 14)} 开始导入</button>`
    });

    m.el.querySelector('[data-act="no"]').addEventListener('click', () => m.close());
    m.el.querySelector('[data-act="yes"]').addEventListener('click', () => {
      const raw = m.el.querySelector('#imp-csv').value.trim();
      if (!raw) { toast('请粘贴排班内容', 'danger'); return; }

      const names = window.AX.COUNSELORS.map(c => c.name);
      let okCount = 0;
      let skip = 0;

      raw.split(/\r?\n/).forEach(line => {
        const [name, date, shift] = line.split(',').map(s => (s || '').trim());
        if (!name || !date || !shift) { skip++; return; }
        const c = window.AX.COUNSELORS.find(x => x.name === name);
        if (!c || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !['morning', 'afternoon'].includes(shift)) { skip++; return; }

        const idx = ST.state.schedules.findIndex(s => s.counselorId === c.id && s.date === date);
        if (idx >= 0) ST.state.schedules[idx].shift = shift;
        else ST.state.schedules.push({ id: U.uid('sc'), counselorId: c.id, date, shift });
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
      const v = input.type === 'number' ? Number(input.value) : input.value;
      patch[key] = v;
    });

    if (patch.openTime && patch.closeTime && U.toMin(patch.closeTime) <= U.toMin(patch.openTime)) {
      toast('关闭时间需晚于开放时间', 'danger');
      return;
    }
    ST.setConfig(patch);
    toast('配置已保存，来访者端即时生效', 'ok');
    render();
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

  render();

  window.__admin = { S, render };

})();
