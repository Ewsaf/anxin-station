/* ============================================================
   安心驿站 · 来访者端交互
   ============================================================ */

(function () {
  'use strict';

  const U = window.AX.util;
  const UI = window.AX.ui;
  const ST = window.AX.store;
  const icon = UI.icon;
  const toast = UI.toast;

  ST.init();

  /* ---------------------------------------------------------
     视图状态
     --------------------------------------------------------- */

  const V = {
    view: 'home',             // home | booking | info | success | detail | mine | me
    tab: 'home',
    date: U.key(U.today()),
    room: 'r1',
    pick: null,               // { date, room, slot, end }
    draft: null,
    detailId: null,
    lastAppt: null,
    signPad: null,
    hasReadNotice: false,
    infoStep: 1
  };

  const content = document.getElementById('content');
  const topbar = document.getElementById('topbar');
  const tabbar = document.getElementById('tabbar');
  const dock = document.getElementById('dock');

  /* ---------------------------------------------------------
     小工具
     --------------------------------------------------------- */

  function relTime(appt) {
    const dt = U.dateTime(appt.date, appt.slot);
    const diff = dt.getTime() - Date.now();
    if (diff < 0) return '已开始';
    const h = diff / 3600000;
    if (h < 1) return Math.max(1, Math.ceil(diff / 60000)) + ' 分钟后';
    if (h < 24) return Math.floor(h) + ' 小时后';
    return Math.ceil(h / 24) + ' 天后';
  }

  function dateLabel(dateStr) {
    const d = U.parse(dateStr);
    const diff = U.dayDiff(dateStr);
    const prefix = diff === 0 ? '今天 · ' : diff === 1 ? '明天 · ' : '';
    return `${prefix}${d.getMonth() + 1} 月 ${d.getDate()} 日 ${U.weekCN(d)}`;
  }

  function initial(name) {
    return (name || '友').trim().slice(0, 1);
  }

  /* ---------------------------------------------------------
     顶部栏 / 标签栏
     --------------------------------------------------------- */

  const TOP_CONFIG = {
    home: { title: '安心驿站', sub: '心理咨询预约服务' },
    booking: { title: '预约咨询', sub: '选择时段与咨询室' },
    mine: { title: '我的预约', sub: '' },
    me: { title: '个人中心', sub: '' },
    info: { title: '填写来访信息', sub: '第 2 步 / 共 3 步', back: true },
    success: { title: '预约成功', sub: '', back: false },
    detail: { title: '预约详情', sub: '', back: true }
  };

  function renderTopbar() {
    const c = TOP_CONFIG[V.view] || TOP_CONFIG.booking;
    const unread = ST.state.notices.filter(n => !n.read).length;
    topbar.dataset.view = V.view;
    topbar.innerHTML = `
      ${c.back ? `<button class="topbar__back" data-act="back" aria-label="返回">${icon('arrowLeft', 18)}</button>` : ''}
      <div class="topbar__title">
        ${U.esc(c.title)}
        ${c.sub ? `<div class="topbar__sub">${U.esc(c.sub)}</div>` : ''}
      </div>
      <div class="topbar__actions">
        <button class="topbar__icon-btn" data-act="reminders" aria-label="提醒中心">
          ${icon('bell', 18)}
          ${unread ? '<span class="topbar__dot"></span>' : ''}
        </button>
        <button class="topbar__icon-btn" data-act="help" aria-label="帮助与联系">
          ${icon('info', 18)}
        </button>
      </div>`;
  }

  function renderTabbar() {
    const show = ['home', 'booking', 'mine', 'me'].includes(V.view);
    tabbar.hidden = !show;
    if (!show) return;
    const items = [
      { k: 'home', label: '首页', ic: 'home' },
      { k: 'booking', label: '预约', ic: 'calendar' },
      { k: 'mine', label: '消息', ic: 'bell', act: 'reminders' },
      { k: 'me', label: '我的', ic: 'user' }
    ];
    const upcoming = ST.myAppointments().filter(a => ['pending', 'confirmed', 'arrived'].includes(a.status)).length;
    tabbar.innerHTML = items.map(it => `
      <button class="tabbar__item" data-act="${it.act || 'tab'}" ${it.act ? '' : `data-tab="${it.k}"`}
        ${V.tab === it.k ? 'aria-current="page"' : ''}>
        ${icon(it.ic, 21)}
        <span>${it.label}</span>
        ${it.k === 'mine' && upcoming ? `<span class="tabbar__badge">${upcoming}</span>` : ''}
      </button>`).join('');
  }

  /* ---------------------------------------------------------
     视图 · 首页（参照 Solace 栖光手机端设计）
     欢迎语 + 主视觉卡 + 服务类型 + 快捷入口 + 咨询师 + 紧急求助
     --------------------------------------------------------- */

  function viewHome() {
    const cfg = ST.state.config;
    const user = ST.state.currentUser;
    const my = ST.myAppointments();
    const upcoming = my.filter(a => ['pending', 'confirmed', 'arrived'].includes(a.status))
      .sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot))[0];
    const pendingConsent = my.filter(a => a.status === 'done' && !a.consentSigned).length;
    const counselorList = cfg.showCounselor ? AX.COUNSELORS.filter(c => c.public) : [];

    // 服务类型五宫格（图标沿用组件库已有 icon）
    const svcDefs = [
      { label: '个体咨询', ic: 'heart', bg: 'var(--violet)' },
      { label: '团体辅导', ic: 'user', bg: 'var(--apricot)' },
      { label: '心理测评', ic: 'chart', bg: 'var(--mint)' },
      { label: '家庭咨询', ic: 'home', bg: 'var(--violet-400)' },
      { label: '危机干预', ic: 'phone', bg: 'var(--rose)' },
    ];
    const svc = svcDefs.map(s => `
      <button class="hm-svc__item" data-act="go-booking" aria-label="${s.label}">
        <span class="hm-svc__bub" style="background:${s.bg}">${icon(s.ic, 20)}</span>
        <span class="hm-svc__lb">${s.label}</span>
      </button>`).join('');

    // 快捷入口
    const quickDefs = [
      { t: '我的预约', d: '查看与改期', ic: 'calendar', bg: 'var(--violet-100)', fg: 'var(--violet)', act: 'tab', tab: 'mine' },
      { t: '知情同意', d: pendingConsent ? `${pendingConsent} 份待签署` : '查看同意书', ic: 'shield', bg: 'var(--apricot-100)', fg: 'var(--apricot)', act: 'read-consent' },
      { t: '提醒记录', d: '查看通知', ic: 'bell', bg: 'var(--mint-100)', fg: 'var(--mint)', act: 'reminders' },
      { t: '个人中心', d: '信用与资料', ic: 'user', bg: 'var(--violet-100)', fg: 'var(--violet)', act: 'tab', tab: 'me' },
    ];
    const quick = quickDefs.map(q => `
      <button class="hm-quick__q" data-act="${q.act}" ${q.tab ? `data-tab="${q.tab}"` : ''}>
        <span class="hm-quick__qi" style="background:${q.bg};color:${q.fg}">${icon(q.ic, 17)}</span>
        <span><span class="hm-quick__t">${q.t}</span><span class="hm-quick__d">${q.d}</span></span>
      </button>`).join('');

    const counselorBlock = counselorList.length ? `
      <div class="hm-card">
        <div class="hm-card__h">
          <span class="hm-card__t">推荐咨询师</span>
          <button class="hm-card__more" data-act="tab" data-tab="booking">更多 ${icon('chevronRight', 11)}</button>
        </div>
        ${counselorList.slice(0, 3).map(c => `
          <button class="hm-doc" data-act="counselor" data-id="${c.id}">
            <span class="hm-doc__av" style="background:var(--violet)">${U.esc(initial(c.name))}</span>
            <span>
              <span class="hm-doc__nm">${U.esc(c.name)} <span class="hm-chip hm-chip--m">可预约</span></span>
              <span class="hm-doc__ql">${U.esc(c.title)} · ${(c.tags || []).join(' / ')}</span>
            </span>
            <span class="hm-doc__go">${icon('chevronRight', 15)}</span>
          </button>`).join('')}
      </div>` : '';

    const nextBlock = upcoming ? `
      <button class="hm-next" data-act="detail" data-id="${upcoming.id}">
        <span class="hm-next__i">${icon('calendar', 17)}</span>
        <span>
          <span class="hm-next__t">即将到来 · ${upcoming.date} ${upcoming.slot}</span>
          <span class="hm-next__d">${U.esc(AX.ROOMS.find(r => r.id === upcoming.roomId) ? AX.ROOMS.find(r => r.id === upcoming.roomId).name : '咨询室')} · 点击查看预约详情</span>
        </span>
      </button>` : '';

    return `
      <div class="page">
        <div class="hm-greet">
          <div class="hm-greet__hi">你好，${U.esc(user.name || '朋友')} ✦</div>
          <div class="hm-greet__sub">愿你在这里，找到内心的安稳</div>
        </div>

        <div class="hm-hero">
          <div class="hm-hero__k">YOUR MIND MATTERS</div>
          <div class="hm-hero__m">今天，想聊聊吗？</div>
          <div class="hm-hero__s">预约 · 签署 · 随访，一站式温柔陪伴</div>
          <div class="hm-hero__actions">
            <button class="hm-main-btn" data-act="go-booking">立即预约</button>
            <button class="hm-ghost-btn" data-act="tab" data-tab="booking">咨询师与时段</button>
          </div>
        </div>

        ${nextBlock}

        <div class="hm-card">
          <div class="hm-card__h"><span class="hm-card__t">服务类型</span></div>
          <div class="hm-svc">${svc}</div>
        </div>

        <div class="hm-card">
          <div class="hm-card__h"><span class="hm-card__t">快捷入口</span></div>
          <div class="hm-quick">${quick}</div>
        </div>

        ${counselorBlock}

        <button class="hm-sos" data-act="help">
          <span class="hm-sos__i">${icon('phone', 18)}</span>
          <span>
            <span class="hm-sos__t">紧急求助 · 我此刻需要帮助</span>
            <span class="hm-sos__d">24 小时心理援助热线 12356</span>
          </span>
        </button>
      </div>`;
  }

  /* ---------------------------------------------------------
     视图 · 预约日历
     --------------------------------------------------------- */

  function viewBooking() {
    const cfg = ST.state.config;
    const dates = ST.availableDates();
    const matrix = ST.dayMatrix(V.date);
    const rooms = AX.ROOMS;

    const freeCount = {};
    rooms.forEach(r => {
      freeCount[r.id] = matrix.filter(m => !m.rooms[r.id].taken && !m.rooms[r.id].past).length;
    });

    // --- 日期条
    const dateStrip = dates.map(d => {
      const dt = U.parse(d);
      const isToday = U.dayDiff(d) === 0;
      return `<button class="date-chip ${isToday ? 'is-today' : ''}" data-act="date" data-date="${d}"
        aria-pressed="${V.date === d}">
        <span class="date-chip__w">${isToday ? '今天' : U.weekCN(dt)}</span>
        <span class="date-chip__d">${dt.getDate()}</span>
        <span class="date-chip__m">${dt.getMonth() + 1} 月</span>
      </button>`;
    }).join('');

    // --- 时段矩阵
    const rows = matrix.map(m => {
      const cells = rooms.map(r => {
        const cell = m.rooms[r.id];
        const sel = V.pick && V.pick.date === V.date && V.pick.room === r.id && V.pick.slot === m.start;
        let cls = '', label = '可预约', tag = `至 ${m.end}`, disabled = false;
        if (cell.taken) { cls = 'is-taken'; label = '已约满'; tag = '不可选'; disabled = true; }
        else if (cell.past) { cls = 'is-past'; label = '已过期'; tag = '不可选'; disabled = true; }
        return `<button class="slot-cell ${cls}" data-act="pick" data-room="${r.id}" data-slot="${m.start}"
          data-end="${m.end}" ${disabled ? 'disabled' : ''} aria-pressed="${!!sel}"
          aria-label="${r.name} ${m.start} 至 ${m.end} ${label}">
          <span>${label}</span>
          <span class="slot-cell__tag">${tag}</span>
        </button>`;
      }).join('');
      return `<div class="slot-row">
        <div class="slot-time">${m.start}<span>${cfg.duration} 分钟</span></div>
        ${cells}
      </div>`;
    }).join('');

    // --- 咨询师推荐
    let counselorBlock = '';
    if (cfg.showCounselor) {
      const list = AX.COUNSELORS.filter(c => c.public);
      counselorBlock = `
        <div class="hint-row" style="margin-top:20px">
          <div class="hint-row__t">咨询师团队</div>
          <div class="hint-row__d">${icon('sparkle', 12)} 点击查看简介</div>
        </div>
        <div class="counselor-scroll">
          ${list.map(c => `
            <button class="counselor-card" data-act="counselor" data-id="${c.id}">
              <div class="counselor-card__av">${U.esc(initial(c.name))}</div>
              <div class="counselor-card__n">${U.esc(c.name)}</div>
              <div class="counselor-card__t">${U.esc(c.title)} · ${c.years} 年</div>
              <div class="counselor-card__tags">
                ${c.tags.map(t => `<span class="counselor-card__tag">${U.esc(t)}</span>`).join('')}
              </div>
            </button>`).join('')}
        </div>`;
    }

    const user = ST.state.currentUser;
    const bl = ST.blacklistState(user.idNo);

    return `
      <div class="page">
        <div class="greet">
          <div>
            <div class="greet__hi">Welcome back</div>
            <h1 class="greet__name">${U.esc(user.name || '朋友')}，你好</h1>
            <p class="greet__desc">找一个合适的时间，和咨询师聊聊。</p>
          </div>
          <div class="greet__avatar" aria-hidden="true">${U.esc(initial(user.name))}</div>
        </div>

        ${bl.blocked ? `<div class="notice-block notice-block--danger" role="alert">
          ${icon('shield', 15)}
          <div>该证件号处于黑名单观察期，${U.esc(bl.rec.endAt)} 后可恢复预约。<br>
          <span style="opacity:.85">原因：${U.esc(bl.rec.reason)}</span></div>
        </div>` : ''}

        <div class="room-switch" role="group" aria-label="选择咨询室">
          ${rooms.map((r, i) => `
            <button class="room-opt" data-act="room" data-room="${r.id}" aria-pressed="${V.room === r.id}">
              <span class="room-opt__num">${i + 1}</span>
              <span class="room-opt__main">
                <span class="room-opt__t">${r.name}</span>
                <span class="room-opt__d">${r.short || r.address}</span>
              </span>
              <span class="room-opt__free">${freeCount[r.id]} 空</span>
            </button>`).join('')}
        </div>

        <div class="hint-row">
          <div class="hint-row__t">选择日期</div>
          <div class="hint-row__d">${icon('clock', 12)} 提前 ${cfg.advanceDays} 天开放</div>
        </div>
        <div class="date-strip" role="group" aria-label="选择日期">${dateStrip}</div>

        <div class="hint-row">
          <div class="hint-row__t">选择时段</div>
          <div class="hint-row__d">${icon('grid', 12)} 两间咨询室同屏可见</div>
        </div>
        <div class="slot-panel">
          <div class="slot-head">
            <div></div>
            ${rooms.map(r => `<div class="slot-head__room ${V.room === r.id ? 'is-focus' : ''}">${r.name}</div>`).join('')}
          </div>
          <div class="slot-grid">${rows || '<div class="empty"><div class="empty__title">当日无可用时段</div></div>'}</div>
        </div>

        <div class="notice-block notice-block--brand">
          ${icon('info', 15)}
          <div>每日 9:00–21:00 开放，12:00–13:00、18:00–19:00 为休息时段。单次咨询 50 分钟，请提前 10 分钟到达。</div>
        </div>

        ${counselorBlock}
      </div>`;
  }

  /* ---------------------------------------------------------
     视图 · 填写信息
     --------------------------------------------------------- */

  function viewInfo() {
    if (!V.pick) return '<div class="page"><div class="empty">请先选择时段</div></div>';
    const d = V.draft || {};
    const isMinor = d.bookingType === 'minor';
    const cfg = ST.state.config;

    return `
      <div class="page">
        <div class="steps" style="margin-bottom:18px">
          <div class="step" data-state="done">
            <span class="step__dot">${icon('check', 12)}</span>
            <span class="step__label">选时段</span>
          </div>
          <div class="step__line"></div>
          <div class="step" data-state="active">
            <span class="step__dot">2</span>
            <span class="step__label">填信息</span>
          </div>
          <div class="step__line"></div>
          <div class="step" data-state="">
            <span class="step__dot">3</span>
            <span class="step__label">确认</span>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section__head">
            <span class="form-section__num">${icon('calendar', 12)}</span>
            <span class="form-section__t">预约信息</span>
            <span class="form-section__d" style="margin-left:auto">${U.esc(ST.room(V.pick.room).name)}</span>
          </div>
          <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">
            <div style="font-size:var(--t-2xl);font-weight:700;letter-spacing:-.03em;font-variant-numeric:tabular-nums">
              ${V.pick.slot}<span style="color:var(--ink-4);font-size:var(--t-lg)"> – ${V.pick.end}</span>
            </div>
            <div class="tiny muted">${dateLabel(V.pick.date)}</div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section__head">
            <span class="form-section__num">1</span>
            <span class="form-section__t">预约类型</span>
          </div>
          <div class="choice-grid" role="radiogroup" aria-label="预约类型">
            <label class="choice">
              <input type="radio" name="bookingType" value="self" ${(!d.bookingType || d.bookingType === 'self') ? 'checked' : ''}>
              <span class="choice__title">本人预约</span>
              <span class="choice__desc">由来访者本人填写</span>
            </label>
            <label class="choice">
              <input type="radio" name="bookingType" value="proxy" ${d.bookingType === 'proxy' ? 'checked' : ''}>
              <span class="choice__title">代预约</span>
              <span class="choice__desc">为他人代为登记</span>
            </label>
            <label class="choice" style="grid-column:1/-1;flex-direction:row;align-items:center;gap:9px">
              <input type="radio" name="bookingType" value="minor" ${d.bookingType === 'minor' ? 'checked' : ''}>
              <span class="choice__title">未成年人</span>
              <span class="choice__desc" style="margin-left:auto">需填写监护人信息</span>
            </label>
          </div>

          ${isMinor ? `
          <div class="guardian-box">
            <div class="guardian-box__t">${icon('shield', 13)} 监护人信息（未成年人必填）</div>
            <div class="form-grid form-grid--2">
              <div class="field">
                <label class="field__label" for="g-name">监护人姓名 <span class="field__req">*</span></label>
                <input class="input" id="g-name" data-f="guardianName" value="${U.esc(d.guardianName || '')}" placeholder="请输入">
              </div>
              <div class="field">
                <label class="field__label" for="g-rel">与来访者关系 <span class="field__req">*</span></label>
                <select class="select" id="g-rel" data-f="guardianRelation">
                  ${['父亲', '母亲', '祖父母', '外祖父母', '其他法定监护人'].map(r =>
                    `<option ${d.guardianRelation === r ? 'selected' : ''}>${r}</option>`).join('')}
                </select>
              </div>
              <div class="field" style="grid-column:1/-1">
                <label class="field__label" for="g-phone">监护人手机号 <span class="field__req">*</span></label>
                <input class="input" id="g-phone" data-f="guardianPhone" inputmode="numeric" maxlength="11"
                  value="${U.esc(d.guardianPhone || '')}" placeholder="用于接收预约提醒">
              </div>
            </div>
          </div>` : ''}
        </div>

        <div class="form-section">
          <div class="form-section__head">
            <span class="form-section__num">2</span>
            <span class="form-section__t">基本信息</span>
          </div>
          <div class="form-grid form-grid--2">
            <div class="field">
              <label class="field__label" for="f-name">姓名 <span class="field__req">*</span></label>
              <input class="input" id="f-name" data-f="name" value="${U.esc(d.name || '')}" placeholder="真实姓名"
                autocomplete="name">
            </div>
            <div class="field">
              <label class="field__label" for="f-age">年龄 <span class="field__req">*</span></label>
              <input class="input" id="f-age" data-f="age" type="number" inputmode="numeric" min="1" max="120"
                value="${U.esc(d.age || '')}" placeholder="周岁">
            </div>
            <div class="field">
              <label class="field__label" for="f-gender">性别 <span class="field__req">*</span></label>
              <select class="select" id="f-gender" data-f="gender">
                ${['女', '男', '其他'].map(g => `<option ${(d.gender || '女') === g ? 'selected' : ''}>${g}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="f-phone">手机号 <span class="field__req">*</span></label>
              <input class="input" id="f-phone" data-f="phone" inputmode="numeric" maxlength="11"
                value="${U.esc(d.phone || '')}" placeholder="11 位手机号" autocomplete="tel">
            </div>
            <div class="field" style="grid-column:1/-1">
              <label class="field__label" for="f-idtype">证件类型 <span class="field__req">*</span></label>
              <select class="select" id="f-idtype" data-f="idType">
                <option value="idcard" ${(d.idType || 'idcard') === 'idcard' ? 'selected' : ''}>居民身份证</option>
                <option value="hkmo" ${d.idType === 'hkmo' ? 'selected' : ''}>港澳居民来往内地通行证</option>
                <option value="tw" ${d.idType === 'tw' ? 'selected' : ''}>台湾居民来往大陆通行证</option>
                <option value="passport" ${d.idType === 'passport' ? 'selected' : ''}>护照</option>
              </select>
            </div>
            <div class="field" style="grid-column:1/-1">
              <label class="field__label" for="f-idno">证件号码 <span class="field__req">*</span></label>
              <input class="input" id="f-idno" data-f="idNo" value="${U.esc(d.idNo || '')}"
                placeholder="用于签到核验，将加密存储">
              <span class="field__hint">黑名单判定与签到核验均以此号码为准，请确保填写准确。</span>
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section__head">
            <span class="form-section__num">3</span>
            <span class="form-section__t">咨询诉求</span>
          </div>
          <div class="form-grid">
            <div class="field">
              <label class="field__label" for="f-source">获取途径</label>
              <select class="select" id="f-source" data-f="source">
                ${AX.SOURCES.map(s => `<option ${d.source === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
            ${cfg.showServiceType ? `
            <div class="field">
              <label class="field__label" for="f-service">咨询类型</label>
              <select class="select" id="f-service" data-f="serviceType">
                ${AX.SERVICE_TYPES.map(s => `<option ${d.serviceType === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>` : ''}
            <div class="field">
              <label class="field__label" for="f-problem">问题描述 <span class="field__req">*</span></label>
              <textarea class="textarea" id="f-problem" data-f="problem"
                placeholder="请简要描述您目前的困扰，这有助于咨询师提前了解情况（不少于 5 个字）">${U.esc(d.problem || '')}</textarea>
              <span class="field__hint">内容仅咨询师与授权管理员可见。</span>
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section__head">
            <span class="form-section__num">4</span>
            <span class="form-section__t">手写签名</span>
            <span class="form-section__d" style="margin-left:auto">确认信息真实</span>
          </div>
          <div class="sign-pad" id="signPad">
            <canvas id="signCanvas" aria-label="手写签名区域，可用鼠标或手指书写"></canvas>
            <div class="sign-pad__base"></div>
            <div class="sign-pad__hint">在此签名</div>
            <div class="sign-pad__tools">
              <button class="btn btn--sm btn--ghost" type="button" data-act="sign-clear" aria-label="清除签名">
                ${icon('refresh', 13)}
              </button>
            </div>
          </div>
          <p class="field__hint" style="margin-top:8px">
            我确认以上信息真实有效，并已知悉《预约须知》与《知情同意书》内容。
          </p>
        </div>
      </div>`;
  }

  /* ---------------------------------------------------------
     视图 · 成功
     --------------------------------------------------------- */

  function viewSuccess() {
    const a = V.lastAppt;
    if (!a) return '<div class="page"><div class="empty">暂无数据</div></div>';
    const room = ST.room(a.roomId);
    const scanCode = `${room.name.charAt(0)}-${a.id.slice(-4).toUpperCase()}`;

    return `
      <div class="page">
        <div class="success-hero">
          <div class="success-mark">${icon('check', 32)}</div>
          <h1 class="success-title">预约成功</h1>
          <p class="success-sub">我们已为您锁定时段，请留意预约开始前 24 小时与 30 分钟的提醒。</p>
        </div>

        <div class="ticket">
          <div class="ticket__head">
            <div class="ticket__room">${U.esc(room.name)}</div>
            <div class="ticket__time">${a.slot} – ${a.endSlot || ''}</div>
            <div class="ticket__date">${icon('calendar', 14)} ${dateLabel(a.date)}</div>
          </div>
          <div class="ticket__body">
            <div class="ticket__row"><span class="ticket__k">预约编号</span><span class="ticket__v mono">${a.id}</span></div>
            <div class="ticket__row"><span class="ticket__k">来访者</span><span class="ticket__v">${U.esc(a.name)}</span></div>
            <div class="ticket__row"><span class="ticket__k">咨询类型</span><span class="ticket__v">${U.esc(a.serviceType || '个体咨询')}</span></div>
            <div class="ticket__row"><span class="ticket__k">驿站地址</span><span class="ticket__v">${U.esc(room.address)}</span></div>
            <div class="ticket__row"><span class="ticket__k">签到编码</span><span class="ticket__v mono">${scanCode}</span></div>
          </div>
        </div>

        <div class="notice-block notice-block--brand" style="margin-top:14px">
          ${icon('pin', 15)}
          <div><b>关于打卡</b><br>到达后请扫描${U.esc(room.name)}门口签到码，需授权定位（围栏 ${ST.state.config.roomFence} 米）。
          预约开始后 ${ST.state.config.lateMinutes} 分钟内未打卡将记为爽约。</div>
        </div>

        <div class="notice-block">
          ${icon('alert', 15)}
          <div>如需取消，请至少提前 ${ST.state.config.cancelHours} 小时操作。3 个月内累计 2 次爽约将进入黑名单，3 个月不可预约。</div>
        </div>

        <div style="display:flex;flex-direction:column;gap:9px;margin-top:18px">
          <button class="btn btn--primary btn--block btn--lg" data-act="go-mine">查看我的预约</button>
          <button class="btn btn--block" data-act="go-booking">再约一次</button>
        </div>
      </div>`;
  }

  /* ---------------------------------------------------------
     视图 · 我的预约
     --------------------------------------------------------- */

  function viewMine() {
    const list = ST.myAppointments();
    const upcoming = list.filter(a => ['pending', 'confirmed', 'arrived'].includes(a.status) &&
      U.dateTime(a.date, a.slot).getTime() + 3600000 > Date.now());
    const history = list.filter(a => !upcoming.includes(a));
    const evaluated = new Set(ST.state.evaluations.map(e => e.apptId));

    const card = a => {
      const room = ST.room(a.roomId);
      const canCheckin = ['confirmed', 'pending'].includes(a.status) &&
        U.dayDiff(a.date) === 0;
      const canEval = a.status === 'done' && !evaluated.has(a.id);
      const canCancel = ['confirmed', 'pending'].includes(a.status) &&
        U.dateTime(a.date, a.slot).getTime() - Date.now() > 0;
      return `
        <article class="appt-card" data-status="${a.status}">
          <div class="appt-card__top">
            <div>
              <div class="appt-card__date">${U.parse(a.date).getMonth() + 1} 月 ${U.parse(a.date).getDate()} 日 · ${a.slot}</div>
              <div class="appt-card__meta">
                ${U.esc(room.name)}<i></i>${U.weekCN(U.parse(a.date))}
                <i></i>${a.endSlot || ''}
              </div>
            </div>
            ${UI.statusBadge(a.status)}
          </div>
          ${['pending', 'confirmed'].includes(a.status) ? `<span class="countdown">${icon('clock', 11)} ${relTime(a)}</span>` : ''}
          <div class="appt-card__row">
            ${icon('file', 14)}
            <span class="truncate">${U.esc(a.serviceType || '个体咨询')} · ${U.esc(a.problem.slice(0, 22))}${a.problem.length > 22 ? '…' : ''}</span>
          </div>
          <div class="appt-card__actions">
            <button class="btn btn--sm" data-act="detail" data-id="${a.id}">查看详情</button>
            ${canCheckin ? `<button class="btn btn--sm btn--primary" data-act="checkin" data-id="${a.id}">现场打卡</button>` : ''}
            ${canEval ? `<button class="btn btn--sm btn--accent" data-act="evaluate" data-id="${a.id}">填写评价</button>` : ''}
            ${canCancel ? `<button class="btn btn--sm btn--ghost" data-act="cancel" data-id="${a.id}">取消</button>` : ''}
          </div>
        </article>`;
    };

    return `
      <div class="page">
        ${upcoming.length ? `
          <div class="hint-row"><div class="hint-row__t">即将到来</div><div class="hint-row__d">${upcoming.length} 个预约</div></div>
          ${upcoming.map(card).join('')}
        ` : ''}

        <div class="hint-row" style="margin-top:${upcoming.length ? '22px' : '0'}">
          <div class="hint-row__t">历史记录</div>
          <div class="hint-row__d">${history.length} 条</div>
        </div>
        ${history.length ? history.map(card).join('') : `
          <div class="empty">
            <div class="empty__icon">${icon('calendar', 24)}</div>
            <div class="empty__title">还没有预约记录</div>
            <div class="empty__text">选择一个合适的时段，开始第一次对话</div>
            <button class="btn btn--primary" data-act="go-booking" style="margin-top:6px">去预约</button>
          </div>`}
      </div>`;
  }

  /* ---------------------------------------------------------
     视图 · 预约详情
     --------------------------------------------------------- */

  function viewDetail() {
    const a = ST.state.appointments.find(x => x.id === V.detailId);
    if (!a) return '<div class="page"><div class="empty">预约不存在</div></div>';
    const room = ST.room(a.roomId);
    const ev = ST.state.evaluations.find(e => e.apptId === a.id);
    const record = ST.state.records.find(r => r.apptId === a.id);

    const steps = [
      { t: '提交预约', d: a.createdAt, done: true },
      { t: '预约确认', d: '系统已确认', done: ['confirmed', 'arrived', 'done', 'noshow'].includes(a.status) },
      { t: a.checkedIn ? '现场打卡' : '现场打卡（未完成）', d: a.checkinAt || '到达后扫码签到', done: !!a.checkedIn },
      { t: '咨询进行', d: a.status === 'done' ? '已完成' : '待开始', done: a.status === 'done' },
      { t: '服务评价', d: ev ? `${ev.rating} 星` : '咨询结束后可评价', done: !!ev }
    ];

    return `
      <div class="page">
        <div class="ticket" style="margin-bottom:14px">
          <div class="ticket__head">
            <div class="ticket__room">${U.esc(room.name)}</div>
            <div class="ticket__time">${a.slot} – ${a.endSlot || ''}</div>
            <div class="ticket__date">${icon('calendar', 14)} ${dateLabel(a.date)}</div>
          </div>
          <div class="ticket__body">
            <div class="ticket__row"><span class="ticket__k">状态</span><span class="ticket__v">${UI.statusBadge(a.status)}</span></div>
            <div class="ticket__row"><span class="ticket__k">预约编号</span><span class="ticket__v mono">${a.id}</span></div>
            <div class="ticket__row"><span class="ticket__k">来访者</span><span class="ticket__v">${U.esc(a.name)} · ${U.esc(a.gender)} · ${a.age} 岁</span></div>
            <div class="ticket__row"><span class="ticket__k">手机号</span><span class="ticket__v mono">${U.maskPhone(a.phone)}</span></div>
            <div class="ticket__row"><span class="ticket__k">证件号</span><span class="ticket__v mono">${U.maskId(a.idNo)}</span></div>
            <div class="ticket__row"><span class="ticket__k">咨询类型</span><span class="ticket__v">${U.esc(a.serviceType || '—')}</span></div>
            <div class="ticket__row"><span class="ticket__k">地址</span><span class="ticket__v">${U.esc(room.address)}</span></div>
          </div>
        </div>

        ${a.guardian ? `
        <div class="form-section">
          <div class="form-section__head"><span class="form-section__t">监护人信息</span></div>
          <div class="row row--between"><span class="tiny muted">姓名 / 关系</span><span class="tiny strong">${U.esc(a.guardian.name || '—')} · ${U.esc(a.guardian.relation || '—')}</span></div>
          <div class="row row--between" style="margin-top:8px"><span class="tiny muted">联系电话</span><span class="tiny strong mono">${U.maskPhone(a.guardian.phone)}</span></div>
        </div>` : ''}

        <div class="form-section">
          <div class="form-section__head"><span class="form-section__t">咨询诉求</span></div>
          <p class="tiny" style="color:var(--ink-2);line-height:1.75">${U.esc(a.problem || '—')}</p>
        </div>

        <div class="form-section">
          <div class="form-section__head"><span class="form-section__t">办理进度</span></div>
          <div class="timeline">
            ${steps.map(s => `<div class="timeline__item ${s.done ? 'is-done' : ''}">
              <div class="timeline__t">${U.esc(s.t)}</div>
              <div class="timeline__d">${U.esc(s.d)}</div>
            </div>`).join('')}
          </div>
        </div>

        ${record ? `
        <div class="form-section">
          <div class="form-section__head"><span class="form-section__t">咨询记录摘要</span>
            <span style="margin-left:auto">${UI.crisisBadge(record.crisis)}</span></div>
          <p class="tiny" style="color:var(--ink-2);line-height:1.75">${U.esc(record.content)}</p>
        </div>` : ''}

        ${ev ? `
        <div class="form-section">
          <div class="form-section__head"><span class="form-section__t">我的评价</span>
            <span style="margin-left:auto">${UI.starsHtml(ev.rating, 13)}</span></div>
          ${ev.tags && ev.tags.length ? `<div class="row row--wrap" style="margin-bottom:8px">
            ${ev.tags.map(t => `<span class="badge badge--brand badge--plain">${U.esc(t)}</span>`).join('')}</div>` : ''}
          <p class="tiny" style="color:var(--ink-2);line-height:1.75">${U.esc(ev.content || '未填写文字评价')}</p>
        </div>` : ''}
      </div>`;
  }

  /* ---------------------------------------------------------
     视图 · 个人中心
     --------------------------------------------------------- */

  function viewMe() {
    const u = ST.state.currentUser;
    const my = ST.myAppointments();
    const done = my.filter(a => a.status === 'done').length;
    const bl = ST.blacklistState(u.idNo);
    const strikes = ST.strikeCount(u.idNo);
    const pendingEval = my.filter(a =>
      a.status === 'done' && !ST.state.evaluations.some(e => e.apptId === a.id)
    ).length;
    const reminderCount = ST.state.notices.length + pendingEval;

    return `
      <div class="page">
        <div class="profile-head">
          <div class="profile-av">${U.esc(initial(u.name))}</div>
          <div>
            <div class="profile-name">${U.esc(u.name || '朋友')}</div>
            <div class="profile-id">${U.maskId(u.idNo)}</div>
          </div>
        </div>

        <div class="stat-strip">
          <div class="stat-mini"><div class="stat-mini__v">${my.length}</div><div class="stat-mini__l">总预约</div></div>
          <div class="stat-mini"><div class="stat-mini__v">${done}</div><div class="stat-mini__l">已完成</div></div>
          <div class="stat-mini"><div class="stat-mini__v" style="color:${strikes.noshow ? 'var(--danger)' : 'var(--ink)'}">${strikes.noshow}</div><div class="stat-mini__l">爽约次数</div></div>
        </div>

        ${bl.blocked ? `
        <div class="notice-block notice-block--danger">
          ${icon('shield', 15)}
          <div><b>黑名单观察期</b><br>${U.esc(bl.rec.reason)}，${U.esc(bl.rec.endAt)} 自动解除。</div>
        </div>` : (strikes.noshow > 0 ? `
        <div class="notice-block">
          ${icon('alert', 15)}
          <div>您近 3 个月已有 ${strikes.noshow} 次爽约。再次爽约将进入黑名单，3 个月内不可预约。</div>
        </div>` : `
        <div class="notice-block notice-block--brand">
          ${icon('checkCircle', 15)}
          <div>信用状态良好，感谢您按时到场。</div>
        </div>`)}

        <div class="list-group" style="margin-top:14px">
          <button class="list-item" data-act="tab" data-tab="mine">
            <span class="list-item__icon">${icon('calendar', 16)}</span>
            <span class="list-item__t">我的预约</span>
            <span class="list-item__v">${my.length} 条</span>
            ${icon('chevronRight', 15)}
          </button>
          <button class="list-item" data-act="reminders">
            <span class="list-item__icon">${icon('bell', 16)}</span>
            <span class="list-item__t">提醒记录</span>
            <span class="list-item__v">${reminderCount} 条</span>
            ${icon('chevronRight', 15)}
          </button>
          <button class="list-item" data-act="read-notice">
            <span class="list-item__icon">${icon('book', 16)}</span>
            <span class="list-item__t">预约须知</span>
            ${icon('chevronRight', 15)}
          </button>
          <button class="list-item" data-act="read-consent">
            <span class="list-item__icon">${icon('file', 16)}</span>
            <span class="list-item__t">知情同意书</span>
            ${icon('chevronRight', 15)}
          </button>
        </div>

        <div class="list-group">
          <button class="list-item" data-act="privacy">
            <span class="list-item__icon">${icon('shield', 16)}</span>
            <span class="list-item__t">隐私与信息安全</span>
            ${icon('chevronRight', 15)}
          </button>
          <button class="list-item" data-act="help">
            <span class="list-item__icon">${icon('phone', 16)}</span>
            <span class="list-item__t">联系驿站</span>
            ${icon('chevronRight', 15)}
          </button>
        </div>

        <div class="list-group">
          <button class="list-item" data-act="goto-admin">
            <span class="list-item__icon">${icon('grid', 16)}</span>
            <span class="list-item__t">前往管理后台</span>
            <span class="list-item__v">咨询师 / 引导师 / 管理员</span>
            ${icon('chevronRight', 15)}
          </button>
          <button class="list-item" data-act="reset-demo">
            <span class="list-item__icon">${icon('refresh', 16)}</span>
            <span class="list-item__t">重置演示数据</span>
            ${icon('chevronRight', 15)}
          </button>
        </div>

        <p class="t2xs muted" style="text-align:center;padding:14px 0 4px;line-height:1.7">
          安心驿站 · 心理咨询预约系统 v2.0<br>本页面为前端演示，数据保存在本地浏览器
        </p>
      </div>`;
  }

  /* ---------------------------------------------------------
     渲染
     --------------------------------------------------------- */

  const RENDERERS = {
    home: viewHome,
    booking: viewBooking,
    info: viewInfo,
    success: viewSuccess,
    mine: viewMine,
    detail: viewDetail,
    me: viewMe
  };

  /** 底部常驻操作条 */
  function renderDock() {
    let html = '';
    let show = true;

    if (V.view === 'booking') {
      if (!V.pick) {
        show = false;
      } else {
        html = `
          <div class="dock__info">
            <div class="dock__t">${dateLabel(V.pick.date)} ${V.pick.slot}–${V.pick.end}</div>
            <div class="dock__d">${ST.room(V.pick.room).name} · ${ST.state.config.duration} 分钟</div>
          </div>
          <button class="btn btn--primary dock__action" data-act="next">
            下一步 ${icon('arrowRight', 15)}
          </button>`;
      }
    } else if (V.view === 'info') {
      html = `
        <button class="btn" data-act="back" style="flex:0 0 auto">上一步</button>
        <button class="btn btn--primary" data-act="submit">确认并提交</button>`;
    } else if (V.view === 'detail') {
      const a = ST.state.appointments.find(x => x.id === V.detailId);
      if (!a) {
        show = false;
      } else {
        const ev = ST.state.evaluations.find(e => e.apptId === a.id);
        const canCheck = ['confirmed', 'pending'].includes(a.status) && U.dayDiff(a.date) === 0;
        const canCancel = ['confirmed', 'pending'].includes(a.status);
        const canEval = a.status === 'done' && !ev;

        if (canCheck) html += `<button class="btn btn--primary" data-act="checkin" data-id="${a.id}">现场打卡</button>`;
        if (canCancel) html += `<button class="btn ${canCheck ? '' : 'btn--primary'}" data-act="cancel" data-id="${a.id}">取消预约</button>`;
        if (canEval) html += `<button class="btn btn--accent" data-act="evaluate" data-id="${a.id}">填写服务评价</button>`;
        if (!canCheck && !canCancel && !canEval) {
          html = `<button class="btn btn--primary" data-act="go-booking">再约一次</button>`;
        }
      }
    } else {
      show = false;
    }

    dock.hidden = !show;
    dock.innerHTML = show ? html : '';
  }

  let hooks = [];

  function render(opts) {
    opts = opts || {};
    renderTopbar();
    renderTabbar();
    renderDock();

    content.innerHTML = RENDERERS[V.view]();

    if (opts.scroll !== false) content.scrollTop = 0;

    // 计算滚动位置：选中日期可见
    const active = content.querySelector('.date-chip[aria-pressed="true"]');
    if (active && V.view === 'booking') {
      const strip = active.parentElement;
      const offset = active.offsetLeft - strip.clientWidth / 2 + active.clientWidth / 2;
      if (typeof strip.scrollTo === 'function') {
        strip.scrollTo({ left: Math.max(0, offset), behavior: opts.instant ? 'auto' : 'smooth' });
      } else {
        strip.scrollLeft = Math.max(0, offset);
      }
    }

    const fns = hooks;
    hooks = [];
    fns.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  }

  function afterRender(fn) { hooks.push(fn); }

  window.addEventListener('anxin-state-change', () => {
    try { render({ scroll: false, instant: true }); } catch (e) { console.error(e); }
  });

  /* ---------------------------------------------------------
     交互
     --------------------------------------------------------- */

  content.addEventListener('scroll', () => {
    topbar.classList.toggle('is-scrolled', content.scrollTop > 6);
  }, { passive: true });

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;

    switch (act) {
      case 'date':
        V.date = el.dataset.date;
        V.pick = null;
        render();
        break;

      case 'room':
        V.room = el.dataset.room;
        // 切换房间后，若已选另一房间的时段则保留（同屏可见），仅调整强调
        render({ scroll: false });
        break;

      case 'pick': {
        const room = el.dataset.room;
        const slot = el.dataset.slot;
        if (V.pick && V.pick.room === room && V.pick.slot === slot) {
          V.pick = null;
        } else {
          V.pick = { date: V.date, room, slot, end: el.dataset.end };
          V.room = room;
        }
        render({ scroll: false });
        break;
      }

      case 'next':
        if (!V.pick) return;
        if (V.hasReadNotice) enterInfo();
        else openNotice();
        break;

      case 'tab':
        V.tab = el.dataset.tab;
        V.view = V.tab;
        render();
        break;

      case 'back':
        if (V.view === 'info') { V.view = 'booking'; V.tab = 'booking'; }
        else if (V.view === 'detail') { V.view = 'mine'; V.tab = 'mine'; }
        else { V.view = 'booking'; V.tab = 'booking'; }
        render();
        break;

      case 'go-mine':
        V.view = 'mine'; V.tab = 'mine';
        render();
        break;

      case 'go-booking':
        V.view = 'booking'; V.tab = 'booking';
        V.pick = null;
        render();
        break;

      case 'sign-clear':
        if (V.signPad) V.signPad.clear();
        break;

      case 'submit':
        submitBooking();
        break;

      case 'detail':
        V.detailId = el.dataset.id;
        V.view = 'detail';
        render();
        break;

      case 'checkin':
        openCheckin(el.dataset.id);
        break;

      case 'cancel':
        askCancel(el.dataset.id);
        break;

      case 'evaluate':
        openEvaluate(el.dataset.id);
        break;

      case 'counselor':
        openCounselor(el.dataset.id);
        break;

      case 'reminders':
        openReminders();
        break;

      case 'help':
        openHelp();
        break;

      case 'read-notice':
        openDoc('notice', true);
        break;

      case 'read-consent':
        openDoc('consent', true);
        break;

      case 'privacy':
        openPrivacy();
        break;

      case 'goto-admin':
        window.location.href = '/admin';
        break;

      case 'reset-demo':
        UI.confirm({
          title: '重置演示数据',
          message: '将清除本地保存的预约记录并恢复初始演示数据，此操作不可撤销。',
          confirmText: '确认重置',
          danger: true
        }).then(ok => {
          if (!ok) return;
          ST.reset();
          V.pick = null;
          V.detailId = null;
          render();
          toast('演示数据已重置', 'ok');
        });
        break;
    }
  });

  // 表单输入同步
  document.addEventListener('input', e => {
    const f = e.target.closest('[data-f]');
    if (!f) return;
    const key = f.dataset.f;
    V.draft = V.draft || {};
    V.draft[key] = f.value;
    // 清除错误态
    if (f.getAttribute('aria-invalid') === 'true') {
      f.removeAttribute('aria-invalid');
      const err = f.parentElement.querySelector('.field__error');
      if (err) err.remove();
    }
  });

  document.addEventListener('change', e => {
    const f = e.target.closest('[data-f]');
    if (!f) return;
    const key = f.dataset.f;
    V.draft = V.draft || {};
    V.draft[key] = f.value;

    if (key === 'bookingType') {
      render({ scroll: false });
    }
  });

  /* ---------------------------------------------------------
     预约须知（3 秒强制阅读）
     --------------------------------------------------------- */

  function openNotice() {
    const doc = ST.state.docs.notice;
    const sec = ST.state.config.noticeSeconds;
    let remain = sec;
    let timer = null;

    const foot = `
      <button class="btn" type="button" data-act="notice-cancel">再看看别的时段</button>
      <button class="ring-btn" type="button" data-act="notice-go" disabled>
        <svg class="ring-btn__ring" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <circle cx="50" cy="50" r="49" pathLength="100" stroke-dasharray="100" stroke-dashoffset="0"></circle>
        </svg>
        <span class="ring-btn__label" data-label>阅读中 ${remain}s</span>
      </button>`;

    const m = UI.modal({
      title: doc.title,
      sub: `版本 ${doc.version} · 更新于 ${doc.updated}`,
      body: `<div class="doc-scroll">${doc.html}</div>
             <p class="field__hint" style="margin-top:10px">滚动阅读全文，倒计时结束后可进入下一步。</p>`,
      foot,
      dismissible: false,
      autofocus: '.doc-scroll',
      onClose: () => clearInterval(timer)
    });

    const btn = m.el.querySelector('[data-act="notice-go"]');
    const label = m.el.querySelector('[data-label]');
    const circle = m.el.querySelector('.ring-btn__ring circle');

    timer = setInterval(() => {
      remain -= 0.1;
      if (remain <= 0) {
        clearInterval(timer);
        btn.disabled = false;
        btn.classList.remove('ring-btn');
        btn.classList.add('btn', 'btn--primary');
        label.textContent = '已阅读，下一步';
        circle.style.strokeDashoffset = '100';
        return;
      }
      label.textContent = `阅读中 ${Math.ceil(remain)}s`;
      circle.style.strokeDashoffset = String(100 - (1 - remain / sec) * 100);
    }, 100);

    m.el.querySelector('[data-act="notice-cancel"]').addEventListener('click', () => m.close());

    btn.addEventListener('click', () => {
      clearInterval(timer);
      V.hasReadNotice = true;
      m.close();
      enterInfo();
    });
  }

  function enterInfo() {
    V.view = 'info';
    V.draft = V.draft || {};
    if (!V.draft.bookingType) V.draft.bookingType = 'self';
    if (!V.draft.idType) V.draft.idType = 'idcard';
    if (!V.draft.gender) V.draft.gender = '女';
    if (!V.draft.source) V.draft.source = AX.SOURCES[0];
    if (!V.draft.serviceType) V.draft.serviceType = AX.SERVICE_TYPES[0];
    afterRender(() => initSignPad());
    render();
  }

  function initSignPad() {
    const canvas = document.getElementById('signCanvas');
    if (!canvas) return;
    V.signPad = UI.SignaturePad(canvas);
    // 若草稿有签名则回填提示
    const wrap = document.getElementById('signPad');
    if (wrap) {
      wrap.addEventListener('sign:change', e => {
        if (wrap.dataset) wrap.classList.toggle('has-ink', !e.detail.empty);
      });
    }
  }

  /* ---------------------------------------------------------
     提交预约
     --------------------------------------------------------- */

  function fieldError(el, msg) {
    el.setAttribute('aria-invalid', 'true');
    const field = el.closest('.field');
    if (!field) return;
    const old = field.querySelector('.field__error');
    if (old) old.remove();
    const err = document.createElement('span');
    err.className = 'field__error';
    err.innerHTML = `${icon('alert', 12)} ${U.esc(msg)}`;
    field.appendChild(err);
    return el;
  }

  function validateDraft(d) {
    const errs = [];
    const get = id => document.getElementById(id);

    if (!d.name || d.name.trim().length < 2) errs.push(fieldError(get('f-name'), '请填写真实姓名（至少 2 字）'));
    if (!d.age || Number(d.age) < 1 || Number(d.age) > 120) errs.push(fieldError(get('f-age'), '请填写有效年龄'));
    if (!d.phone || !/^1[3-9]\d{9}$/.test(d.phone)) errs.push(fieldError(get('f-phone'), '请填写 11 位有效手机号'));
    if (!d.idNo || d.idNo.trim().length < 6) errs.push(fieldError(get('f-idno'), '请填写证件号码'));
    if (d.idType === 'idcard' && d.idNo && !/^\d{17}[\dXx]$/.test(d.idNo.trim())) {
      errs.push(fieldError(get('f-idno'), '身份证号应为 18 位'));
    }
    if (!d.problem || d.problem.trim().length < 5) errs.push(fieldError(get('f-problem'), '请简要描述您的困扰（至少 5 字）'));

    if (d.bookingType === 'minor') {
      if (!d.guardianName || d.guardianName.trim().length < 2) errs.push(fieldError(get('g-name'), '请填写监护人姓名'));
      if (!d.guardianPhone || !/^1[3-9]\d{9}$/.test(d.guardianPhone)) errs.push(fieldError(get('g-phone'), '请填写监护人手机号'));
    }
    if (d.age && Number(d.age) < 18 && d.bookingType !== 'minor') {
      errs.push(fieldError(get('f-age'), '未满 18 周岁请选择「未成年人」并填写监护人'));
    }
    if (V.signPad && V.signPad.isEmpty()) {
      const wrap = document.getElementById('signPad');
      wrap.style.borderColor = 'var(--danger)';
      wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast('请先手写签名', 'danger');
      return false;
    }
    return errs.length === 0;
  }

  function submitBooking() {
    const d = Object.assign({}, V.draft, {
      date: V.pick.date,
      roomId: V.pick.room,
      slot: V.pick.slot
    });

    if (!validateDraft(d)) {
      toast('请检查标红的字段', 'danger');
      const first = content.querySelector('[aria-invalid="true"]');
      if (first) first.focus({ preventScroll: false });
      return;
    }

    // 知情同意书
    openConsent(() => {
      const res = ST.createAppointment(Object.assign({}, d, {
        signature: V.signPad ? V.signPad.toDataURL() : null,
        guardian: d.bookingType === 'minor' ? {
          name: d.guardianName, relation: d.guardianRelation, phone: d.guardianPhone
        } : null
      }));

      if (!res.ok) {
        if (res.code === 'BLACKLIST') {
          UI.modal({
            title: '暂不可预约',
            body: `<div class="notice-block notice-block--danger">${icon('shield', 15)}<div>${U.esc(res.message)}</div></div>
                   <p class="tiny muted" style="margin-top:12px">如有疑问，请联系驿站工作人员核实。</p>`,
            foot: `<button class="btn btn--primary" data-act="ok">我明白了</button>`,
            size: 'sm'
          }).el.querySelector('[data-act="ok"]').addEventListener('click', function () { this.closest('.modal-layer').querySelector('.modal__close').click(); });
          return;
        }
        toast(res.message, 'danger');
        return;
      }

      V.lastAppt = res.appointment;
      V.view = 'success';
      V.pick = null;
      V.draft = null;
      V.signPad = null;
      render();
      toast('预约成功，已发送确认短信', 'ok');
    });
  }

  function openConsent(onAgree) {
    const doc = ST.state.docs.consent;
    let checked = false;

    const m = UI.modal({
      title: doc.title,
      sub: `版本 ${doc.version} · 更新于 ${doc.updated}`,
      body: `<div class="doc-scroll">${doc.html}</div>
        <label class="choice" style="margin-top:14px;flex-direction:row;align-items:flex-start;gap:10px;padding:12px">
          <input type="checkbox" data-consent style="position:relative;opacity:1;width:18px;height:18px;margin-top:2px;accent-color:#0f6b5f;flex:none;pointer-events:auto">
          <span>
            <span class="choice__title" style="font-size:var(--t-sm)">我已完整阅读并同意上述条款</span>
            <span class="choice__desc">本人确认上述信息真实，并自愿接受心理咨询服务</span>
          </span>
        </label>`,
      foot: `<button class="btn" type="button" data-act="no">返回修改</button>
             <button class="btn btn--primary" type="button" data-act="yes" disabled>同意并提交预约</button>`,
      dismissible: false,
      autofocus: '[data-consent]'
    });

    const cb = m.el.querySelector('[data-consent]');
    const yes = m.el.querySelector('[data-act="yes"]');
    cb.addEventListener('change', () => {
      checked = cb.checked;
      yes.disabled = !checked;
    });
    m.el.querySelector('[data-act="no"]').addEventListener('click', () => m.close());
    yes.addEventListener('click', () => {
      if (!checked) return;
      m.close();
      onAgree();
    });
  }

  /* ---------------------------------------------------------
     打卡
     --------------------------------------------------------- */

  function openCheckin(apptId) {
    const a = ST.state.appointments.find(x => x.id === apptId);
    if (!a) return;
    const room = ST.room(a.roomId);
    const cfg = ST.state.config;

    const m = UI.modal({
      title: '现场打卡',
      sub: `${room.name} · ${a.slot} 开始`,
      size: 'sm',
      body: `
        <div id="geoBox" class="col" style="gap:12px">
          <div class="notice-block notice-block--brand" style="margin:0">
            ${icon('pin', 15)}
            <div>打卡需要获取您的位置，用于核验是否在<b>${room.name}</b>（围栏 ${cfg.roomFence} 米内）。
            位置仅用于本次签到，不会用于其他用途。</div>
          </div>
          <div id="geoStatus" class="tiny muted">点击「开始定位」获取当前位置</div>
          <div id="geoResult"></div>
          <div style="padding-top:2px">
            <button class="btn btn--sm btn--block" type="button" data-act="simulate">
              ${icon('sparkle', 13)} 使用演示定位（模拟在咨询室门口）
            </button>
            <p class="t2xs muted" style="margin-top:6px;line-height:1.6">
              正式环境请允许定位授权。若未携带手机，可由现场引导老师从后台确认到场。
            </p>
          </div>
        </div>`,
      foot: `<button class="btn" type="button" data-act="geo">开始定位</button>
             <button class="btn btn--primary" type="button" data-act="confirm" disabled>确认打卡</button>`,
      dismissible: true,
      autofocus: '[data-act="geo"]'
    });

    const statusEl = m.el.querySelector('#geoStatus');
    const resultEl = m.el.querySelector('#geoResult');
    const geoBtn = m.el.querySelector('[data-act="geo"]');
    const confirmBtn = m.el.querySelector('[data-act="confirm"]');
    const simBtn = m.el.querySelector('[data-act="simulate"]');
    let coords = null;
    const method = 'scan';

    function setStatus(html) { statusEl.innerHTML = html; }

    function applyMock() {
      coords = { lat: room.coord.lat + 0.0004, lng: room.coord.lng + 0.0003 };
      const dist = AX.haversine(coords, room.coord);
      setStatus('已使用演示定位');
      resultEl.innerHTML = `<div class="notice-block notice-block--brand" style="margin:0">
        ${icon('checkCircle', 15)}
        <div>距离 ${U.esc(room.name)} 约 <b>${Math.round(dist)}</b> 米，在签到范围内，可以打卡。</div>
      </div>`;
      confirmBtn.disabled = false;
    }

    simBtn.addEventListener('click', applyMock);

    geoBtn.addEventListener('click', () => {
      if (!navigator.geolocation) {
        setStatus('当前浏览器不支持定位，可使用演示定位或联系引导老师。');
        return;
      }
      geoBtn.disabled = true;
      geoBtn.innerHTML = `<span class="btn__spinner"></span>定位中`;
      setStatus('正在获取定位…');

      navigator.geolocation.getCurrentPosition(
        pos => {
          coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          const dist = AX.haversine(coords, room.coord);
          const inFence = dist <= cfg.roomFence;
          setStatus(`定位成功，精度约 ${Math.round(pos.coords.accuracy || 0)} 米`);
          resultEl.innerHTML = `<div class="notice-block ${inFence ? 'notice-block--brand' : 'notice-block--danger'}" style="margin:0">
            ${icon(inFence ? 'checkCircle' : 'alert', 15)}
            <div>距离 ${U.esc(room.name)} 约 <b>${Math.round(dist)}</b> 米，
            ${inFence ? '在签到范围内，可以打卡。' : `超出 ${cfg.roomFence} 米签到范围，请到达现场后重试。`}</div>
          </div>`;
          confirmBtn.disabled = !inFence;
          geoBtn.disabled = false;
          geoBtn.innerHTML = `${icon('refresh', 14)} 重新定位`;
        },
        err => {
          setStatus('定位不可用：' + (err.code === 1 ? '您拒绝了位置授权' : err.message || '无法获取位置'));
          geoBtn.disabled = false;
          geoBtn.innerHTML = `${icon('refresh', 14)} 重试定位`;
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
      );
    });

    confirmBtn.addEventListener('click', () => {
      const res = ST.checkin(apptId, { method, coords });
      m.close();
      if (!res.ok) {
        toast(res.message, 'danger');
        return;
      }
      if (res.late) {
        UI.modal({
          title: '已记为爽约',
          size: 'sm',
          body: `<div class="notice-block notice-block--danger" style="margin:0">
              ${icon('alert', 15)}<div>${U.esc(res.message)}</div></div>
            ${res.blacklisted ? `<p class="tiny" style="margin-top:12px;color:var(--danger)">
              您的证件号已进入黑名单观察期，${U.esc(res.blacklisted.endAt)} 后可恢复预约。</p>` : `
            <p class="tiny muted" style="margin-top:12px">
              近 3 个月累计爽约 ${res.strikes.noshow} 次。累计 2 次将进入黑名单，3 个月内不可预约。</p>`}`,
          foot: `<button class="btn btn--primary" data-act="ok">知道了</button>`
        }).el.querySelector('[data-act="ok"]').addEventListener('click', function () {
          this.closest('.modal-layer').querySelector('.modal__close').click();
        });
      } else {
        toast('打卡成功', 'ok');
      }
      render({ scroll: false });
    });
  }

  /* ---------------------------------------------------------
     取消
     --------------------------------------------------------- */

  function askCancel(apptId) {
    const a = ST.state.appointments.find(x => x.id === apptId);
    if (!a) return;
    const hours = (U.dateTime(a.date, a.slot).getTime() - Date.now()) / 3600000;
    const willCount = hours < ST.state.config.cancelHours;

    UI.confirm({
      title: '取消这次预约？',
      message: `距开始约 ${Math.max(0, Math.round(hours))} 小时。
        ${willCount
          ? `不足 ${ST.state.config.cancelHours} 小时，本次将计入「未提前取消」次数。`
          : `已超过 ${ST.state.config.cancelHours} 小时，本次取消不计入爽约。`}`,
      confirmText: '确认取消',
      cancelText: '保留预约',
      danger: willCount
    }).then(ok => {
      if (!ok) return;
      const res = ST.cancelAppointment(apptId);
      if (!res.ok) { toast(res.message, 'danger'); return; }

      let extra = '';
      if (res.blacklisted) {
        extra = `<p class="tiny" style="margin-top:12px;color:var(--danger)">
          您的证件号已进入黑名单观察期，${U.esc(res.blacklisted.endAt)} 后方可再次预约。</p>`;
      } else if (res.lateCancel) {
        extra = `<p class="tiny muted" style="margin-top:12px">
          近 3 个月已累计临时取消 ${res.strikes.lateCancel} 次，累计 3 次将进入黑名单。</p>`;
      }

      UI.modal({
        title: res.lateCancel ? '已取消（计次）' : '已取消预约',
        size: 'sm',
        body: `<div class="notice-block ${res.lateCancel ? '' : 'notice-block--brand'}" style="margin:0">
            ${icon(res.lateCancel ? 'alert' : 'checkCircle', 15)}
            <div>${U.esc(res.message)}</div></div>${extra}`,
        foot: `<button class="btn btn--primary" data-act="ok">知道了</button>`
      }).el.querySelector('[data-act="ok"]').addEventListener('click', function () {
        this.closest('.modal-layer').querySelector('.modal__close').click();
      });

      render({ scroll: false });
    });
  }

  /* ---------------------------------------------------------
     评价
     --------------------------------------------------------- */

  function openEvaluate(apptId) {
    const a = ST.state.appointments.find(x => x.id === apptId);
    if (!a) return;
    const counselor = ST.counselor(a.counselorId);
    const TAGS = ['耐心倾听', '专业清晰', '环境舒适', '准时守约', '有启发', '需要改进'];
    let rating = 5;
    let picked = new Set();

    const m = UI.modal({
      title: '服务评价',
      sub: `${a.date} ${a.slot}${counselor ? ' · ' + counselor.name : ''}`,
      body: `
        <div style="text-align:center;padding:6px 0 2px">
          <p class="tiny muted" style="margin-bottom:10px">本次咨询体验如何？</p>
          <div class="stars" role="radiogroup" aria-label="评分">
            ${[1, 2, 3, 4, 5].map(i => `
              <button class="star ${i <= rating ? 'is-on' : ''}" data-star="${i}" type="button"
                role="radio" aria-checked="${i === rating}" aria-label="${i} 星">
                <svg viewBox="0 0 24 24"><path d="m12 3.4 2.5 5.2 5.6.8-4 4 .9 5.7-5-2.8-5 2.8.9-5.7-4-4 5.6-.8L12 3.4Z"/></svg>
              </button>`).join('')}
          </div>
          <p class="tiny" data-rating-text style="margin-top:8px;font-weight:600;color:var(--brand)">非常满意</p>
        </div>

        <div class="row row--wrap" style="margin:16px 0 14px;gap:6px" data-tags>
          ${TAGS.map(t => `<button class="chip" type="button" data-tag="${t}">${t}</button>`).join('')}
        </div>

        <div class="field">
          <label class="field__label" for="ev-text">想对咨询师说（选填）</label>
          <textarea class="textarea" id="ev-text" maxlength="300"
            placeholder="您的反馈会帮助我们把服务做得更好"></textarea>
        </div>`,
      foot: `<button class="btn" type="button" data-act="later">稍后再说</button>
             <button class="btn btn--primary" type="button" data-act="post">提交评价</button>`
    });

    const texts = { 1: '很不满意', 2: '不太满意', 3: '一般', 4: '满意', 5: '非常满意' };
    const textEl = m.el.querySelector('[data-rating-text]');

    m.el.querySelectorAll('[data-star]').forEach(btn => {
      btn.addEventListener('click', () => {
        rating = Number(btn.dataset.star);
        m.el.querySelectorAll('[data-star]').forEach(b => {
          b.classList.toggle('is-on', Number(b.dataset.star) <= rating);
          b.setAttribute('aria-checked', String(Number(b.dataset.star) === rating));
        });
        textEl.textContent = texts[rating];
      });
    });

    m.el.querySelectorAll('[data-tag]').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.tag;
        if (picked.has(t)) { picked.delete(t); btn.setAttribute('aria-pressed', 'false'); }
        else { picked.add(t); btn.setAttribute('aria-pressed', 'true'); }
      });
    });

    m.el.querySelector('[data-act="later"]').addEventListener('click', () => {
      m.close();
      toast('可稍后在「我的预约」中补充评价');
    });

    m.el.querySelector('[data-act="post"]').addEventListener('click', () => {
      const res = ST.submitEvaluation(apptId, rating, [...picked], m.el.querySelector('#ev-text').value.trim());
      if (!res.ok) { toast(res.message, 'danger'); return; }
      m.close();
      toast('感谢您的反馈', 'ok');
      if (V.view === 'detail') render({ scroll: false });
      else render({ scroll: false });
    });
  }

  /* ---------------------------------------------------------
     咨询师简介
     --------------------------------------------------------- */

  function openCounselor(id) {
    const c = ST.counselor(id);
    if (!c) return;
    const shifts = ST.state.schedules
      .filter(s => s.counselorId === id)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);

    UI.modal({
      title: c.name,
      sub: `${c.title} · 从业 ${c.years} 年`,
      body: `
        <div class="row" style="gap:14px;margin-bottom:14px">
          <div class="counselor-card__av" style="width:52px;height:52px;font-size:var(--t-lg);margin:0">${U.esc(initial(c.name))}</div>
          <div>
            <div class="row row--wrap" style="gap:5px">
              ${c.tags.map(t => `<span class="badge badge--brand badge--plain">${U.esc(t)}</span>`).join('')}
            </div>
          </div>
        </div>
        <p class="tiny" style="line-height:1.8;color:var(--ink-2)">
          ${U.esc(c.name)}咨询师擅长${c.tags.join('、')}等议题，累计个案时长超过 ${c.years * 400} 小时，
          接受定期督导与个人体验，遵循专业伦理规范。
        </p>
        <div class="detail-block">
          <div class="detail-block__t">近期值班</div>
          ${shifts.length ? shifts.map(s => `
            <div class="row row--between" style="padding:4px 0">
              <span class="tiny">${U.esc(s.date)} ${U.weekCN(U.parse(s.date))}</span>
              <span class="tiny strong">${s.shift === 'morning' ? '上午 9:00–13:00' : '下午 13:00–21:00'}</span>
            </div>`).join('') : '<p class="tiny muted">暂无排班信息</p>'}
        </div>
        <p class="t2xs muted" style="margin-top:12px">
          预约时暂不指定咨询师，由驿站根据诉求与排班为您匹配。
        </p>`,
      foot: `<button class="btn btn--primary" data-act="ok">知道了</button>`
    }).el.querySelector('[data-act="ok"]').addEventListener('click', function () {
      this.closest('.modal-layer').querySelector('.modal__close').click();
    });
  }

  /* ---------------------------------------------------------
     提醒中心
     --------------------------------------------------------- */

  function openReminders() {
    const list = ST.state.notices.slice(0, 12);
    const appts = ST.myAppointments().filter(a => ['confirmed', 'pending', 'arrived'].includes(a.status));

    const generated = [];
    appts.forEach(a => {
      const dt = U.dateTime(a.date, a.slot);
      const h = (dt.getTime() - Date.now()) / 3600000;
      if (h > 0 && h <= 24) {
        generated.push({
          icon: 'bell', cls: 'brand',
          title: '咨询即将开始',
          body: `${dateLabel(a.date)} ${a.slot}，${ST.room(a.roomId).name}。请提前 10 分钟到达，避免爽约。`,
          at: `${Math.round(h)} 小时前推送`
        });
      }
      if (a.status === 'done' && !ST.state.evaluations.some(e => e.apptId === a.id)) {
        generated.push({
          icon: 'star', cls: 'accent',
          title: '邀请您填写服务评价',
          body: `${a.date} 的咨询已结束，您的反馈对我们很重要。`,
          at: '咨询结束后推送'
        });
      }
    });

    const items = [...generated, ...list.map(n => ({
      icon: n.type === 'crisis' ? 'alert' : 'send',
      cls: n.type === 'crisis' ? 'danger' : 'brand',
      title: n.title || '系统通知',
      body: n.body || '',
      at: n.at || ''
    }))];

    UI.modal({
      title: '提醒与通知',
      sub: '小程序订阅消息 / 短信双通道',
      body: items.length ? `<div class="col" style="gap:0">${items.map(it => `
        <div class="row" style="align-items:flex-start;gap:11px;padding:12px 0;border-bottom:1px solid var(--line)">
          <span class="list-item__icon" style="background:var(--${it.cls}-soft);color:var(--${it.cls})">${icon(it.icon, 15)}</span>
          <div style="flex:1;min-width:0">
            <div style="font-size:var(--t-sm);font-weight:600">${U.esc(it.title)}</div>
            <div class="tiny muted" style="margin-top:2px;line-height:1.6">${U.esc(it.body)}</div>
            ${it.at ? `<div class="t2xs muted" style="margin-top:4px">${U.esc(it.at)}</div>` : ''}
          </div>
        </div>`).join('')}</div>`
        : `<div class="empty"><div class="empty__icon">${icon('bell', 22)}</div>
           <div class="empty__title">暂无提醒</div>
           <div class="empty__text">预约成功后，提醒会显示在这里</div></div>`,
      foot: `<button class="btn btn--primary" data-act="ok">关闭</button>`
    }).el.querySelector('[data-act="ok"]').addEventListener('click', function () {
      this.closest('.modal-layer').querySelector('.modal__close').click();
    });
  }

  /* ---------------------------------------------------------
     帮助 / 隐私
     --------------------------------------------------------- */

  function openHelp() {
    UI.modal({
      title: '联系我们',
      size: 'sm',
      body: `
        <div class="detail-block" style="margin-top:0">
          <div class="detail-block__t">驿站地址</div>
          <p class="tiny">安心驿站 · 2 层（1号咨询室东侧 / 2号咨询室西侧）</p>
        </div>
        <div class="detail-block">
          <div class="detail-block__t">服务时间</div>
          <p class="tiny">每日 9:00–21:00（12:00–13:00、18:00–19:00 休息）</p>
        </div>
        <div class="detail-block">
          <div class="detail-block__t">联系电话</div>
          <p class="tiny mono">010-8888 6666</p>
        </div>
        <div class="notice-block notice-block--danger" style="margin-top:14px">
          ${icon('alert', 15)}
          <div>如遇紧急心理危机，请立即拨打全国心理援助热线 <b>12356</b>，或前往就近医院急诊。</div>
        </div>`,
      foot: `<button class="btn btn--primary" data-act="ok">知道了</button>`
    }).el.querySelector('[data-act="ok"]').addEventListener('click', function () {
      this.closest('.modal-layer').querySelector('.modal__close').click();
    });
  }

  function openPrivacy() {
    UI.modal({
      title: '隐私与信息安全',
      body: `
        <div class="doc-scroll" style="max-height:50vh">
          <h4>信息收集范围</h4>
          <p>我们仅收集开展咨询服务所必需的信息：姓名、性别、年龄、联系方式、证件号码、咨询诉求与手写签名。</p>
          <h4>存储与加密</h4>
          <p>证件号、手机号等敏感字段在服务端加密存储，管理后台默认脱敏展示（如 <span class="mono">1101**********0121</span>），
          导出操作留存审计日志。</p>
          <h4>访问权限</h4>
          <p>咨询师仅可查看本人排班对应的预约与来访信息；引导师仅可查看当日到场名单；管理员按角色授权访问。</p>
          <h4>您的权利</h4>
          <p>您可随时要求查阅、更正或删除您的登记信息，也可撤回对咨询记录的授权。请联系驿站工作人员办理。</p>
        </div>`,
      foot: `<button class="btn btn--primary" data-act="ok">我知道了</button>`
    }).el.querySelector('[data-act="ok"]').addEventListener('click', function () {
      this.closest('.modal-layer').querySelector('.modal__close').click();
    });
  }

  function openDoc(key, readonly) {
    const doc = ST.state.docs[key];
    UI.modal({
      title: doc.title,
      sub: `版本 ${doc.version} · 更新于 ${doc.updated}`,
      body: `<div class="doc-scroll">${doc.html}</div>`,
      foot: `<button class="btn btn--primary" data-act="ok">我已阅读</button>`
    }).el.querySelector('[data-act="ok"]').addEventListener('click', function () {
      this.closest('.modal-layer').querySelector('.modal__close').click();
    });
  }

  /* ---------------------------------------------------------
     启动
     --------------------------------------------------------- */

  render({ instant: true });

  // 暴露给调试
  window.__anxin = { V, render };

})();
