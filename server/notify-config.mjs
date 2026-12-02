import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'data/notify-config.json');

/**
 * 通知配置
 * - 三个渠道各自支持两种连接模式：
 *   wecom: connector(已连接的企业微信套件) / app(自建应用 CorpID+Secret+AgentID)
 *   email: connector(企业微信邮箱) / smtp(自定义 SMTP 服务器)
 *   sms:   custom(自定义 HTTP 网关) / aliyun(阿里云短信) / tencent(腾讯云短信)
 * - 敏感字段（secret / password / accessKey）在读取时脱敏，前端留空代表保持不变。
 */

const SECRET_FIELDS = [
  ['wecom', 'server', 'secret'],
  ['email', 'server', 'password'],
  ['sms', 'server', 'accessKey'],
];

const DEFAULTS = {
  wecom: {
    enabled: false,
    targets: ['授权人'],
    server: {
      mode: 'connector',
      corpId: '',
      secret: '',
      agentId: '',
      apiBase: 'https://qyapi.weixin.qq.com',
    },
  },
  email: {
    enabled: false,
    recipients: [],
    server: {
      mode: 'connector',
      host: '',
      port: 465,
      secure: true,
      user: '',
      password: '',
      from: '',
    },
  },
  sms: {
    enabled: false,
    endpoint: '',
    method: 'GET',
    phoneParam: 'phone',
    messageParam: 'message',
    server: {
      provider: 'custom',
      endpoint: '',
      method: 'GET',
      accessKey: '',
      secret: '',
      signName: '',
      templateId: '',
      headers: '',
      phoneParam: 'phone',
      messageParam: 'message',
    },
  },
  staff: {
    c1: { name: '陈静', wecomChat: '', email: '', phone: '' },
    c2: { name: '林川', wecomChat: '', email: '', phone: '' },
    c3: { name: '苏眠', wecomChat: '', email: '', phone: '' },
    c4: { name: '何岸', wecomChat: '', email: '', phone: '' },
  },
  template: '【值班提醒】{date} {shift} 值班人员：{names}\n{message}',
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function str(value, max = 500) {
  return String(value || '').trim().slice(0, max);
}

function normalizeWecom(raw, base) {
  const s = raw.server && typeof raw.server === 'object' ? raw.server : {};
  const mode = ['connector', 'app'].includes(str(s.mode)) ? str(s.mode) : 'connector';
  base.server = {
    mode,
    corpId: str(s.corpId, 120),
    secret: str(s.secret, 200),
    agentId: str(s.agentId, 60),
    apiBase: str(s.apiBase, 200) || 'https://qyapi.weixin.qq.com',
  };
}

function normalizeEmail(raw, base) {
  const s = raw.server && typeof raw.server === 'object' ? raw.server : {};
  const mode = ['connector', 'smtp'].includes(str(s.mode)) ? str(s.mode) : 'connector';
  const port = Number(s.port);
  base.server = {
    mode,
    host: str(s.host, 200),
    port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 465,
    secure: s.secure === undefined ? true : !!s.secure,
    user: str(s.user, 200),
    password: str(s.password, 200),
    from: str(s.from, 200),
  };
}

function normalizeSms(raw, base) {
  const s = raw.server && typeof raw.server === 'object' ? raw.server : {};
  const provider = ['custom', 'aliyun', 'tencent'].includes(str(s.provider)) ? str(s.provider) : 'custom';
  const method = str(s.method).toUpperCase() === 'POST' ? 'POST' : 'GET';
  // 兼容旧版顶层字段：未配置 server.endpoint 时回退到旧 sms.endpoint
  const endpoint = str(s.endpoint, 500) || str(raw.endpoint, 500);
  base.server = {
    provider,
    endpoint,
    method,
    accessKey: str(s.accessKey, 200),
    secret: str(s.secret, 200),
    signName: str(s.signName, 100),
    templateId: str(s.templateId, 100),
    headers: str(s.headers, 1000),
    phoneParam: str(s.phoneParam, 60) || 'phone',
    messageParam: str(s.messageParam, 60) || 'message',
  };
  // 旧字段保持同步，便于旧客户端继续使用
  base.endpoint = endpoint;
  base.method = method;
  base.phoneParam = base.server.phoneParam;
  base.messageParam = base.server.messageParam;
}

function normalize(raw = {}) {
  const cfg = clone(DEFAULTS);
  if (raw.wecom && typeof raw.wecom === 'object') {
    cfg.wecom.enabled = !!raw.wecom.enabled;
    cfg.wecom.targets = Array.isArray(raw.wecom.targets)
      ? raw.wecom.targets.map(x => String(x).trim()).filter(Boolean).slice(0, 20)
      : [];
    normalizeWecom(raw.wecom, cfg.wecom);
  }
  if (raw.email && typeof raw.email === 'object') {
    cfg.email.enabled = !!raw.email.enabled;
    cfg.email.recipients = Array.isArray(raw.email.recipients)
      ? raw.email.recipients.map(x => String(x).trim()).filter(x => x.includes('@')).slice(0, 50)
      : [];
    normalizeEmail(raw.email, cfg.email);
  }
  if (raw.sms && typeof raw.sms === 'object') {
    cfg.sms.enabled = !!raw.sms.enabled;
    normalizeSms(raw.sms, cfg.sms);
  }
  if (raw.staff && typeof raw.staff === 'object') {
    for (const [id, info] of Object.entries(raw.staff)) {
      if (!cfg.staff[id]) cfg.staff[id] = { name: id, wecomChat: '', email: '', phone: '' };
      if (info && typeof info === 'object') {
        cfg.staff[id].name = String(info.name || id).trim();
        cfg.staff[id].wecomChat = String(info.wecomChat || '').trim();
        cfg.staff[id].email = String(info.email || '').trim();
        cfg.staff[id].phone = String(info.phone || '').trim();
      }
    }
  }
  if (raw.template) cfg.template = String(raw.template).slice(0, 2000);
  return cfg;
}

function mask(value) {
  const text = String(value || '');
  if (!text) return '';
  if (text.length <= 4) return '*'.repeat(text.length);
  return `${text.slice(0, 2)}${'*'.repeat(Math.min(8, text.length - 4))}${text.slice(-2)}`;
}

function maskSecrets(config) {
  const copy = clone(config);
  for (const [channel, group, field] of SECRET_FIELDS) {
    if (copy[channel] && copy[channel][group] && copy[channel][group][field]) {
      copy[channel][group][field] = mask(copy[channel][group][field]);
    }
  }
  return copy;
}

/** 前端留空代表保持原值：把脱敏占位或空串还原为已存真实值 */
function restoreSecrets(patch, current) {
  const merged = clone(patch);
  for (const [channel, group, field] of SECRET_FIELDS) {
    const incoming = merged[channel] && merged[channel][group] ? merged[channel][group][field] : undefined;
    if (incoming === undefined || String(incoming).trim() === '') {
      const old = current[channel] && current[channel][group] ? current[channel][group][field] : '';
      if (!merged[channel]) merged[channel] = {};
      if (!merged[channel][group]) merged[channel][group] = {};
      merged[channel][group][field] = old || '';
    }
  }
  return merged;
}

function load() {
  if (!fs.existsSync(FILE)) {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(DEFAULTS, null, 2), 'utf8');
    return clone(DEFAULTS);
  }
  try {
    return normalize(JSON.parse(fs.readFileSync(FILE, 'utf8')));
  } catch {
    return clone(DEFAULTS);
  }
}

let current = load();

export function getNotifyConfig() {
  return clone(current);
}

/** 管理端读取（敏感字段脱敏） */
export function getMaskedNotifyConfig() {
  return maskSecrets(current);
}

export function setNotifyConfig(patch = {}) {
  const merged = restoreSecrets(patch, current);
  current = normalize({ ...clone(current), ...merged });
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(current, null, 2), 'utf8');
  return maskSecrets(current);
}

export function getNotifyConfigFile() {
  return FILE;
}
