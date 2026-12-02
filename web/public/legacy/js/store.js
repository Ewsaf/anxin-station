/* ============================================================
   安心驿站 · 数据层与业务规则引擎
   - 无后端，localStorage 持久化（不可用时降级为内存）
   - 覆盖：时段生成 / 预约唯一性 / 黑名单 / 爽约判定 / 统计聚合
   ============================================================ */

(function (global) {
  'use strict';

  /* ---------------------------------------------------------
     1. 工具
     --------------------------------------------------------- */

  const pad = n => String(n).padStart(2, '0');

  const util = {
    pad,

    /** Date -> 'YYYY-MM-DD'（本地时区，不用 toISOString 避免时区漂移） */
    key(d) {
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    },

    /** 'YYYY-MM-DD' -> Date（本地 00:00） */
    parse(s) {
      const [y, m, d] = s.split('-').map(Number);
      return new Date(y, m - 1, d);
    },

    addDays(d, n) {
      const x = new Date(d.getTime());
      x.setDate(x.getDate() + n);
      return x;
    },

    addMonths(d, n) {
      const x = new Date(d.getTime());
      x.setMonth(x.getMonth() + n);
      return x;
    },

    today() {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      return d;
    },

    /** 'HH:mm' -> 分钟数 */
    toMin(hhmm) {
      const [h, m] = hhmm.split(':').map(Number);
      return h * 60 + m;
    },

    /** 分钟数 -> 'HH:mm' */
    toHHMM(min) {
      return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
    },

    /** 组合日期 + 时间 -> Date */
    dateTime(dateStr, hhmm) {
      const d = util.parse(dateStr);
      const [h, m] = hhmm.split(':').map(Number);
      d.setHours(h, m, 0, 0);
      return d;
    },

    weekCN(d) {
      return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
    },

    monthDay(d) {
      return { m: d.getMonth() + 1, d: d.getDate() };
    },

    /** 相对今天的天数差（今天 = 0） */
    dayDiff(dateStr) {
      const a = util.parse(dateStr).getTime();
      const b = util.today().getTime();
      return Math.round((a - b) / 86400000);
    },

    /** 当前时刻 -> 'YYYY-MM-DD HH:mm'（本地时区） */
    nowStr() {
      const d = new Date();
      return `${util.key(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    },

    /** 脱敏：身份证/手机号 */
    maskId(s) {
      if (!s) return '—';
      if (s.length <= 8) return s.slice(0, 2) + '***' + s.slice(-2);
      return s.slice(0, 4) + '*'.repeat(Math.max(4, s.length - 8)) + s.slice(-4);
    },

    maskPhone(s) {
      if (!s || s.length < 7) return s || '—';
      return s.slice(0, 3) + '****' + s.slice(-4);
    },

    esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      })[c]);
    },

    /** 稳定伪随机（种子） */
    rng(seed) {
      let a = seed >>> 0;
      return function () {
        a += 0x6D2B79F5;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },

    uid(prefix) {
      return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    },

    debounce(fn, ms) {
      let t;
      return function (...args) {
        clearTimeout(t);
        t = setTimeout(() => fn.apply(this, args), ms);
      };
    },

    csv(rows, filename) {
      const bom = '\uFEFF';
      const body = rows.map(r => r.map(c => {
        const v = c == null ? '' : String(c);
        return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      }).join(',')).join('\r\n');
      const blob = new Blob([bom + body], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
    },

    download(filename, text, mime) {
      const blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
    }
  };

  /* ---------------------------------------------------------
     2. 持久化
     --------------------------------------------------------- */

  const KEY = 'anxin.station.v2';

  const storage = (() => {
    let ok = true;
    try {
      localStorage.setItem('__t', '1');
      localStorage.removeItem('__t');
    } catch (e) {
      ok = false;
    }
    let mem = null;
    return {
      read() {
        if (!ok) return mem;
        try {
          const raw = localStorage.getItem(KEY);
          return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
      },
      write(data) {
        if (!ok) { mem = data; return; }
        try {
          localStorage.setItem(KEY, JSON.stringify(data));
        } catch (e) {
          // 容量超限（签名图片较大）-> 降级为内存
          ok = false;
          mem = data;
        }
      },
      reset() {
        if (!ok) { mem = null; return; }
        try { localStorage.removeItem(KEY); } catch (e) {}
      }
    };
  })();

  /* ---------------------------------------------------------
     3. 常量
     --------------------------------------------------------- */

  const ROOMS = [
    { id: 'r1', name: '1号咨询室', short: '2 层 · 东侧', address: '安心驿站 2 层 · 东侧', coord: { lat: 39.9087, lng: 116.3975 }, fence: 200 },
    { id: 'r2', name: '2号咨询室', short: '2 层 · 西侧', address: '安心驿站 2 层 · 西侧', coord: { lat: 39.9089, lng: 116.3969 }, fence: 200 }
  ];

  // 默认咨询师（即值班人员）种子数据。真实档案以 state.counselors 为准，可在后台增删改。
  const DEFAULT_COUNSELORS = [
    { id: 'c1', name: '陈静', title: '国家二级心理咨询师', years: 9, tags: ['情绪压力', '亲密关系'], public: true, status: 'active', wecomChat: '授权人', email: '', phone: '' },
    { id: 'c2', name: '林川', title: '临床心理学硕士', years: 6, tags: ['青少年', '学业焦虑'], public: true, status: 'active', wecomChat: '', email: '', phone: '' },
    { id: 'c3', name: '苏眠', title: '注册心理师', years: 11, tags: ['创伤修复', '睡眠障碍'], public: false, status: 'active', wecomChat: '', email: '', phone: '' },
    { id: 'c4', name: '何岸', title: '婚姻家庭治疗师', years: 7, tags: ['家庭关系', '亲子沟通'], public: true, status: 'active', wecomChat: '', email: '', phone: '' }
  ];

  /** 规范化咨询师档案：补齐字段、兼容旧数据 */
  function normalizeCounselors(list) {
    if (!Array.isArray(list)) return JSON.parse(JSON.stringify(DEFAULT_COUNSELORS));
    return list
      .filter(c => c && typeof c === 'object')
      .map((c, idx) => ({
        id: String(c.id || util.uid('cs')),
        name: String(c.name || `咨询师 ${idx + 1}`),
        title: String(c.title || ''),
        years: Number(c.years || 0),
        tags: Array.isArray(c.tags) ? c.tags.map(t => String(t)).filter(Boolean) : [],
        public: c.public !== false,
        status: c.status === 'disabled' ? 'disabled' : 'active',
        wecomChat: String(c.wecomChat || ''),
        email: String(c.email || ''),
        phone: String(c.phone || '')
      }));
  }

  /** 当前生效的咨询师列表（服务端权威状态优先） */
  function getCounselors() {
    return (state && Array.isArray(state.counselors))
      ? state.counselors
      : DEFAULT_COUNSELORS;
  }

  const STATUS = {
    pending:   { label: '待确认', cls: 'warn' },
    confirmed: { label: '已确认', cls: 'info' },
    arrived:   { label: '已到访', cls: 'ok' },
    done:      { label: '已完成', cls: 'brand' },
    noshow:    { label: '爽约',   cls: 'danger' },
    cancelled: { label: '已取消', cls: 'muted' }
  };

  const CRISIS = {
    low:    { label: '低危', cls: 'ok' },
    mid:    { label: '中危', cls: 'warn' },
    high:   { label: '高危', cls: 'danger' }
  };

  const SOURCES = ['朋友推荐', '社区宣传', '网络搜索', '医院转介', '学校转介', '其他'];
  const SERVICE_TYPES = ['个体咨询', '伴侣咨询', '家庭咨询', '团体辅导'];

  /* 默认后台配置 */
  const DEFAULT_CONFIG = {
    advanceDays: 7,            // 提前开放天数
    openTime: '09:00',
    closeTime: '21:00',
    duration: 50,              // 单次时长（分钟）
    gap: 10,                   // 间隔（分钟）
    blocked: [                 // 屏蔽时段（午休 / 晚休）
      { start: '12:00', end: '13:00' },
      { start: '18:00', end: '19:00' }
    ],
    noticeSeconds: 3,          // 须知强制阅读秒数
    lateMinutes: 15,           // 超时爽约阈值
    cancelHours: 12,           // 提前取消免计次
    blacklistMonths: 3,
    blacklistNoshow: 2,        // 3 个月内爽约次数阈值
    blacklistLateCancel: 3,    // 3 个月内临时取消次数阈值
    showServiceType: true,
    showCounselor: true,
    holidayBlock: false,
    roomFence: 200,
    maxScheduleCapacity: 3   // 单个时段可约容量上限
  };

  const DEFAULT_DOCS = {
    notice: {
      version: 'v2.3',
      updated: '2026-09-01',
      title: '预约须知',
      html: `
        <h4>一、关于预约</h4>
        <ol>
          <li>每日开放时段为 <b>9:00–21:00</b>，12:00–13:00、18:00–19:00 为休息时段，不设咨询。</li>
          <li>单次咨询时长 50 分钟，请您提前 10 分钟到达驿站。</li>
          <li>可预约时间提前 <b>7 天</b>开放，约满即止。</li>
        </ol>
        <h4>二、关于到场</h4>
        <ol>
          <li>到达现场后请扫描咨询室门口的签到码完成打卡，打卡需授权定位。</li>
          <li>预约开始后 <b>15 分钟</b>内未完成打卡，系统将自动记为一次爽约。</li>
          <li>如未携带手机，可请现场引导老师协助确认到场。</li>
        </ol>
        <h4>三、关于取消</h4>
        <ol>
          <li>请至少提前 <b>12 小时</b>取消预约，以便将时段留给其他来访者。</li>
          <li>提前 12 小时以上取消，不计入爽约记录。</li>
        </ol>
        <h4>四、关于爽约与黑名单</h4>
        <ol>
          <li>3 个月内累计 2 次爽约，或累计 3 次未提前 12 小时取消，将进入黑名单观察期。</li>
          <li>黑名单期内 <b>3 个月不可预约</b>，期满自动解除。黑名单按证件号约束。</li>
        </ol>
        <h4>五、隐私保护</h4>
        <p>您在登记中填写的全部信息仅用于咨询服务的开展，驿站将依照《个人信息保护法》对敏感信息加密存储，未经您书面同意不会向任何第三方披露。</p>
      `
    },
    consent: {
      version: 'v2.1',
      updated: '2026-09-01',
      title: '知情同意书',
      html: `
        <h4>一、服务性质</h4>
        <p>心理咨询是一种以谈话为主要形式的专业助人服务，旨在帮助来访者更好地理解自身处境、情绪与人际关系。它不是医疗诊断，也不能替代精神科医生的药物治疗。</p>
        <h4>二、保密原则</h4>
        <p>咨询师对您在咨询中陈述的一切内容负有保密义务。以下情形为保密例外：</p>
        <ol>
          <li>您有明确的自伤、自杀计划或行为；</li>
          <li>您有伤害他人的明确意图或计划；</li>
          <li>涉及未成年人、老年人受到虐待或忽视；</li>
          <li>法律法规另有规定，或司法机关依法调取。</li>
        </ol>
        <h4>三、您的权利</h4>
        <ol>
          <li>您有权了解咨询师的专业资质与受训背景；</li>
          <li>您有权在任何阶段终止咨询，无需说明理由；</li>
          <li>您有权要求更换咨询师；</li>
          <li>您有权查阅、更正您的登记信息。</li>
        </ol>
        <h4>四、风险提示</h4>
        <p>在咨询过程中，触及过往经历可能带来暂时的情绪波动。如出现强烈不适，请及时告知咨询师，我们会共同调整节奏或提供转介建议。</p>
        <h4>五、记录与录音</h4>
        <p>咨询师会撰写必要的陪伴记录用于服务质量管理，记录仅限授权人员查阅。除经您书面同意，咨询过程不进行录音录像。</p>
        <p style="margin-top:14px;padding-top:12px;border-top:1px dashed #d8d0c3;color:#7d918c;font-size:12px">
          版本 v2.1 · 更新于 2026-09-01 · 提交预约即表示您已阅读并同意上述全部条款
        </p>
      `
    },
    recordTip: {
      version: 'v1.2',
      updated: '2026-09-12',
      title: '陪伴记录提醒',
      html: `<p>请在本节咨询结束后 <b>24 小时内</b>完成陪伴记录。</p>
             <p>记录应聚焦于：来访者主诉、咨询过程中的关键互动、危机风险评估、下次咨询建议。请勿记录与咨询无关的个人评价。</p>
             <p>如评估为「高危」，系统将即时通知值班管理员，请务必如实填写。</p>`
    },
    scale: {
      title: '咨询前心理状态自评',
      html: `<p>咨询即将开始，请用 1 分钟完成以下自评，帮助咨询师更快了解您当前的状态。</p>
             <p class="tiny muted">（正式环境中此处为可配置量表题目，支持单选 / 滑动评分 / 多选）</p>`
    }
  };

  /* ---------------------------------------------------------
     4. 时段引擎
     --------------------------------------------------------- */

  function buildSlots(cfg) {
    cfg = cfg || state.config;
    const out = [];
    const start = util.toMin(cfg.openTime);
    const close = util.toMin(cfg.closeTime);
    const step = cfg.duration + cfg.gap;
    const blocks = (cfg.blocked || []).map(b => [util.toMin(b.start), util.toMin(b.end)]);

    for (let t = start; t + cfg.duration <= close; t += step) {
      const s = util.toHHMM(t);
      const e = util.toHHMM(t + cfg.duration);
      const overlap = blocks.some(([bs, be]) => t < be && (t + cfg.duration) > bs);
      if (overlap) continue;
      out.push({ start: s, end: e, minutes: cfg.duration, index: out.length });
    }
    return out;
  }

  /** 某房间某日某时段是否被占用 */
  function slotTaken(roomId, date, start) {
    return state.appointments.some(a =>
      a.roomId === roomId && a.date === date && a.slot === start &&
      ['pending', 'confirmed', 'arrived', 'done'].includes(a.status)
    );
  }

  /** 某时段是否已过（今天） */
  function slotPast(date, start) {
    const dt = util.dateTime(date, start);
    return dt.getTime() <= Date.now();
  }

  /** 可约日期列表 */
  function availableDates(limit) {
    const n = limit || state.config.advanceDays;
    const out = [];
    const t = util.today();
    for (let i = 0; i < n; i++) {
      const d = util.addDays(t, i);
      out.push(util.key(d));
    }
    return out;
  }

  /* ---------------------------------------------------------
     5. 黑名单与爽约规则
     --------------------------------------------------------- */

  /** 统计某证件号近 N 个月内的爽约 / 临时取消次数 */
  function strikeCount(idNo) {
    const since = util.key(util.addMonths(util.today(), -state.config.blacklistMonths));
    const list = state.appointments.filter(a => a.idNo === idNo && a.date >= since);
    return {
      noshow: list.filter(a => a.status === 'noshow').length,
      lateCancel: list.filter(a => a.status === 'cancelled' && a.lateCancel).length
    };
  }

  /** 是否处于黑名单 */
  function blacklistState(idNo) {
    const rec = state.blacklist.find(b => b.idNo === idNo && b.status === 'active');
    if (!rec) return { blocked: false, rec: null };
    const end = util.parse(rec.endAt);
    if (end.getTime() <= util.today().getTime()) {
      rec.status = 'expired';
      persist();
      return { blocked: false, rec: null };
    }
    return { blocked: true, rec };
  }

  /** 触发检查：满足条件则拉黑 */
  function evaluateBlacklist(appt) {
    const idNo = appt.idNo;
    if (!idNo) return null;
    const s = strikeCount(idNo);
    const cfg = state.config;
    const hit = s.noshow >= cfg.blacklistNoshow || s.lateCancel >= cfg.blacklistLateCancel;
    if (!hit) return null;
    if (state.blacklist.some(b => b.idNo === idNo && b.status === 'active')) return null;

    const rec = {
      id: util.uid('bl'),
      idNo,
      name: appt.name,
      phone: appt.phone,
      startAt: util.key(util.today()),
      endAt: util.key(util.addMonths(util.today(), cfg.blacklistMonths)),
      reason: s.noshow >= cfg.blacklistNoshow
        ? `${cfg.blacklistMonths} 个月内累计 ${s.noshow} 次爽约`
        : `${cfg.blacklistMonths} 个月内累计 ${s.lateCancel} 次未提前 ${cfg.cancelHours} 小时取消`,
      noshow: s.noshow,
      lateCancel: s.lateCancel,
      status: 'active',
      auto: true
    };
    state.blacklist.unshift(rec);
    return rec;
  }

  /* ---------------------------------------------------------
     6. 状态
     --------------------------------------------------------- */

  let state = null;

  function persist() {
    storage.write(state);
    if (global.__ANXIN_REMOTE_PERSIST__) global.__ANXIN_REMOTE_PERSIST__(state);
  }

  /* ---------------------------------------------------------
     7. 种子数据
     --------------------------------------------------------- */

  const SEED_PEOPLE = [
    { name: '周晓棠', gender: '女', age: 28, phone: '13801370101', idNo: '110101199803120121' },
    { name: '李维安', gender: '男', age: 34, phone: '13901390202', idNo: '110101199205080233' },
    { name: '陈默', gender: '男', age: 22, phone: '13701460303', idNo: '110101200405170345' },
    { name: '苏雨桐', gender: '女', age: 19, phone: '13601530404', idNo: '110101200707220456' },
    { name: '黄立诚', gender: '男', age: 45, phone: '13501620505', idNo: '110101198103190567' },
    { name: '吴嘉怡', gender: '女', age: 31, phone: '13401710606', idNo: '110101199511260678' },
    { name: '郑柏舟', gender: '男', age: 27, phone: '13301800707', idNo: '110101199906030789' },
    { name: '何知微', gender: '女', age: 24, phone: '13201900808', idNo: '110101200209140890' },
    { name: '林沐阳', gender: '男', age: 38, phone: '13101100909', idNo: '110101198807250901' },
    { name: '赵清和', gender: '女', age: 16, phone: '13001201010', idNo: '110101201003060112' },
    { name: '孙嘉禾', gender: '女', age: 52, phone: '15901301111', idNo: '110101197408120223' },
    { name: '马叙白', gender: '男', age: 29, phone: '15801401212', idNo: '110101199701010334' }
  ];

  const PROBLEMS = [
    '最近工作压力很大，晚上总是睡不着，白天注意力也集中不了。',
    '和伴侣频繁争吵，感觉沟通已经完全失效，想找到改善的方法。',
    '孩子进入青春期后不愿交流，成绩下滑，我很焦虑。',
    '持续的情绪低落，对以前喜欢的事情都提不起兴趣。',
    '在人际场合容易紧张、心慌，想了解如何缓解。',
    '经历了亲人离世，至今难以走出来。',
    '职业转型期，对未来方向感到迷茫和不安。',
    '考前焦虑明显，一进考场就手脚发凉。'
  ];

  function seedState() {
    const rnd = util.rng(20261126);
    const appts = [];

    const today = util.today();
    const slots = buildSlots(DEFAULT_CONFIG);

    // 过去 13 天 + 未来 8 天
    for (let off = -13; off <= 8; off++) {
      const d = util.addDays(today, off);
      const dateStr = util.key(d);
      if (d.getDay() === 0) continue; // 周日闭馆

      const count = 2 + Math.floor(rnd() * 4);
      const used = new Set();

      for (let i = 0; i < count; i++) {
        const room = ROOMS[Math.floor(rnd() * 2)];
        const slot = slots[Math.floor(rnd() * slots.length)];
        const key = room.id + slot.start;
        if (used.has(key)) continue;
        used.add(key);

        const person = SEED_PEOPLE[Math.floor(rnd() * SEED_PEOPLE.length)];
        const counselor = getCounselors()[Math.floor(rnd() * getCounselors().length)];
        const isMinor = person.age < 18;

        let status;
        if (off < 0) {
          const r = rnd();
          status = r < 0.72 ? 'done' : r < 0.86 ? 'noshow' : 'cancelled';
        } else if (off === 0) {
          status = rnd() < 0.5 ? 'arrived' : 'confirmed';
        } else {
          status = rnd() < 0.75 ? 'confirmed' : 'pending';
        }

        const appt = {
          id: 'A' + (1000 + appts.length),
          date: dateStr,
          slot: slot.start,
          endSlot: slot.end,
          roomId: room.id,
          counselorId: counselor.id,
          userId: 'U' + (100 + SEED_PEOPLE.indexOf(person)),
          name: person.name,
          gender: person.gender,
          age: person.age,
          phone: person.phone,
          idType: 'idcard',
          idNo: person.idNo,
          isMinor,
          guardian: isMinor ? { name: '赵敏（母亲）', phone: '13001209999', relation: '母亲' } : null,
          bookingType: isMinor ? 'minor' : (rnd() < 0.15 ? 'proxy' : 'self'),
          source: SOURCES[Math.floor(rnd() * SOURCES.length)],
          serviceType: SERVICE_TYPES[Math.floor(rnd() * SERVICE_TYPES.length)],
          problem: PROBLEMS[Math.floor(rnd() * PROBLEMS.length)],
          signature: null,
          status,
          createdAt: util.key(util.addDays(d, -2 - Math.floor(rnd() * 5))) + ' 10:' + pad(Math.floor(rnd() * 59)),
          lateCancel: status === 'cancelled' && rnd() < 0.4,
          crisis: status === 'done' ? (rnd() < 0.12 ? 'high' : rnd() < 0.3 ? 'mid' : 'low') : null,
          checkedIn: status === 'arrived' || status === 'done',
          checkinAt: (status === 'arrived' || status === 'done') ? slot.start : null,
          checkinMethod: status === 'done' ? 'scan' : null,
          checkinCoords: null,
          note: null
        };
        appts.push(appt);
      }
    }

    // 若干陪伴记录
    const records = appts.filter(a => a.status === 'done').slice(0, 14).map(a => ({
      id: util.uid('nr'),
      apptId: a.id,
      counselorId: a.counselorId,
      crisis: a.crisis || 'low',
      content: '来访者主诉情绪困扰持续约三个月，近期因工作变动加重。本次聚焦于压力源梳理，来访者能够较清晰地描述触发情境。结束时情绪较开场平稳，商定下周继续。',
      createdAt: a.date + ' 17:20'
    }));

    // 若干评价
    const evals = appts.filter(a => a.status === 'done' && util.rng(a.id.length * 97 + a.date.length)() < 0.8).map(a => ({
      id: util.uid('ev'),
      apptId: a.id,
      counselorId: a.counselorId,
      rating: 4 + Math.round(util.rng(a.id.charCodeAt(1) * 13)() * 1),
      tags: ['耐心倾听', '专业清晰'],
      content: '咨询师很耐心，帮我把混乱的情绪理出了头绪，走出咨询室时感觉轻松了一些。',
      createdAt: a.date + ' 18:00'
    }));

    // 排班（未来 14 天）—— 按可约时段发布，保留 shift 兼容旧视图
    const schedules = [];
    const seedSlots = buildSlots(DEFAULT_CONFIG);
    for (let i = 0; i < 14; i++) {
      const d = util.addDays(today, i);
      if (d.getDay() === 0) continue;
      getCounselors().forEach((c, idx) => {
        if ((d.getDay() + idx) % 3 === 0) return;
        // 每位咨询师每天发布 2–3 个时段（分散在上午 / 下午）
        const picks = seedSlots.filter((_, k) => k % 3 === idx % 3).slice(0, 2 + (idx % 2));
        picks.forEach((sl, pi) => {
          const st = util.toMin(sl.start);
          schedules.push({
            id: util.uid('sc'),
            counselorId: c.id,
            date: util.key(d),
            shift: st < 13 * 60 ? 'morning' : 'afternoon',
            startTime: sl.start,
            endTime: sl.end,
            serviceType: SERVICE_TYPES[(idx + pi) % SERVICE_TYPES.length],
            capacity: 1 + ((idx + pi) % 2),
            status: 'open'
          });
        });
      });
    }

    return {
      config: JSON.parse(JSON.stringify(DEFAULT_CONFIG)),
      docs: JSON.parse(JSON.stringify(DEFAULT_DOCS)),
      counselors: JSON.parse(JSON.stringify(DEFAULT_COUNSELORS)),
      appointments: appts,
      blacklist: [
        {
          id: 'bl_seed_1',
          idNo: '110101198807250901',
          name: '林沐阳',
          phone: '13101100909',
          startAt: util.key(util.addDays(today, -38)),
          endAt: util.key(util.addMonths(today, 2)),
          reason: '3 个月内累计 2 次爽约',
          noshow: 2,
          lateCancel: 0,
          status: 'active',
          auto: true
        }
      ],
      records,
      evaluations: evals,
      schedules,
      notices: [],
      currentUser: { name: '周晓棠', idNo: '110101199803120121', phone: '13801370101', userId: 'U100' }
    };
  }

  /* ---------------------------------------------------------
     8. 初始化
     --------------------------------------------------------- */

  function init(force) {
    if (force) storage.reset();

    // 方案3：优先从服务端拉取权威状态，并保持排班工作台的数据格式
    if (global.__ANXIN_REMOTE_LOAD__) {
      const remote = global.__ANXIN_REMOTE_LOAD__(!!force);
      if (remote && remote.appointments) {
        state = remote;
        state.config = Object.assign({}, DEFAULT_CONFIG, state.config || {});
        state.docs = Object.assign({}, DEFAULT_DOCS, state.docs || {});
        state.counselors = normalizeCounselors(state.counselors);
        state.blacklist = state.blacklist || [];
        state.records = state.records || [];
        state.evaluations = state.evaluations || [];
        state.schedules = (state.schedules || []).map(s => {
          if (s.startTime) return s;
          const shift = s.shift === 'afternoon' ? 'afternoon' : 'morning';
          const slots = buildSlots(state.config);
          const pick = shift === 'morning' ? slots[0] : slots[slots.length - 1];
          return Object.assign({}, s, {
            shift,
            startTime: pick ? pick.start : (shift === 'morning' ? '09:00' : '19:00'),
            endTime: pick ? pick.end : (shift === 'morning' ? '09:50' : '19:50'),
            serviceType: s.serviceType || SERVICE_TYPES[0],
            capacity: Number(s.capacity || 1),
            status: s.status || 'open'
          });
        });
        state.notices = state.notices || [];
        if (!state.currentUser) state.currentUser = seedState().currentUser;
        storage.write(state);
        return state;
      }
    }

    const saved = storage.read();
    if (saved && saved.appointments) {
      state = saved;
      // 向前兼容：补齐缺失字段
      state.config = Object.assign({}, DEFAULT_CONFIG, state.config || {});
      state.docs = Object.assign({}, DEFAULT_DOCS, state.docs || {});
      state.counselors = normalizeCounselors(state.counselors);
      state.blacklist = state.blacklist || [];
      state.records = state.records || [];
      state.evaluations = state.evaluations || [];
      state.schedules = (state.schedules || []).map(s => {
        if (s.startTime) return s; // 新格式已是时段级
        const shift = s.shift === 'afternoon' ? 'afternoon' : 'morning';
        const slots = buildSlots(state.config);
        const pick = shift === 'morning' ? slots[0] : slots[slots.length - 1];
        return Object.assign({}, s, {
          shift,
          startTime: pick ? pick.start : (shift === 'morning' ? '09:00' : '19:00'),
          endTime: pick ? pick.end : (shift === 'morning' ? '09:50' : '19:50'),
          serviceType: s.serviceType || SERVICE_TYPES[0],
          capacity: Number(s.capacity || 1),
          status: s.status || 'open'
        });
      });
      state.notices = state.notices || [];
      if (!state.currentUser) state.currentUser = seedState().currentUser;
    } else {
      state = seedState();
      persist();
    }
    return state;
  }

  /* ---------------------------------------------------------
     9. 业务动作
     --------------------------------------------------------- */

  function validateAppointmentPatch(patch) {
    patch = patch || {};
    if (patch.date && !/^\d{4}-\d{2}-\d{2}$/.test(patch.date)) return '日期格式不正确';
    if (patch.slot && !api.slotList().some(s => s.start === patch.slot)) return '时段不存在';
    if (patch.roomId && !ROOMS.some(r => r.id === patch.roomId)) return '咨询室不存在';
    if (patch.counselorId && !getCounselors().some(c => c.id === patch.counselorId)) return '咨询师不存在';
    if (patch.status && !STATUS[patch.status]) return '预约状态不合法';
    return null;
  }

  function applyAppointmentPatch(a, patch) {
    Object.assign(a, patch, { updatedAt: util.nowStr() });
    const status = patch.status;
    if (status === 'arrived') {
      a.checkedIn = true;
      a.checkinMethod = a.checkinMethod || 'manual';
      a.checkinAt = a.checkinAt || util.nowStr();
    } else if (status === 'confirmed' || status === 'pending') {
      a.checkedIn = false;
      a.checkinAt = null;
      a.checkinMethod = null;
    } else if (status === 'noshow') {
      a.checkedIn = true;
    } else if (status === 'cancelled') {
      a.checkedIn = false;
      a.checkinAt = null;
      a.checkinMethod = null;
      a.cancelledAt = a.cancelledAt || util.nowStr();
    }
  }

  const api = {
    get state() { return state; },
    ROOMS, STATUS, CRISIS, SOURCES, SERVICE_TYPES, DEFAULT_CONFIG,
    persist,
    init,
    reset() { storage.reset(); state = null; return init(true); },

    get COUNSELORS() { return getCounselors(); },
    room(id) { return ROOMS.find(r => r.id === id) || ROOMS[0]; },
    counselor(id) { return getCounselors().find(c => c.id === id) || null; },
    slotList() { return buildSlots(); },

    /* ---- 咨询师（值班人员）管理 ---- */
    createCounselor(input) {
      input = input || {};
      const name = String(input.name || '').trim();
      if (!name) return { ok: false, message: '请填写姓名' };
      if (!Array.isArray(state.counselors)) state.counselors = normalizeCounselors(state.counselors);
      if (state.counselors.some(c => c.name === name)) return { ok: false, message: '该姓名已存在' };
      const rec = normalizeCounselors([Object.assign({}, input, {
        id: util.uid('cs'), name,
        tags: typeof input.tags === 'string' ? String(input.tags).split(/[,，\s]+/).filter(Boolean) : (input.tags || [])
      })])[0];
      state.counselors.push(rec);
      persist();
      return { ok: true, counselor: rec };
    },
    updateCounselor(id, patch) {
      const c = getCounselors().find(x => x.id === id);
      if (!c) return { ok: false, message: '咨询师不存在' };
      patch = patch || {};
      if (patch.name !== undefined) {
        const name = String(patch.name).trim();
        if (!name) return { ok: false, message: '姓名不能为空' };
        if (getCounselors().some(x => x.id !== id && x.name === name)) return { ok: false, message: '该姓名已存在' };
        patch = Object.assign({}, patch, { name });
      }
      if (patch.years !== undefined) patch = Object.assign({}, patch, { years: Number(patch.years) || 0 });
      if (patch.tags !== undefined && typeof patch.tags === 'string') {
        patch = Object.assign({}, patch, { tags: String(patch.tags).split(/[,，\s]+/).filter(Boolean) });
      }
      const allowed = ['name', 'title', 'years', 'tags', 'public', 'status', 'wecomChat', 'email', 'phone'];
      allowed.forEach(k => { if (patch[k] !== undefined) c[k] = patch[k]; });
      if (patch.status === 'disabled') c.public = false;
      persist();
      return { ok: true, counselor: c };
    },
    deleteCounselor(id) {
      if (!Array.isArray(state.counselors)) return { ok: false, message: '咨询师不存在' };
      const idx = state.counselors.findIndex(x => x.id === id);
      if (idx < 0) return { ok: false, message: '咨询师不存在' };
      state.counselors.splice(idx, 1);
      persist();
      return { ok: true };
    },
    batchUpdateCounselors(ids, patch) {
      ids = Array.isArray(ids) ? ids : [];
      let changed = 0;
      ids.forEach(id => {
        const c = getCounselors().find(x => x.id === id);
        if (!c) return;
        if (patch.public !== undefined) {
          c.public = !!patch.public && c.status !== 'disabled';
          changed++;
        }
        if (patch.status !== undefined) {
          c.status = patch.status === 'disabled' ? 'disabled' : 'active';
          if (c.status === 'disabled') c.public = false;
          changed++;
        }
        ['title', 'years', 'wecomChat', 'email', 'phone'].forEach(k => {
          if (patch[k] !== undefined && patch[k] !== '') { c[k] = patch[k]; changed++; }
        });
        if (patch.tags !== undefined && patch.tags !== '') {
          c.tags = typeof patch.tags === 'string' ? String(patch.tags).split(/[,，\s]+/).filter(Boolean) : patch.tags;
          changed++;
        }
      });
      if (changed) persist();
      return { ok: true, changed };
    },
    batchDeleteCounselors(ids) {
      ids = Array.isArray(ids) ? ids : [];
      if (!Array.isArray(state.counselors)) return { ok: true, changed: 0 };
      const before = state.counselors.length;
      state.counselors = state.counselors.filter(c => !ids.includes(c.id));
      const changed = before - state.counselors.length;
      if (changed) persist();
      return { ok: true, changed };
    },
    slotList() { return buildSlots(); },
    availableDates,
    slotTaken,
    slotPast,
    strikeCount,
    blacklistState,
    evaluateBlacklist,

    /** 某日双咨询室占用矩阵 */
    dayMatrix(date) {
      const slots = buildSlots();
      return slots.map(s => {
        const cell = { start: s.start, end: s.end, rooms: {} };
        ROOMS.forEach(r => {
          const appt = state.appointments.find(a =>
            a.roomId === r.id && a.date === date && a.slot === s.start &&
            ['pending', 'confirmed', 'arrived', 'done'].includes(a.status)
          );
          cell.rooms[r.id] = {
            taken: !!appt,
            past: slotPast(date, s.start),
            appt: appt || null
          };
        });
        return cell;
      });
    },

    /* ---- 排班工作台（参照心理咨询预约系统） ---- */

    /** 按日期 / 咨询师查询排班时段，附带已约与剩余 */
    schedulesOf(date, counselorId) {
      return state.schedules
        .filter(s => (!date || s.date === date) && (!counselorId || s.counselorId === counselorId))
        .map(s => {
          const booked = state.appointments.filter(a =>
            a.counselorId === s.counselorId && a.date === s.date &&
            a.slot === s.startTime &&
            ['pending', 'confirmed', 'arrived', 'done'].includes(a.status)
          ).length;
          const capacity = Number(s.capacity || 1);
          return Object.assign({}, s, {
            booked,
            capacity,
            remaining: Math.max(0, capacity - booked),
            status: s.status || 'open'
          });
        })
        .sort((a, b) => a.date.localeCompare(b.date) ||
          a.startTime.localeCompare(b.startTime) ||
          (a.counselorId || '').localeCompare(b.counselorId || ''));
    },

    /** 冲突预检：同一咨询师同日时段重叠 / 容量超限 / 已停诊 */
    previewScheduleConflict(input) {
      const c = input.counselorId;
      const date = input.date;
      const start = util.toMin(input.startTime);
      const end = util.toMin(input.endTime);
      if (!(end > start)) return { conflict: true, reason: '结束时间必须晚于开始时间' };
      if (Number(input.capacity) > (state.config.maxScheduleCapacity || 3)) {
        return { conflict: true, reason: `容量超过系统上限（${state.config.maxScheduleCapacity || 3} 人）` };
      }
      const blocked = (state.config.blocked || []).some(b => start < util.toMin(b.end) && end > util.toMin(b.start));
      if (blocked) return { conflict: true, reason: '该时段与午休 / 晚休屏蔽区间重叠' };
      const overlap = state.schedules.find(s =>
        s.counselorId === c && s.date === date && s.status !== 'stopped' &&
        util.toMin(s.startTime) < end && util.toMin(s.endTime) > start
      );
      if (overlap) {
        const who = (getCounselors().find(x => x.id === c) || {}).name || '该咨询师';
        return { conflict: true, reason: `${date} ${who} 已发布 ${overlap.startTime}–${overlap.endTime}，时段重叠` };
      }
      return { conflict: false, reason: '' };
    },

    /** 发布可约时段（支持周期排班） */
    publishSchedule(input) {
      const pre = api.previewScheduleConflict(input);
      if (pre.conflict) return { code: 'CONFLICT', message: pre.reason };
      const repeat = Math.max(1, Number(input.repeatDays) || 1);
      let created = 0;
      for (let i = 0; i < repeat; i++) {
        const date = util.key(util.addDays(util.parse(input.date), i));
        // 逐日检查，避免周期里某一天撞车
        const dayPre = api.previewScheduleConflict(Object.assign({}, input, { date, repeatDays: 1 }));
        if (dayPre.conflict) {
          if (created) persist();
          return { code: 'CONFLICT', message: dayPre.reason, created };
        }
        state.schedules.push({
          id: util.uid('sc'),
          counselorId: input.counselorId,
          date,
          shift: util.toMin(input.startTime) < 13 * 60 ? 'morning' : 'afternoon',
          startTime: input.startTime,
          endTime: input.endTime,
          serviceType: input.serviceType || SERVICE_TYPES[0],
          capacity: Number(input.capacity) || 1,
          status: 'open'
        });
        created++;
      }
      persist();
      return { code: 0, message: `已发布 ${created} 个可约时段，手机端立即可见`, data: { created } };
    },

    /** 临时停诊 / 恢复 */
    setScheduleStatus(id, status) {
      const s = state.schedules.find(x => x.id === id);
      if (!s) return { code: 404, message: '排班不存在' };
      s.status = status;
      persist();
      return { code: 0, message: status === 'stopped' ? '已停诊，手机端不再展示该时段' : '已恢复可约' };
    },

    /** 批量调整当日（可指定咨询师）容量 */
    batchAdjustSchedule(input) {
      let changed = 0;
      state.schedules.forEach(s => {
        if (s.date !== input.date) return;
        if (input.counselorId && s.counselorId !== input.counselorId) return;
        s.capacity = Number(input.capacity) || 1;
        changed++;
      });
      persist();
      return { code: 0, message: `已批量调整 ${changed} 个时段容量`, data: { changed } };
    },

    /** 创建预约 */
    createAppointment(input) {
      const cfg = state.config;

      // 黑名单校验
      const bl = blacklistState(input.idNo);
      if (bl.blocked) {
        return { ok: false, code: 'BLACKLIST', message: `该证件号处于黑名单观察期，${bl.rec.endAt} 后可再次预约。` };
      }

      // 唯一性校验（并发安全的前端兜底）
      if (slotTaken(input.roomId, input.date, input.slot)) {
        return { ok: false, code: 'TAKEN', message: '该时段刚刚被预约，请重新选择。' };
      }

      const slot = buildSlots().find(s => s.start === input.slot);

      const appt = {
        id: 'A' + Date.now().toString(36).toUpperCase(),
        date: input.date,
        slot: input.slot,
        endSlot: slot ? slot.end : '',
        roomId: input.roomId,
        counselorId: input.counselorId || null,
        userId: state.currentUser.userId || util.uid('U'),
        name: input.name,
        gender: input.gender,
        age: Number(input.age),
        phone: input.phone,
        idType: input.idType,
        idNo: input.idNo,
        isMinor: input.bookingType === 'minor' || Number(input.age) < 18,
        guardian: input.guardian || null,
        bookingType: input.bookingType,
        source: input.source,
        serviceType: input.serviceType,
        problem: input.problem,
        signature: input.signature || null,
        status: 'confirmed',
        createdAt: util.nowStr(),
        lateCancel: false,
        crisis: null,
        checkedIn: false,
        checkinAt: null,
        checkinMethod: null,
        checkinCoords: null,
        note: null
      };

      state.appointments.unshift(appt);
      state.currentUser = {
        name: appt.name,
        idNo: appt.idNo,
        phone: appt.phone,
        userId: appt.userId
      };
      persist();
      return { ok: true, appointment: appt };
    },

    /** 取消预约 */
    cancelAppointment(id) {
      const a = state.appointments.find(x => x.id === id);
      if (!a) return { ok: false, message: '预约不存在' };
      if (['done', 'noshow', 'cancelled'].includes(a.status)) {
        return { ok: false, message: '该预约已结束，无法取消' };
      }
      const start = util.dateTime(a.date, a.slot);
      const hours = (start.getTime() - Date.now()) / 3600000;
      a.status = 'cancelled';
      a.lateCancel = hours < state.config.cancelHours;
      a.cancelledAt = util.nowStr();
      persist();

      if (a.lateCancel) {
        const s = strikeCount(a.idNo);
        const rec = evaluateBlacklist(a);
        return {
          ok: true,
          lateCancel: true,
          strikes: s,
          blacklisted: !!rec,
          message: `已取消。距开始不足 ${state.config.cancelHours} 小时，本次计入临时取消（近 3 个月 ${s.lateCancel} 次）。`
        };
      }
      return { ok: true, lateCancel: false, message: '已取消预约，未计入爽约次数。' };
    },

    /** 管理员修改预约（改期 / 改派 / 改状态） */
    updateAppointment(id, patch) {
      const a = state.appointments.find(x => x.id === id);
      if (!a) return { ok: false, message: '预约不存在' };
      const invalid = validateAppointmentPatch(patch);
      if (invalid) return { ok: false, message: invalid };
      applyAppointmentPatch(a, patch || {});
      persist();
      return { ok: true, appointment: a };
    },

    /** 管理员批量修改预约（一次持久化） */
    batchUpdateAppointments(ids, patch) {
      const list = Array.isArray(ids) ? ids : [];
      const invalid = validateAppointmentPatch(patch);
      if (invalid) return { ok: false, message: invalid };
      let changed = 0;
      for (const id of list) {
        const a = state.appointments.find(x => x.id === id);
        if (!a) continue;
        applyAppointmentPatch(a, patch || {});
        changed += 1;
      }
      if (changed) persist();
      return { ok: true, changed };
    },

    /** 管理员批量取消预约 */
    batchCancelAppointments(ids) {
      const list = Array.isArray(ids) ? ids : [];
      let changed = 0;
      let late = 0;
      for (const id of list) {
        const a = state.appointments.find(x => x.id === id);
        if (!a || ['done', 'noshow', 'cancelled'].includes(a.status)) continue;
        const start = util.dateTime(a.date, a.slot);
        const hours = (start.getTime() - Date.now()) / 3600000;
        a.status = 'cancelled';
        a.lateCancel = hours < state.config.cancelHours;
        a.cancelledAt = util.nowStr();
        if (a.lateCancel) late += 1;
        changed += 1;
      }
      if (changed) persist();
      return { ok: true, changed, late };
    },

    /** 管理员新建预约 */
    adminCreateAppointment(input) {
      input = input || {};
      if (!input.name) return { ok: false, message: '请填写来访者姓名' };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || '')) return { ok: false, message: '请选择预约日期' };
      if (!api.slotList().some(s => s.start === input.slot)) return { ok: false, message: '请选择有效时段' };
      const room = api.room(input.roomId);
      if (input.counselorId && !api.counselor(input.counselorId)) {
        return { ok: false, message: '咨询师不存在' };
      }
      const appt = {
        id: 'A' + Date.now().toString(36).toUpperCase(),
        date: input.date,
        slot: input.slot,
        endSlot: (api.slotList().find(s => s.start === input.slot) || {}).end || '',
        roomId: room.id,
        counselorId: input.counselorId || null,
        userId: util.uid('U'),
        name: input.name,
        gender: input.gender || '女',
        age: Number(input.age) || 0,
        phone: input.phone || '',
        idType: 'idcard',
        idNo: input.idNo || util.uid('ID'),
        isMinor: Number(input.age) < 18,
        guardian: null,
        bookingType: 'admin',
        source: '后台创建',
        serviceType: input.serviceType || SERVICE_TYPES[0],
        problem: input.problem || '',
        signature: null,
        status: input.status || 'confirmed',
        createdAt: util.nowStr(),
        lateCancel: false,
        crisis: null,
        checkedIn: false,
        checkinAt: null,
        checkinMethod: null,
        checkinCoords: null,
        note: '管理员后台创建'
      };
      state.appointments.unshift(appt);
      persist();
      return { ok: true, appointment: appt };
    },

    /** 打卡（含定位校验 / 引导师后台确认） */
    checkin(id, opts) {
      opts = opts || {};
      const a = state.appointments.find(x => x.id === id);
      if (!a) return { ok: false, message: '预约不存在' };
      if (a.checkedIn) return { ok: false, message: '已完成打卡，请勿重复操作' };

      const now = new Date();
      const start = util.dateTime(a.date, a.slot);
      const diffMin = (now.getTime() - start.getTime()) / 60000;
      const late = diffMin > state.config.lateMinutes;

      let distance = null;
      if (opts.coords) {
        const room = api.room(a.roomId);
        distance = haversine(opts.coords, room.coord);
        if (opts.method === 'scan' && distance > state.config.roomFence) {
          return {
            ok: false,
            code: 'OUT_OF_FENCE',
            distance: Math.round(distance),
            message: `定位显示您距离${room.name}约 ${Math.round(distance)} 米，超出 ${state.config.roomFence} 米签到范围。`
          };
        }
      }

      if (late) {
        a.status = 'noshow';
        a.checkedIn = true;
        a.checkinAt = util.nowStr();
        a.checkinMethod = opts.method || 'scan';
        a.checkinCoords = opts.coords || null;
        const s = strikeCount(a.idNo);
        const rec = evaluateBlacklist(a);
        persist();
        return {
          ok: true,
          late: true,
          strikes: s,
          blacklisted: !!rec,
          message: `已超过预约开始 ${state.config.lateMinutes} 分钟，本次记为爽约。`
        };
      }

      a.status = 'arrived';
      a.checkedIn = true;
      a.checkinAt = util.nowStr();
      a.checkinMethod = opts.method || 'scan';
      a.checkinCoords = opts.coords || null;
      persist();
      return { ok: true, late: false, distance: distance == null ? null : Math.round(distance), message: '打卡成功，祝您本次咨询顺利。' };
    },

    /** 引导师撤回 / 确认到场 */
    setArrival(id, arrived, byGuide) {
      const a = state.appointments.find(x => x.id === id);
      if (!a) return { ok: false, message: '预约不存在' };
      if (arrived) {
        a.status = 'arrived';
        a.checkedIn = true;
        a.checkinMethod = byGuide ? 'manual' : a.checkinMethod;
        a.checkinAt = a.checkinAt || util.nowStr();
      } else {
        a.status = 'confirmed';
        a.checkedIn = false;
        a.checkinAt = null;
        a.checkinMethod = null;
      }
      persist();
      return { ok: true };
    },

    /** 设置危机等级 */
    setCrisis(apptId, level) {
      const a = state.appointments.find(x => x.id === apptId);
      if (!a) return { ok: false };
      a.crisis = level;
      persist();
      if (level === 'high') {
        state.notices.unshift({
          id: util.uid('nt'),
          type: 'crisis',
          title: '高危来访者预警',
          body: `${a.name}（${a.date} ${a.slot}）被咨询师标记为高危，请值班管理员即时介入。`,
          at: util.nowStr(),
          read: false
        });
        persist();
      }
      return { ok: true };
    },

    /** 撰写陪伴记录 */
    saveRecord(apptId, content, crisis) {
      const a = state.appointments.find(x => x.id === apptId);
      if (!a) return { ok: false, message: '预约不存在' };
      const exist = state.records.find(r => r.apptId === apptId);
      if (exist) {
        exist.content = content;
        exist.crisis = crisis;
        exist.updatedAt = util.nowStr();
      } else {
        state.records.unshift({
          id: util.uid('nr'),
          apptId,
          counselorId: a.counselorId,
          content,
          crisis,
          createdAt: util.nowStr()
        });
      }
      a.crisis = crisis;
      persist();
      return { ok: true };
    },

    /** 提交评价 */
    submitEvaluation(apptId, rating, tags, content) {
      const a = state.appointments.find(x => x.id === apptId);
      if (!a) return { ok: false, message: '预约不存在' };
      if (state.evaluations.some(e => e.apptId === apptId)) {
        return { ok: false, message: '该预约已评价过' };
      }
      state.evaluations.unshift({
        id: util.uid('ev'),
        apptId,
        counselorId: a.counselorId,
        rating,
        tags,
        content,
        createdAt: util.nowStr()
      });
      a.status = a.status === 'arrived' ? 'done' : a.status;
      persist();
      return { ok: true };
    },

    /** 我的预约 */
    myAppointments() {
      const no = state.currentUser.idNo;
      return state.appointments
        .filter(a => a.idNo === no)
        .sort((x, y) => (y.date + y.slot).localeCompare(x.date + x.slot));
    },

    myEvaluations() {
      const ids = new Set(state.evaluations.map(e => e.apptId));
      return ids;
    },

    /** 引导师补录来访信息 */
    addWalkIn(input) {
      const room = api.room(input.roomId);
      const appt = {
        id: 'A' + Date.now().toString(36).toUpperCase(),
        date: input.date,
        slot: input.slot,
        endSlot: '',
        roomId: room.id,
        counselorId: input.counselorId || null,
        userId: util.uid('U'),
        name: input.name,
        gender: input.gender,
        age: Number(input.age) || 0,
        phone: input.phone,
        idType: 'idcard',
        idNo: input.idNo,
        isMinor: Number(input.age) < 18,
        guardian: null,
        bookingType: 'walkin',
        source: '现场补录',
        serviceType: input.serviceType || SERVICE_TYPES[0],
        problem: input.problem || '',
        signature: null,
        status: 'arrived',
        createdAt: util.nowStr(),
        lateCancel: false,
        crisis: null,
        checkedIn: true,
        checkinAt: input.slot,
        checkinMethod: 'manual',
        checkinCoords: null,
        note: '引导师现场补录'
      };
      state.appointments.unshift(appt);
      persist();
      return { ok: true, appointment: appt };
    },

    /** 一键通知 */
    broadcast(title, body, channels) {
      const rec = {
        id: util.uid('bc'),
        title,
        body,
        channels,
        audience: state.appointments.filter(a => util.dayDiff(a.date) >= 0).length,
        at: util.nowStr(),
        status: 'sent'
      };
      state.notices.unshift(rec);
      persist();
      return rec;
    },

    setConfig(patch) {
      state.config = Object.assign({}, state.config, patch);
      persist();
      return state.config;
    },

    setDoc(key, html, version) {
      if (!state.docs[key]) state.docs[key] = {};
      state.docs[key].html = html;
      state.docs[key].version = version || state.docs[key].version;
      state.docs[key].updated = util.key(util.today());
      persist();
      return state.docs[key];
    },

    removeBlacklist(id) {
      const b = state.blacklist.find(x => x.id === id);
      if (b) { b.status = 'lifted'; persist(); }
    },

    addBlacklist(input) {
      state.blacklist.unshift({
        id: util.uid('bl'),
        idNo: input.idNo,
        name: input.name || '—',
        phone: input.phone || '—',
        startAt: util.key(util.today()),
        endAt: util.key(util.addMonths(util.today(), input.months || 3)),
        reason: input.reason || '管理员手动纳入',
        noshow: input.noshow || 0,
        lateCancel: input.lateCancel || 0,
        status: 'active',
        auto: false
      });
      persist();
    },

    /* ---------------- 统计 ---------------- */

    stats() {
      const all = state.appointments;
      const active = all.filter(a => !['cancelled'].includes(a.status));
      const arrived = all.filter(a => ['arrived', 'done'].includes(a.status)).length;
      const noshow = all.filter(a => a.status === 'noshow').length;
      const confirmed = all.filter(a => ['confirmed', 'arrived', 'done'].includes(a.status)).length;
      const total = all.length;

      // 近 7 日
      const last7 = [];
      for (let i = 6; i >= 0; i--) {
        const d = util.addDays(util.today(), -i);
        const k = util.key(d);
        last7.push({
          date: k,
          label: `${d.getMonth() + 1}/${d.getDate()}`,
          count: all.filter(a => a.date === k).length,
          done: all.filter(a => a.date === k && ['arrived', 'done'].includes(a.status)).length
        });
      }

      // 状态分布
      const dist = {};
      Object.keys(STATUS).forEach(k => { dist[k] = all.filter(a => a.status === k).length; });

      // 性别
      const gender = { 女: 0, 男: 0, 其他: 0 };
      active.forEach(a => { gender[a.gender] = (gender[a.gender] || 0) + 1; });

      // 年龄
      const ageBuckets = [
        { label: '18 岁以下', test: a => a.age < 18 },
        { label: '18–25 岁', test: a => a.age >= 18 && a.age <= 25 },
        { label: '26–35 岁', test: a => a.age >= 26 && a.age <= 35 },
        { label: '36–45 岁', test: a => a.age >= 36 && a.age <= 45 },
        { label: '46 岁以上', test: a => a.age > 45 }
      ].map(b => ({ label: b.label, count: active.filter(b.test).length }));

      // 咨询师维度
      const byCounselor = getCounselors().map(c => {
        const mine = all.filter(a => a.counselorId === c.id);
        const doneList = mine.filter(a => a.status === 'done');
        const evs = state.evaluations.filter(e => e.counselorId === c.id);
        const avg = evs.length ? evs.reduce((s, e) => s + e.rating, 0) / evs.length : 0;
        return {
          id: c.id,
          name: c.name,
          total: mine.length,
          done: doneList.length,
          hours: (doneList.length * state.config.duration / 60).toFixed(1),
          evals: evs.length,
          avg: avg ? avg.toFixed(1) : '—',
          goodRate: evs.length ? Math.round(evs.filter(e => e.rating >= 4).length / evs.length * 100) : 0
        };
      });

      // 评价总览
      const evals = state.evaluations;
      const avgRating = evals.length ? evals.reduce((s, e) => s + e.rating, 0) / evals.length : 0;

      // 周期评价
      const byPeriod = (mode) => {
        const map = {};
        evals.forEach(e => {
          const d = util.parse((e.createdAt || '').slice(0, 10)) ;
          if (isNaN(d.getTime())) return;
          let k;
          if (mode === 'month') k = `${d.getFullYear()}-${util.pad(d.getMonth() + 1)}`;
          else if (mode === 'quarter') k = `${d.getFullYear()} Q${Math.floor(d.getMonth() / 3) + 1}`;
          else k = `${d.getFullYear()} 第 ${Math.ceil((d.getDate() + new Date(d.getFullYear(), d.getMonth(), 1).getDay()) / 7)} 周`;
          map[k] = map[k] || { count: 0, sum: 0, good: 0 };
          map[k].count++;
          map[k].sum += e.rating;
          if (e.rating >= 4) map[k].good++;
        });
        return Object.entries(map).sort().map(([k, v]) => ({
          period: k,
          count: v.count,
          avg: (v.sum / v.count).toFixed(1),
          goodRate: Math.round(v.good / v.count * 100)
        }));
      };

      return {
        total,
        confirmed,
        arrived,
        noshow,
        arrivalRate: total ? Math.round(arrived / total * 100) : 0,
        noshowRate: total ? Math.round(noshow / total * 100) : 0,
        crisis: all.filter(a => a.crisis === 'high').length,
        crisisMid: all.filter(a => a.crisis === 'mid').length,
        blacklistActive: state.blacklist.filter(b => b.status === 'active').length,
        todayCount: all.filter(a => a.date === util.key(util.today())).length,
        last7, dist, gender, ageBuckets, byCounselor,
        evals: { count: evals.length, avg: avgRating ? avgRating.toFixed(1) : '—', goodRate: evals.length ? Math.round(evals.filter(e => e.rating >= 4).length / evals.length * 100) : 0 },
        byPeriod
      };
    }
  };

  function haversine(a, b) {
    const R = 6371000;
    const toRad = x => x * Math.PI / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const s = Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  /* ---------------------------------------------------------
     10. 导出
     --------------------------------------------------------- */

  global.AX = global.AX || {};
  global.AX.util = util;
  global.AX.store = api;
  global.AX.STATUS = STATUS;
  global.AX.CRISIS = CRISIS;
  global.AX.ROOMS = ROOMS;
  Object.defineProperty(global.AX, 'COUNSELORS', { get: () => getCounselors(), configurable: true });
  global.AX.SOURCES = SOURCES;
  global.AX.SERVICE_TYPES = SERVICE_TYPES;
  global.AX.haversine = haversine;

})(window);
