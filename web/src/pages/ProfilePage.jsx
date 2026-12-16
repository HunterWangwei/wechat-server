import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, KeyRound, RefreshCw, UserCog } from 'lucide-react';
import { API, copyText, showError, showSuccess } from '../helpers';
import { useUser } from '../context/UserContext';

export default function ProfilePage() {
  const [userState] = useUser();
  const user = userState.user;
  const [token, setToken] = useState('');
  const [generating, setGenerating] = useState(false);

  const handleGenerateToken = async () => {
    setGenerating(true);
    try {
      const res = await API.get('/api/user/token');
      const { success, message, data } = res.data;
      if (success) {
        setToken(data);
        await copyText(data, '访问令牌已重置并复制到剪贴板');
      } else {
        showError(message);
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          个人与访问令牌
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          管理当前登录账号资料与用于外部服务（如 New API）调用微信接口的访问令牌。
        </p>
      </div>

      {/* Account Info */}
      <div className="card p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-medium text-slate-500">当前登录账号</div>
          <div className="mt-1 text-lg font-semibold text-slate-900">
            {user?.display_name || user?.username}{' '}
            <span className="text-sm font-normal font-mono text-slate-500">
              (@{user?.username})
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            角色：
            {user?.role >= 100
              ? '超级管理员'
              : user?.role >= 10
              ? '管理员'
              : '普通用户'}
          </div>
        </div>
        <Link to="/user/edit" className="btn-secondary shrink-0">
          <UserCog className="h-4 w-4" />
          修改个人资料与密码
        </Link>
      </div>

      {/* API Access Token */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200/80 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            API 访问令牌（Token）
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            供 New API 等后端服务通过 <code className="font-mono text-slate-700">GET /api/wechat/user</code> 与 <code className="font-mono text-slate-700">GET /api/wechat/access_token</code> 鉴权调用。
          </p>
        </div>

        <div className="p-6 space-y-4">
          {token ? (
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1.5">
                新生成的访问令牌（明文）
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={token}
                  className="input-field font-mono bg-emerald-50/40 border-emerald-200"
                />
                <button
                  type="button"
                  onClick={() => copyText(token, '访问令牌已复制')}
                  className="btn-secondary shrink-0"
                >
                  <Copy className="h-4 w-4" />
                  复制
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              点击下方按钮将生成新的访问令牌并自动复制到剪贴板。注意：重新生成会使旧令牌立即失效。
            </p>
          )}
        </div>

        <div className="border-t border-slate-200/80 bg-slate-50/70 px-6 py-3.5 flex justify-end">
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateToken}
            className="btn-primary"
          >
            {generating ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            {generating ? '生成中...' : '生成 / 重置访问令牌'}
          </button>
        </div>
      </div>
    </div>
  );
}
