import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import { startInfrastructure, shutdownInfrastructure, getRedis, getPool } from './infra.mjs';
import { initDb, readState, persistState, findUserByUsername, createVisitorUser, writeAudit, ConflictError } from './db.mjs';
import { hashPassword, verifyPassword, signToken, verifyToken, decryptState, publicUser } from './security.mjs';
import { getSiteConfig, setSiteConfig, subscribeSiteConfig } from './site-config.mjs';
import { getMaskedNotifyConfig, setNotifyConfig } from './notify-config.mjs';
import { notifyDuty, notifyTest } from './notify.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = process.env.HOST || '127.0.0.1';
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('缺少 JWT_SECRET');

await startInfrastructure();
await initDb();

const api = express.Router();

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = verifyToken(token, JWT_SECRET);
  if (!payload) return res.status(401).json({ ok: false, message: '登录已过期，请重新登录' });
  req.actor = payload;
  return next();
}

function adminOnly(req, res, next) {
  if (req.actor && req.actor.role === 'admin') return next();
  return res.status(403).json({ ok: false, message: '仅管理员可修改站点设置' });
}

function clientIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim()
    || req.socket.remoteAddress
    || '127.0.0.1';
}

api.get('/api/health', async (_req, res) => {
  try {
    const db = await getPool().query('SELECT 1 AS ok');
    await getRedis().ping();
    const state = await readState();
    const site = getSiteConfig();
    res.json({
      ok: true,
      db: db.rows[0].ok === 1,
      redis: true,
      version: state.version,
      site: { siteName: site.siteName, userPort: site.userPort, adminPort: site.adminPort },
    });
  } catch (error) {
    res.status(500).json({ ok: false, message: error instanceof Error ? error.message : '服务异常' });
  }
});

api.get('/api/public-config', (_req, res) => {
  res.json({ ok: true, config: getSiteConfig() });
});

api.get('/api/site-config', auth, adminOnly, (_req, res) => {
  res.json({ ok: true, config: getSiteConfig() });
});

api.put('/api/site-config', auth, adminOnly, (req, res) => {
  const body = req.body || {};
  const userPort = Number(body.userPort);
  const adminPort = Number(body.adminPort);
  if (!Number.isInteger(userPort) || userPort < 1 || userPort > 65535) {
    return res.status(400).json({ ok: false, message: '用户端端口不合法' });
  }
  if (!Number.isInteger(adminPort) || adminPort < 1 || adminPort > 65535) {
    return res.status(400).json({ ok: false, message: '管理端端口不合法' });
  }
  if (userPort === adminPort) {
    return res.status(400).json({ ok: false, message: '用户端和管理端不能使用同一个端口' });
  }
  const config = setSiteConfig({
    siteName: body.siteName,
    logo: body.logo,
    logoImage: body.logoImage,
    userPort,
    adminPort,
  });
  return res.json({ ok: true, config });
});

api.get('/api/notify-config', auth, adminOnly, (_req, res) => {
  res.json({ ok: true, config: getMaskedNotifyConfig() });
});

api.put('/api/notify-config', auth, adminOnly, (req, res) => {
  try {
    const config = setNotifyConfig(req.body || {});
    return res.json({ ok: true, config });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error instanceof Error ? error.message : '保存通知配置失败' });
  }
});

api.post('/api/notify/schedule', auth, adminOnly, async (req, res) => {
  const body = req.body || {};
  const date = String(body.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ ok: false, message: '请选择正确的通知日期' });
  }
  const channels = Array.isArray(body.channels) ? body.channels.filter(x => ['wecom', 'email', 'sms'].includes(x)) : [];
  if (!channels.length) return res.status(400).json({ ok: false, message: '请至少选择一个通知渠道' });
  try {
    const result = await notifyDuty({ date, shift: String(body.shift || ''), message: String(body.message || ''), channels });
    await writeAudit(req.actor, '排班通知', channels.join('+'), `${date} ${result.recipients.length} 人`);
    return res.json({ ok: result.ok, result });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error instanceof Error ? error.message : '通知发送失败' });
  }
});

