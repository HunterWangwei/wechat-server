import React, { useEffect, useState } from 'react';
import { Copy, RefreshCw, Save } from 'lucide-react';
import { API, copyText, showError, showSuccess } from '../helpers';

const INITIAL_SYSTEM = {
  PasswordLoginEnabled: 'true',
  RegisterEnabled: 'false',
  EmailVerificationEnabled: 'false',
  GitHubOAuthEnabled: 'false',
  GitHubClientId: '',
  GitHubClientSecret: '',
  Notice: '',
  SMTPServer: '',
  SMTPAccount: '',
  SMTPToken: '',
  ServerAddress: '',
  FooterHTML: '',
};

function ToggleRow({ label, description, checked, disabled, onToggle }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div>
        <div className="text-sm font-medium text-slate-900">{label}</div>
        <div className="text-xs text-slate-500 mt-0.5">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={onToggle}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:opacity-50 ${
          checked ? 'bg-emerald-600' : 'bg-slate-200'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export default function SystemConfigPanel({ onStatusChange }) {
  const [inputs, setInputs] = useState(INITIAL_SYSTEM);
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState('');

  const loadOptions = async () => {
    setLoading(true);
    try {
      const res = await API.get('/api/option/');
      const { success, message, data } = res.data;
      if (success) {
        const next = { ...INITIAL_SYSTEM };
        (data || []).forEach((item) => {
          if (item.key in next) {
            next[item.key] = item.value ?? '';
          }
        });
        setInputs(next);
      } else {
        showError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOptions();
  }, []);

  const updateOption = async (key, value) => {
    const res = await API.put('/api/option/', { key, value });
    if (!res.data.success) {
      showError(res.data.message || `更新 ${key} 失败`);
      return false;
    }
    setInputs((prev) => ({ ...prev, [key]: value }));
    return true;
  };

  const handleToggle = async (key) => {
    const nextVal = inputs[key] === 'true' ? 'false' : 'true';
    setSavingSection(key);
    try {
      const ok = await updateOption(key, nextVal);
      if (ok) {
        showSuccess('设置已更新');
        if (onStatusChange) onStatusChange();
      }
    } finally {
      setSavingSection('');
    }
  };

  const saveKeys = async (section, keys, transform) => {
    setSavingSection(section);
    try {
      for (const key of keys) {
        let val = inputs[key];
        if (transform) val = transform(key, val);
        const ok = await updateOption(key, val);
        if (!ok) return;
      }
      showSuccess('配置已保存');
      if (onStatusChange) onStatusChange();
    } finally {
      setSavingSection('');
    }
  };

  if (loading) {
    return (
      <div className="card p-8 flex items-center justify-center gap-3 text-slate-500">
        <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
        <span className="text-sm">正在加载系统设置...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Site & Notice */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200/80 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">站点与公告</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            配置对外访问地址、自定义页脚与系统公告内容。
          </p>
        </div>
        <div className="p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              服务器地址
            </label>
            <input
              type="text"
              value={inputs.ServerAddress}
              onChange={(e) =>
                setInputs((p) => ({ ...p, ServerAddress: e.target.value }))
              }
              placeholder="例如：https://wechat.yourdomain.com"
              className="input-field font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              页脚 HTML
            </label>
            <input
              type="text"
              value={inputs.FooterHTML}
              onChange={(e) =>
                setInputs((p) => ({ ...p, FooterHTML: e.target.value }))
              }
              placeholder="留空则使用默认页脚"
              className="input-field font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              系统公告
            </label>
            <textarea
              rows={4}
              value={inputs.Notice}
              onChange={(e) =>
                setInputs((p) => ({ ...p, Notice: e.target.value }))
              }
              placeholder="在此输入新的公告内容"
              className="input-field"
            />
          </div>
        </div>
        <div className="border-t border-slate-200/80 bg-slate-50/70 px-6 py-3.5 flex justify-end">
          <button
            type="button"
            disabled={savingSection === 'site'}
            onClick={() =>
              saveKeys(
                'site',
                ['ServerAddress', 'FooterHTML', 'Notice'],
                (key, val) =>
                  key === 'ServerAddress' ? val.trim().replace(/\/+$/, '') : val
              )
            }
            className="btn-primary"
          >
            <Save className="h-4 w-4" />
            {savingSection === 'site' ? '保存中...' : '保存站点设置'}
          </button>
        </div>
      </div>

      {/* Access Switches */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200/80 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            登录与注册策略
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            开关切换后实时生效。
          </p>
        </div>
        <div className="p-6 divide-y divide-slate-100">
          <ToggleRow
            label="允许密码登录"
            description="关闭后仅支持第三方 OAuth 登录"
            checked={inputs.PasswordLoginEnabled === 'true'}
            disabled={savingSection === 'PasswordLoginEnabled'}
            onToggle={() => handleToggle('PasswordLoginEnabled')}
          />
          <ToggleRow
            label="允许新用户注册"
            description="建议在纯内部使用场景下保持关闭"
            checked={inputs.RegisterEnabled === 'true'}
            disabled={savingSection === 'RegisterEnabled'}
            onToggle={() => handleToggle('RegisterEnabled')}
          />
          <ToggleRow
            label="强制邮箱验证"
            description="新用户注册时必须通过 SMTP 邮箱验证码校验"
            checked={inputs.EmailVerificationEnabled === 'true'}
            disabled={savingSection === 'EmailVerificationEnabled'}
            onToggle={() => handleToggle('EmailVerificationEnabled')}
          />
          <ToggleRow
            label="允许 GitHub 账户登录"
            description="需先配置下方 GitHub Client ID 与 Client Secret"
            checked={inputs.GitHubOAuthEnabled === 'true'}
            disabled={savingSection === 'GitHubOAuthEnabled'}
            onToggle={() => handleToggle('GitHubOAuthEnabled')}
          />
        </div>
      </div>

      {/* SMTP */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200/80 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">SMTP 邮件服务</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            用于发送邮箱验证码和密码重置邮件（访问凭证默认明文回显）。
          </p>
        </div>
        <div className="p-6 grid grid-cols-1 gap-5 md:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              SMTP 服务器地址
            </label>
            <input
              type="text"
              value={inputs.SMTPServer}
              onChange={(e) =>
                setInputs((p) => ({ ...p, SMTPServer: e.target.value }))
              }
              placeholder="例如：smtp.qq.com"
              className="input-field font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              SMTP 账户
            </label>
            <input
              type="text"
              value={inputs.SMTPAccount}
              onChange={(e) =>
                setInputs((p) => ({ ...p, SMTPAccount: e.target.value }))
              }
              placeholder="发件人邮箱"
              className="input-field font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              SMTP 访问凭证
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={inputs.SMTPToken}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, SMTPToken: e.target.value }))
                }
                placeholder="授权码或密码"
                className="input-field font-mono"
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => copyText(inputs.SMTPToken, 'SMTP 凭证已复制')}
                disabled={!inputs.SMTPToken}
                className="btn-secondary shrink-0"
              >
                <Copy className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-200/80 bg-slate-50/70 px-6 py-3.5 flex justify-end">
          <button
            type="button"
            disabled={savingSection === 'smtp'}
            onClick={() =>
              saveKeys('smtp', ['SMTPServer', 'SMTPAccount', 'SMTPToken'])
            }
            className="btn-primary"
          >
            <Save className="h-4 w-4" />
            {savingSection === 'smtp' ? '保存中...' : '保存 SMTP 设置'}
          </button>
        </div>
      </div>

      {/* GitHub OAuth */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200/80 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">GitHub OAuth</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            配置第三方 GitHub 登录参数（密钥默认明文回显）。
          </p>
        </div>
        <div className="p-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              GitHub Client ID
            </label>
            <input
              type="text"
              value={inputs.GitHubClientId}
              onChange={(e) =>
                setInputs((p) => ({ ...p, GitHubClientId: e.target.value }))
              }
              className="input-field font-mono"
              autoComplete="off"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              GitHub Client Secret
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={inputs.GitHubClientSecret}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, GitHubClientSecret: e.target.value }))
                }
                className="input-field font-mono"
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() =>
                  copyText(inputs.GitHubClientSecret, 'GitHub Secret 已复制')
                }
                disabled={!inputs.GitHubClientSecret}
                className="btn-secondary shrink-0"
              >
                <Copy className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-200/80 bg-slate-50/70 px-6 py-3.5 flex justify-end">
          <button
            type="button"
            disabled={savingSection === 'github'}
            onClick={() =>
              saveKeys('github', ['GitHubClientId', 'GitHubClientSecret'])
            }
            className="btn-primary"
          >
            <Save className="h-4 w-4" />
            {savingSection === 'github' ? '保存中...' : '保存 GitHub 设置'}
          </button>
        </div>
      </div>
    </div>
  );
}
