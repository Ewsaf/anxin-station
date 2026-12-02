import React, { useEffect } from 'react';
import { loadUserRuntime } from './legacy.js';
import { useSiteRefresh } from './useSite.js';

export default function UserApp() {
  useSiteRefresh();
  useEffect(() => {
    let alive = true;
    loadUserRuntime().catch(err => console.error('[anxin] 用户端运行时加载失败', err));
    return () => { alive = false; };
  }, []);

  return (
    <>
      <a className="skip-link" href="#content">跳到主要内容</a>
      <div className="app">
        <aside className="brand-panel">
          <div className="brand-mark">
            <span className="brand-mark__glyph" data-site-logo>安</span>
            <span data-site-name>安心驿站</span>
          </div>

          <h1 className="brand-headline">留一个小时内<br />好好<em>说说自己</em></h1>

          <p className="brand-lead">
            预约流程从选时段到现场签到，全程不超过两分钟。
            我们为你保留安静的房间、稳定的时段，以及一位愿意认真听的咨询师。
          </p>

          <div className="brand-feats">
            <div className="brand-feat">
              <div className="brand-feat__icon">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4.5" width="18" height="16" rx="3" /><path d="M8 3v3.5M16 3v3.5M3 9.5h18" />
                </svg>
              </div>
              <div className="brand-feat__t">双室同日可选</div>
              <div className="brand-feat__d">两间咨询室时段同屏显示，一眼看清</div>
            </div>
            <div className="brand-feat">
              <div className="brand-feat__icon">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3 5 6v5.5c0 4.4 2.9 7.8 7 9.5 4.1-1.7 7-5.1 7-9.5V6l-7-3Z" /><path d="M9 12l2.2 2.2L15.5 10" />
                </svg>
              </div>
              <div className="brand-feat__t">知情同意留痕</div>
              <div className="brand-feat__d">须知与同意书版本可溯，隐私加密</div>
            </div>
            <div className="brand-feat">
              <div className="brand-feat__icon">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" /><circle cx="12" cy="10" r="2.6" />
                </svg>
              </div>
              <div className="brand-feat__t">到店定位签到</div>
              <div className="brand-feat__d">扫码打卡校验围栏，未带手机可后台确认</div>
            </div>
          </div>

          <div className="brand-foot">
            <a className="brand-foot__link" data-port-link="admin" data-port-path="/admin" href="http://127.0.0.1:3002/admin">
              进入管理后台
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
            <span>·</span>
            <span>预约日历提前 7 天开放</span>
          </div>
        </aside>

        <div className="device">
          <header className="topbar" id="topbar" />
          <main className="content" id="content" tabIndex={-1} />
          <div className="dock" id="dock" hidden />
          <nav className="tabbar" id="tabbar" aria-label="主导航" />
        </div>
      </div>
    </>
  );
}
