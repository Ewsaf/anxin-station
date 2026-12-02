import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'data/site-config.json');

const DEFAULTS = {
  siteName: '安心驿站',
  logo: '安',
  logoImage: '',
  userPort: 3001,
  adminPort: 3002,
};

const subscribers = new Set();

function normalizePort(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : fallback;
}

function normalize(raw = {}) {
  const cfg = {
    siteName: String(raw.siteName || DEFAULTS.siteName).trim() || DEFAULTS.siteName,
    logo: String(raw.logo || DEFAULTS.logo).trim() || DEFAULTS.logo,
    logoImage: String(raw.logoImage || '').trim(),
    userPort: normalizePort(raw.userPort, DEFAULTS.userPort),
    adminPort: normalizePort(raw.adminPort, DEFAULTS.adminPort),
  };
  if (cfg.userPort === cfg.adminPort) cfg.adminPort = cfg.userPort === 65535 ? 65534 : cfg.userPort + 1;
  return cfg;
}

function load() {
  if (!fs.existsSync(FILE)) {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(DEFAULTS, null, 2), 'utf8');
    return { ...DEFAULTS };
  }
  try {
    return normalize(JSON.parse(fs.readFileSync(FILE, 'utf8')));
  } catch {
    return { ...DEFAULTS };
  }
}

let current = load();

function notify() {
  for (const fn of subscribers) {
    try { fn(getSiteConfig()); } catch (error) { console.error('[site-config]', error); }
  }
}

fs.watchFile(FILE, { interval: 1000 }, () => {
  const next = load();
  if (JSON.stringify(next) !== JSON.stringify(current)) {
    current = next;
    console.log('[site-config] 检测到文件变化，已热加载站点配置');
    notify();
  }
});

export function getSiteConfig() {
  return { ...current };
}

export function setSiteConfig(patch = {}) {
  const next = normalize({ ...current, ...patch });
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(next, null, 2), 'utf8');
  current = next;
  notify();
  return getSiteConfig();
}

export function subscribeSiteConfig(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

export function getSiteConfigFile() {
  return FILE;
}
