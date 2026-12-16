import React from 'react';
import SystemConfigPanel from '../components/SystemConfigPanel';

export default function SystemSettingsPage({ onRefreshStatus }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          系统设置
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          管理站点基础信息、登录注册策略、SMTP 邮件与 GitHub OAuth 配置（所有密钥默认明文显示）。
        </p>
      </div>
      <SystemConfigPanel onStatusChange={onRefreshStatus} />
    </div>
  );
}
