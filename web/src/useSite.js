import { useEffect } from 'react';

/**
 * React 挂载完成后主动刷新站点配置。
 * site.js 在 index.html 中同步加载，当时 React 尚未渲染品牌节点；
 * 挂载后 refresh() 会把名称 / logo / 跨端口链接应用到真实 DOM。
 * 注意：site.js 的 refresh() 会派发 anxin-site-change，不能再监听该事件
 * 去调用 refresh()，否则会形成「事件 → 刷新 → 事件」的循环。
 * 后续配置热更新由 site.js 自身的 3 秒轮询负责，无需 React 介入。
 */
export function useSiteRefresh() {
  useEffect(() => {
    if (window.AX_SITE) window.AX_SITE.refresh();
    const timer = setTimeout(() => { if (window.AX_SITE) window.AX_SITE.refresh(); }, 60);
    return () => clearTimeout(timer);
  }, []);
}
