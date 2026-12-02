import React, { useState } from 'react';
import { useSiteRefresh } from './useSite.js';
import { siteConfig } from './legacy.js';

function redirectFor(user) {
  const cfg = siteConfig();
  const urlFor = (side, path) => {
    const port = side === 'admin' ? cfg.adminPort : cfg.userPort;
    return `${location.protocol}//${location.hostname}:${port}${path}`;
  };
  const next = new URLSearchParams(location.search).get('next');
  if (next && /^\/(index\.html|admin\.html|admin)?$/.test(next)) {
    const side = next === '/admin' || next === '/admin.html' ? 'admin' : 'user';
    location.replace(urlFor(side, side === 'admin' ? '/admin' : '/'));
    return;
  }
  location.replace(user.role === 'visitor' ? urlFor('user', '/') : urlFor('admin', '/admin'));
}

export default function LoginPage() {
  useSiteRefresh();
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setMsg('');
    setBusy(true);
    const url = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const body = mode === 'login'
      ? { username: username.trim(), password }
      : { username: username.trim(), password, name: name.trim() || username.trim() };
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) { setMsg(data.message || '操作失败'); return; }
      localStorage.setItem('anxin.token', data.token);
      redirectFor(data.user);
    } catch (error) {
      setMsg('后端服务未启动，请先运行 npm start');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-brand">
          <span data-site-logo>安</span>
          <span data-site-name>安心驿站</span>
        </div>
        <p className="login-sub">Node · MySQL · Redis 生产架构版</p>

        <div className="tabs">
          <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setMsg(''); }}>账号登录</button>
          <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setMsg(''); }}>来访者注册</button>
        </div>

        <form onSubmit={submit}>
          <label htmlFor="username">账号（管理员 / 咨询师 / 来访者手机号）</label>
          <input id="username" autoComplete="username" value={username}
            onChange={e => setUsername(e.target.value)}
            placeholder={mode === 'register' ? '请输入 11 位手机号' : '请输入账号或手机号'} required />

          {mode === 'register' && (
            <>
              <label htmlFor="name">姓名</label>
              <input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="请输入姓名" />
            </>
          )}

          <label htmlFor="password">口令</label>
          <input id="password" type="password" autoComplete="current-password" value={password}
            onChange={e => setPassword(e.target.value)} placeholder="请输入口令" required />

          <button id="submit" className="btn" type="submit" disabled={busy}>{busy ? '请稍候…' : mode === 'login' ? '登录' : '注册并登录'}</button>
        </form>

        <div className="msg">{msg}</div>
      </div>
    </div>
  );
}
