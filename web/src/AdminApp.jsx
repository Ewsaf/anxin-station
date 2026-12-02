import React, { useEffect } from 'react';
import { loadAdminRuntime } from './legacy.js';
import { useSiteRefresh } from './useSite.js';

export default function AdminApp() {
  useSiteRefresh();
  useEffect(() => {
    loadAdminRuntime().catch(err => console.error('[anxin] 管理端运行时加载失败', err));
  }, []);

  return (
    <>
      <a className="skip-link" href="#adminBody">跳到主要内容</a>
      <div className="shell" id="shell">
        <nav className="sidebar" id="sidebar" aria-label="后台导航" />
        <div className="nav-scrim" aria-hidden="true" />
        <div className="main">
          <header className="admin-top" id="adminTop" />
          <main className="admin-body" id="adminBody" tabIndex={-1} />
        </div>
      </div>
    </>
  );
}
