import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { getPool, getRedis } from './infra.mjs';
import { encryptState, decryptState, hashPassword } from './security.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATE_CACHE_KEY = 'anxin:state:v1';
const ACTIVE_STATUSES = new Set(['pending', 'confirmed', 'arrived', 'done']);

// 咨询师（值班人员）默认档案，兼容未升级的旧状态；联系方式用于值班通知
const DEFAULT_COUNSELORS = [
  { id: 'c1', name: '陈静', title: '国家二级心理咨询师', years: 9, tags: ['情绪压力', '亲密关系'], public: true, status: 'active', wecomChat: '授权人', email: '', phone: '' },
  { id: 'c2', name: '林川', title: '临床心理学硕士', years: 6, tags: ['青少年', '学业焦虑'], public: true, status: 'active', wecomChat: '', email: '', phone: '' },
  { id: 'c3', name: '苏眠', title: '注册心理师', years: 11, tags: ['创伤修复', '睡眠障碍'], public: false, status: 'active', wecomChat: '', email: '', phone: '' },
  { id: 'c4', name: '何岸', title: '婚姻家庭治疗师', years: 7, tags: ['家庭关系', '亲子沟通'], public: true, status: 'active', wecomChat: '', email: '', phone: '' },
];

export class ConflictError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConflictError';
  }
}

