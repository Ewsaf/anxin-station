import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './LoginPage.jsx';
import UserApp from './UserApp.jsx';
import AdminApp from './AdminApp.jsx';
import { loadScript, siteConfig } from './legacy.js';

/** 当前端口对应的侧：user(3001) / admin(3002)；同端口时以路径为准 */
function detectSide() {
  const cfg = siteConfig();
  const port = String(location.port);
  if (port === String(cfg.adminPort)) return 'admin';
  if (port === String(cfg.userPort)) return 'user';
  return location.pathname.startsWith('/admin') ? 'admin' : 'user';
}

/** 跨端口时由服务端直接送对应应用，避免端口串台 */
function SideGate({ side, children }) {
  const here = detectSide();
  if (here !== side) {
    const cfg = siteConfig();
    const targetPort = side === 'admin' ? cfg.adminPort : cfg.userPort;
    const path = side === 'admin' ? '/admin' : '/';
    location.replace(`${location.protocol}//${location.hostname}:${targetPort}${path}`);
    return <div className="app-loading">正在跳转…</div>;
  }
  return children;
}

function Boot({ children }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    loadScript('remote.js')
      .then(() => { if (alive) setReady(true); })
      .catch(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  if (!ready) return <div className="app-loading">正在加载安心驿站…</div>;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Boot><LoginPage /></Boot>} />
      <Route path="/" element={<Boot><SideGate side="user"><UserApp /></SideGate></Boot>} />
      <Route path="/admin" element={<Boot><SideGate side="admin"><AdminApp /></SideGate></Boot>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
