/**
 * 旧引擎动态加载器
 * ------------------------------------------------------------
 * SPA 把「业务规则引擎 store.js / UI 工具 ui.js / 视图控制器 client.js
 * / admin.js」作为经典脚本按需注入，保留经过验证的业务逻辑，避免重写
 * 上千行规则造成功能回归。React 只负责路由、登录、布局与品牌热更新。
 */

const LOADED = new Set();

const VERSION = 'spa9';

function scriptUrl(file) {
  return `/legacy/js/${file}?v=${VERSION}`;
}

export function loadScript(file) {
  const url = scriptUrl(file);
  if (LOADED.has(url)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const old = document.querySelector(`script[data-legacy="${file}"]`);
    if (old) { LOADED.add(url); resolve(); return; }
    const el = document.createElement('script');
    el.src = url;
    el.async = false;
    el.dataset.legacy = file;
    el.onload = () => { LOADED.add(url); resolve(); };
    el.onerror = () => reject(new Error(`加载失败：${file}`));
    document.head.appendChild(el);
  });
}

/** 加载用户端运行时（含远程桥接 + 业务引擎 + 视图控制器） */
export async function loadUserRuntime() {
  await loadScript('remote.js');
  await loadScript('store.js');
  await loadScript('ui.js');
  await loadScript('client.js');
}

/** 加载管理端运行时 */
export async function loadAdminRuntime() {
  await loadScript('remote.js');
  await loadScript('store.js');
  await loadScript('ui.js');
  await loadScript('admin.js');
}

/** 站点配置（site.js 已同步加载） */
export function siteConfig() {
  return window.AX_SITE ? window.AX_SITE.get() : { siteName: '安心驿站', logo: '安', userPort: 3001, adminPort: 3002 };
}

export function crossPortUrl(side, path) {
  const cfg = siteConfig();
  const port = side === 'admin' ? cfg.adminPort : cfg.userPort;
  return `${location.protocol}//${location.hostname}:${port}${path}`;
}
