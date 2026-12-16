import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Info,
  KeyRound,
  LogIn,
  LogOut,
  Menu,
  MessageSquareCode,
  Sliders,
  Users,
  X,
} from 'lucide-react';
import { API, isAdmin, isRoot, showSuccess } from '../helpers';
import { useUser } from '../context/UserContext';

const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

export default function Layout({ status, children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userState, userDispatch] = useUser();
  const navigate = useNavigate();
  const location = useLocation();
  const user = userState.user;

  const isAuthPage = ['/login', '/register', '/reset', '/oauth/github'].includes(
    location.pathname
  );

  const handleLogout = async () => {
    try {
      await API.get('/api/user/logout');
    } catch {
      // ignore
    }
    userDispatch({ type: 'logout' });
    localStorage.removeItem('user');
    showSuccess('已安全退出登录');
    setMobileOpen(false);
    navigate('/login');
  };

  const navItems = [
    {
      to: '/',
      label: isRoot(user) ? '微信配置' : '服务概览',
      icon: MessageSquareCode,
      show: true,
      end: true,
    },
    {
      to: '/settings/system',
      label: '系统设置',
      icon: Sliders,
      show: isRoot(user),
    },
    {
      to: '/user',
      label: '用户管理',
      icon: Users,
      show: isAdmin(user),
    },
    {
      to: '/profile',
      label: '个人与令牌',
      icon: KeyRound,
      show: Boolean(user),
    },
    {
      to: '/about',
      label: '版本与关于',
      icon: Info,
      show: true,
    },
  ].filter((item) => item.show);

  if (isAuthPage) {
    return (
      <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-50 via-white to-emerald-50/40">
        <header className="h-16 border-b border-slate-200/70 bg-white/80 backdrop-blur px-6 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Logo" className="h-8 w-8 rounded-lg" />
            <span className="font-semibold text-slate-900 tracking-tight">
              {status?.system_name || 'WeChat Server'}
            </span>
          </Link>
          <Link to="/" className="btn-secondary">
            返回首页
          </Link>
        </header>
        <main className="flex-1 flex items-center justify-center p-6">
          {children}
        </main>
      </div>
    );
  }

  const SidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-3 px-5 border-b border-slate-200/80">
        <img src="/logo.png" alt="Logo" className="h-8 w-8 rounded-lg shadow-sm" />
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-900">
            {status?.system_name || 'WeChat Server'}
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            {status?.version || appVersion}
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-200/80 p-3">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-slate-900">
                {user.display_name || user.username}
              </div>
              <div className="text-xs text-slate-500">
                {user.role >= 100
                  ? '超级管理员'
                  : user.role >= 10
                  ? '管理员'
                  : '普通用户'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="退出登录"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-rose-600 hover:shadow-sm"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            onClick={() => setMobileOpen(false)}
            className="btn-primary w-full"
          >
            <LogIn className="h-4 w-4" />
            管理员登录
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col border-r border-slate-200/80 bg-white">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3.5 rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="关闭菜单"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            aria-label="打开菜单"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="Logo" className="h-6 w-6 rounded-md" />
            <span className="text-sm font-semibold text-slate-900">
              {status?.system_name || 'WeChat Server'}
            </span>
          </div>
          <div className="w-9" />
        </header>

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>

        <footer className="border-t border-slate-200/70 bg-white/60 px-6 py-4 text-center text-xs text-slate-500">
          {status?.footer_html ? (
            <div dangerouslySetInnerHTML={{ __html: status.footer_html }} />
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              <span>WeChat Server {status?.version || appVersion}</span>
              <span>·</span>
              <a
                href="https://github.com/HunterWangwei/wechat-server"
                target="_blank"
                rel="noreferrer"
                className="text-slate-600 hover:text-emerald-600 transition"
              >
                GitHub
              </a>
            </div>
          )}
        </footer>
      </div>
    </div>
  );
}