api.post('/api/notify/test', auth, adminOnly, async (req, res) => {
  const channels = Array.isArray(req.body && req.body.channels)
    ? req.body.channels.filter(x => ['wecom', 'email', 'sms'].includes(x)) : [];
  if (!channels.length) return res.status(400).json({ ok: false, message: '请至少选择一个通知渠道' });
  try {
    const result = await notifyTest({ channels });
    await writeAudit(req.actor, '通知测试', channels.join('+'), '测试消息');
    return res.json({ ok: result.ok, result });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error instanceof Error ? error.message : '测试发送失败' });
  }
});

api.post('/api/auth/login', async (req, res) => {
  const username = String((req.body && req.body.username) || '').trim();
  const password = String((req.body && req.body.password) || '');
  if (!username || !password) return res.status(400).json({ ok: false, message: '请输入账号和口令' });

  const redis = getRedis();
  const key = `anxin:login:${clientIp(req)}:${username}`;
  const attempts = await redis.incr(key).catch(() => 1);
  if (attempts === 1) await redis.expire(key, 60).catch(() => null);
  if (attempts > 8) return res.status(429).json({ ok: false, message: '尝试次数过多，请稍后再试' });

  try {
    const row = await findUserByUsername(username);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ ok: false, message: '账号或口令不正确' });
    }
    await redis.del(key).catch(() => null);
    const actor = publicUser(row);
    const token = signToken({ sub: actor.id, username: actor.username, role: actor.role }, JWT_SECRET);
    await writeAudit(actor, '登录', '会话', '登录成功');
    return res.json({ ok: true, token, user: actor });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error instanceof Error ? error.message : '登录失败' });
  }
});

api.post('/api/auth/register', async (req, res) => {
  const username = String((req.body && req.body.username || req.body && req.body.phone) || '').trim();
  const password = String((req.body && req.body.password) || '');
  const name = String((req.body && req.body.name) || '').trim() || username;
  if (!/^1\d{10}$/.test(username)) return res.status(400).json({ ok: false, message: '手机号格式不正确' });
  if (password.length < 6) return res.status(400).json({ ok: false, message: '口令至少 6 位' });
  try {
    const existing = await findUserByUsername(username);
    if (existing) return res.status(409).json({ ok: false, message: '该手机号已注册' });
    const row = await createVisitorUser({ username, password, name, phone: username });
    const actor = publicUser(row);
    const token = signToken({ sub: actor.id, username: actor.username, role: actor.role }, JWT_SECRET);
    await writeAudit(actor, '注册', '会话', '来访者自助注册');
    return res.json({ ok: true, token, user: actor });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error instanceof Error ? error.message : '注册失败' });
  }
});

api.get('/api/auth/me', auth, (req, res) => res.json({ ok: true, user: req.actor }));

api.get('/api/state-version', auth, async (_req, res) => {
  try {
    const { version } = await readState();
    return res.json({ ok: true, version });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error instanceof Error ? error.message : '读取版本失败' });
  }
});

api.get('/api/state', auth, async (req, res) => {
  try {
    const { state, version } = await readState();
    return res.json({ ok: true, state, version });
  } catch (error) {
    return res.status(500).json({ ok: false, message: error instanceof Error ? error.message : '读取状态失败' });
  }
});

api.post('/api/state', auth, async (req, res) => {
  const state = req.body && req.body.state;
  if (!state || !Array.isArray(state.appointments)) {
    return res.status(400).json({ ok: false, message: '状态数据格式不正确' });
  }
  try {
    const actor = { ...req.actor, ip: clientIp(req) };
    if (actor.role === 'visitor') {
      const current = await readState();
      if (JSON.stringify(current.state.config) !== JSON.stringify(state.config || {})) {
        return res.status(403).json({ ok: false, message: '来访者无权修改系统配置' });
      }
    }
    const version = await persistState(state, actor);
    return res.json({ ok: true, version });
  } catch (error) {
    if (error instanceof ConflictError) return res.status(409).json({ ok: false, message: error.message });
    return res.status(500).json({ ok: false, message: error instanceof Error ? error.message : '保存状态失败' });
  }
});

