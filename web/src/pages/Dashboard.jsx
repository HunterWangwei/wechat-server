import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  GitBranch,
  KeyRound,
  LogIn,
  ShieldAlert,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { API, isRoot, showInfo } from '../helpers';
import { useUser } from '../context/UserContext';
import WeChatConfigPanel from '../components/WeChatConfigPanel';

const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

function formatUptime(startTime) {
  if (!startTime) return '—';
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - startTime);
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  if (days > 0) return `已运行 ${days} 天 ${hours} 小时`;
  if (hours > 0) return `已运行 ${hours} 小时 ${mins} 分钟`;
  return `已运行 ${mins} 分钟`;
}

export default function Dashboard({ status, onRefreshStatus }) {
  const [userState] = useUser();
  const user = userState.user;
  const rootUser = isRoot(user);

  useEffect(() => {
    const loadNotice = async () => {
      try {
        const res = await API.get('/api/notice');
        const { success, data } = res.data;
        if (success && data) {
          const prev = localStorage.getItem('notice');
          if (data !== prev) {
            showInfo(data);
            localStorage.setItem('notice', data);
          }
        }
      } catch {
        // handled by interceptor
      }
    };
    loadNotice();
  }, []);

  const version = status?.version || appVersion;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {rootUser ? '微信服务配置' : '服务运行概览'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {rootUser
              ? '管理微信公众号接入凭证、回调验签配置与自定义菜单（全部字段默认明文展示）。'
              : '查看当前 WeChat Server 实例运行状态与核心配置就绪情况。'}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 self-start rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          服务正常运行
        </div>
      </div>

      {/* Real Status Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>服务状态</span>
            <Activity className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-900">在线运行</div>
          <div className="mt-1 text-xs text-slate-500">
            {formatUptime(status?.start_time)}
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>AccessToken 状态</span>
            {status?.access_token_valid ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-500" />
            )}
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-900">
            {status?.access_token_valid ? '有效运行中' : '未就绪'}
          </div>
          <div className="mt-1 truncate text-xs text-slate-500" title={status?.access_token_error || ''}>
            {status?.access_token_valid
              ? `剩余约 ${Math.ceil((status.access_token_expires_in || 0) / 60)} 分钟自动刷新`
              : status?.access_token_error || '请检查 AppID 与 AppSecret'}
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>回调签名防护</span>
            {status?.wechat_token_configured ? (
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-rose-500" />
            )}
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-900">
            {status?.wechat_token_configured ? '已开启强校验' : '未配置 Token'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {status?.wechat_owner_configured
              ? '已同步开启 ToUserName 校验'
              : '可选填公众号原始 ID 加强校验'}
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>当前版本</span>
            <GitBranch className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-lg font-semibold font-mono text-slate-900">
            {version}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {status?.system_name || 'WeChat Server'}
          </div>
        </div>
      </div>

      {/* Main Content Area: Default to Backend Config for Root */}
      {rootUser ? (
        <WeChatConfigPanel
          serverAddress={status?.server_address}
          onSaved={onRefreshStatus}
        />
      ) : user ? (
        <div className="card p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              欢迎回来，{user.display_name || user.username}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              你可以在个人页面更新账号信息或生成用于外部系统集成的 API 访问令牌。
            </p>
          </div>
          <Link to="/profile" className="btn-primary shrink-0">
            <KeyRound className="h-4 w-4" />
            个人与令牌管理
          </Link>
        </div>
      ) : (
        <div className="card p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Sliders className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            登录管理员账号以查看和修改后台配置
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            登录后将在首页默认展示微信公众号接入参数、回调验签配置与自定义菜单编辑器。
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link to="/login" className="btn-primary">
              <LogIn className="h-4 w-4" />
              管理员登录
            </Link>
            <Link to="/about" className="btn-secondary">
              查看版本与说明
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