export async function initDb() {
  const pool = getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_state (
      id SMALLINT NOT NULL PRIMARY KEY,
      payload_enc LONGTEXT NOT NULL,
      version BIGINT NOT NULL DEFAULT 1,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS appointments (
      id VARCHAR(64) NOT NULL PRIMARY KEY,
      room_id VARCHAR(64) NOT NULL,
      appt_date DATE NOT NULL,
      slot VARCHAR(16) NOT NULL,
      payload_enc LONGTEXT NOT NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_room_slot (room_id, appt_date, slot)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(64) NOT NULL PRIMARY KEY,
      username VARCHAR(191) NOT NULL UNIQUE,
      password_hash LONGTEXT NOT NULL,
      role VARCHAR(32) NOT NULL,
      payload_enc LONGTEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      actor VARCHAR(128) NOT NULL,
      role VARCHAR(32) NOT NULL,
      action VARCHAR(64) NOT NULL,
      target VARCHAR(128) NOT NULL,
      ip VARCHAR(64),
      detail LONGTEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await seedUsers();
  await seedState();
  await ensureCurrentUser();
}

async function seedUsers() {
  const pool = getPool();
  const { rows } = await pool.query('SELECT COUNT(*) AS n FROM users');
  if (Number(rows[0]?.n || 0) > 0) return;

  const users = [
    { id: 'u_admin', username: process.env.ADMIN_USERNAME || 'admin', password: process.env.ADMIN_PASSWORD || 'Anxin@2026', role: 'admin', name: '系统管理员' },
    { id: 'u_counselor', username: process.env.COUNSELOR_USERNAME || 'counselor', password: process.env.COUNSELOR_PASSWORD || 'Anxin@2026', role: 'counselor', name: '值班咨询师' },
    { id: 'u_visitor', username: process.env.VISITOR_USERNAME || 'visitor', password: process.env.VISITOR_PASSWORD || 'Anxin@2026', role: 'visitor', name: '来访者' },
  ];
  for (const user of users) {
    await pool.query(
      `INSERT IGNORE INTO users (id, username, password_hash, role, payload_enc)
       VALUES (?, ?, ?, ?, ?)`,
      [user.id, user.username, hashPassword(user.password), user.role, encryptState({ name: user.name, username: user.username })],
    );
  }
}

function seedStateFromOriginalDesign() {
  const code = fs.readFileSync(path.join(ROOT, 'assets/js/store.js'), 'utf8');
  const memoryStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
  const sandbox = { window: {}, localStorage: memoryStorage, console };
  vm.runInNewContext(code, sandbox);
  if (!sandbox.window.AX || !sandbox.window.AX.store) throw new Error('原始 store.js 加载失败');
  const state = sandbox.window.AX.store.init(true);
  return normalizeState(state);
}

async function seedState() {
  const pool = getPool();
  const { rows } = await pool.query('SELECT id FROM app_state LIMIT 1');
  if (rows.length > 0) return;
  const state = seedStateFromOriginalDesign();
  const enc = encryptState(state);
  await pool.query(
    `INSERT IGNORE INTO app_state (id, payload_enc, version) VALUES (1, ?, 1)`,
    [enc],
  );
  await syncAppointments(pool, state);
  await getRedis().set(STATE_CACHE_KEY, JSON.stringify({ version: 1, payload_enc: enc }), 'EX', 300);
}

async function syncAppointments(client, state) {
  await client.query('DELETE FROM appointments');
  const appointments = Array.isArray(state.appointments) ? state.appointments : [];
  for (const appt of appointments) {
    await client.query(
      `INSERT INTO appointments (id, room_id, appt_date, slot, payload_enc)
       VALUES (?, ?, ?, ?, ?)`,
      [appt.id, appt.roomId, appt.date, appt.slot, encryptState(appt)],
    );
  }
}

function toMin(value) {
  const text = String(value || '');
  const m = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

function normalizeSchedules(state) {
  state.schedules = (Array.isArray(state.schedules) ? state.schedules : []).map((s) => {
    if (s && s.startTime) return s;
    const shift = s && s.shift === 'afternoon' ? 'afternoon' : 'morning';
    return Object.assign({}, s, {
      shift,
      startTime: shift === 'morning' ? '09:00' : '19:00',
      endTime: shift === 'morning' ? '09:50' : '19:50',
      serviceType: (s && s.serviceType) || '个体咨询',
      capacity: Number((s && s.capacity) || 1),
      status: (s && s.status) || 'open',
    });
  });
  return state;
}

function normalizeState(state) {
  if (!state.currentUser) {
    state.currentUser = {
      name: '周晓棠',
      idNo: '110101199803120121',
      phone: '13801370101',
      userId: 'U100',
    };
  }
  state.config = Object.assign({ maxScheduleCapacity: 3 }, state.config || {});
  if (!Array.isArray(state.counselors)) state.counselors = JSON.parse(JSON.stringify(DEFAULT_COUNSELORS));
  normalizeSchedules(state);
  return state;
}

async function ensureCurrentUser() {
  const pool = getPool();
  const { rows } = await pool.query('SELECT payload_enc FROM app_state WHERE id = 1 LIMIT 1');
  if (rows.length === 0) return;
  const state = decryptState(rows[0].payload_enc);
  const snapshotOf = (s) => JSON.stringify({ currentUser: s.currentUser || null, counselors: s.counselors || [], schedules: s.schedules || [] });
  const before = snapshotOf(state);
  normalizeState(state);
  if (before !== snapshotOf(state)) {
    await pool.query('UPDATE app_state SET payload_enc = ? WHERE id = 1', [encryptState(state)]);
    await getRedis().del(STATE_CACHE_KEY).catch(() => null);
  }
}

function validateAppointments(state) {
  const seen = new Set();
  const appointments = Array.isArray(state.appointments) ? state.appointments : [];
  for (const appt of appointments) {
    if (!appt || !appt.roomId || !appt.date || !appt.slot) continue;
    if (!ACTIVE_STATUSES.has(appt.status)) continue;
    const key = `${appt.roomId}|${appt.date}|${appt.slot}`;
    if (seen.has(key)) throw new ConflictError('该咨询室时段已被预约，请刷新后重新选择');
    seen.add(key);
  }
}

function validateSchedules(state) {
  const max = Number(state.config && state.config.maxScheduleCapacity) || 3;
  const blocked = (state.config && state.config.blocked) || [];
  const occupied = new Map();
  for (const s of Array.isArray(state.schedules) ? state.schedules : []) {
    if (!s || !s.counselorId || !s.date || !s.startTime) continue;
    const start = toMin(s.startTime);
    const end = toMin(s.endTime);
    if (!(end > start)) throw new ConflictError('排班结束时间必须晚于开始时间');
    if (Number(s.capacity || 1) > max) throw new ConflictError(`排班容量超过系统上限（${max} 人）`);
    if (blocked.some((b) => start < toMin(b.end) && end > toMin(b.start))) {
      throw new ConflictError('排班时段与午休 / 晚休屏蔽区间重叠');
    }
    if ((s.status || 'open') === 'stopped') continue;
    const key = `${s.counselorId}|${s.date}`;
    const list = occupied.get(key) || [];
    if (list.some((prev) => start < prev.end && end > prev.start)) {
      throw new ConflictError(`${s.date} ${s.counselorId} 存在重叠排班时段`);
    }
    list.push({ start, end });
    occupied.set(key, list);
  }
}

export async function readState() {
  const redis = getRedis();
  const cached = await redis.get(STATE_CACHE_KEY).catch(() => null);
  if (cached) {
    const parsed = JSON.parse(cached);
    return { state: normalizeState(decryptState(parsed.payload_enc)), version: Number(parsed.version || 1) };
  }
  const { rows } = await getPool().query('SELECT payload_enc, version FROM app_state WHERE id = 1');
  if (rows.length === 0) throw new Error('系统状态尚未初始化');
  const result = {
    state: normalizeState(decryptState(rows[0].payload_enc)),
    version: Number(rows[0].version),
  };
  await redis.set(
    STATE_CACHE_KEY,
    JSON.stringify({ version: result.version, payload_enc: rows[0].payload_enc }),
    'EX', 300,
  ).catch(() => null);
  return result;
}

export async function persistState(state, actor) {
  normalizeState(state);
  validateAppointments(state);
  validateSchedules(state);
  const client = await getPool().connect();
  const payloadEnc = encryptState(state);
  try {
    await client.query('BEGIN');
    const current = await client.query('SELECT version FROM app_state WHERE id = 1 FOR UPDATE');
    const nextVersion = Number(current.rows[0]?.version || 0) + 1;

    await syncAppointments(client, state);
    if (current.rows.length > 0) {
      await client.query('UPDATE app_state SET payload_enc = ?, version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1', [payloadEnc, nextVersion]);
    } else {
      await client.query('INSERT INTO app_state (id, payload_enc, version) VALUES (1, ?, ?)', [payloadEnc, nextVersion]);
    }
    await client.query(
      `INSERT INTO audit_logs (actor, role, action, target, ip, detail)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [actor.username, actor.role, '保存数据', 'app_state', actor.ip, `版本 ${nextVersion}`],
    );
    await client.query('COMMIT');

    await getRedis().set(
      STATE_CACHE_KEY,
      JSON.stringify({ version: nextVersion, payload_enc: payloadEnc }),
      'EX', 300,
    ).catch(() => null);
    return nextVersion;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => null);
    if (error && error.code === 'ER_DUP_ENTRY') throw new ConflictError('该咨询室时段已被预约，请刷新后重新选择');
    throw error;
  } finally {
    client.release();
  }
}

export async function writeAudit(actor, action, target, detail) {
  await getPool().query(
    `INSERT INTO audit_logs (actor, role, action, target, ip, detail) VALUES (?, ?, ?, ?, ?, ?)`,
    [actor.username, actor.role, action, target, actor.ip, detail],
  );
}

export async function findUserByUsername(username) {
  const { rows } = await getPool().query('SELECT * FROM users WHERE username = ? LIMIT 1', [username]);
  return rows[0] || null;
}

export async function createVisitorUser({ username, password, name, phone }) {
  const id = `u_${Date.now().toString(36)}`;
  await getPool().query(
    `INSERT INTO users (id, username, password_hash, role, payload_enc)
     VALUES (?, ?, ?, ?, ?)`,
    [id, username, hashPassword(password), 'visitor', encryptState({ name, username, phone })],
  );
  return findUserByUsername(username);
}