api.post('/api/auth/logout', auth, async (req, res) => {
  const token = (req.headers.authorization || '').slice(7);
  try {
    await getRedis().set(`anxin:revoked:${token}`, '1', 'EX', 8 * 60 * 60);
  } catch { /* ignore */ }
  return res.json({ ok: true });
});

const DIST = path.join(ROOT, 'web', 'dist');
const SPA_INDEX = path.join(DIST, 'index.html');

function createApp(side) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '30mb' }));
  app.use(api);

  // SPA 构建产物：Vite assets + 公共 legacy 引擎
  app.use('/assets', express.static(path.join(DIST, 'assets'), { fallthrough: true, immutable: true, maxAge: '1y' }));
  app.use('/legacy', express.static(path.join(DIST, 'legacy'), { fallthrough: true }));

  const queryOf = req => (req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '');

  // 旧静态入口统一 302 到无后缀 SPA 路由（保留老书签兼容）
  app.get('/index.html', (_req, res) => res.redirect(302, `/${queryOf(_req)}`));
  app.get('/login.html', (req, res) => res.redirect(302, `/login${queryOf(req)}`));
  app.get('/admin.html', (req, res) => res.redirect(302, `/admin${queryOf(req)}`));

  // 跨端口分流：用户端口访问 /admin、管理端口访问 / 时跳转到对端
  app.get('/admin', (req, res, next) => {
    if (side === 'admin') return next();
    const port = getSiteConfig().adminPort;
    return res.redirect(302, `${req.protocol}://${req.hostname}:${port}/admin${queryOf(req)}`);
  });
  app.get('/', (req, res, next) => {
    if (side === 'user') return next();
    const port = getSiteConfig().userPort;
    return res.redirect(302, `${req.protocol}://${req.hostname}:${port}/${queryOf(req)}`);
  });

  // SPA fallback：所有非 API 的 GET 请求返回同一个 index.html，由 React Router 接管
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
    res.sendFile(SPA_INDEX, (error) => {
      if (!error) return;
      if (error.code === 'ENOENT') {
        return res.status(503).type('html').send(
          '<h2>前端尚未构建</h2><p>请先在项目根目录执行：npm run build:web</p>'
        );
      }
      next(error);
    });
  });

  app.use((error, _req, res, _next) => {
    console.error('[server]', error);
    res.status(500).json({ ok: false, message: '服务器内部错误' });
  });
  return app;
}

const apps = { user: createApp('user'), admin: createApp('admin') };
const servers = { user: null, admin: null };

function closeServer(side) {
  const server = servers[side];
  if (!server) return Promise.resolve();
  return new Promise((resolve) => {
    try { server.close(() => resolve()); } catch { resolve(); }
  });
}

async function switchServer(side, port) {
  const currentPort = servers[side] && servers[side].address() && servers[side].address().port;
  if (currentPort === port) return;

  const next = http.createServer(apps[side]);
  await new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    next.once('error', onError);
    next.listen(port, HOST, () => {
      next.off('error', onError);
      resolve();
    });
  });
  next.on('error', (error) => console.error(`[anxin] ${side} 端口运行异常: ${error.message}`));

  await closeServer(side);
  servers[side] = next;
  console.log(`[anxin] ${side === 'user' ? '用户端' : '管理端'}已监听 http://${HOST}:${port}/`);
}

async function applyPorts() {
  const config = getSiteConfig();
  await switchServer('user', config.userPort);
  await switchServer('admin', config.adminPort);
}

await applyPorts();
console.log('[anxin] MySQL + Redis 已就绪，用户端 / 管理端分别监听独立端口');
console.log(`[anxin] 站点配置：${getSiteConfig().siteName}（data/site-config.json，保存后热生效）`);

subscribeSiteConfig((config) => {
  console.log(`[anxin] 站点配置已更新：${config.siteName} / ${config.userPort} / ${config.adminPort}`);
  applyPorts().catch((error) => console.error('[anxin] 端口热切换失败：', error.message));
});

const shutdown = async () => {
  await Promise.all([closeServer('user'), closeServer('admin')]);
  await shutdownInfrastructure();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
