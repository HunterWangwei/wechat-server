import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import {
  API,
  copyText,
  generateRandomToken,
  showError,
  showSuccess,
} from '../helpers';

const INITIAL_WECHAT = {
  WeChatToken: '',
  WeChatAppID: '',
  WeChatAppSecret: '',
  WeChatEncodingAESKey: '',
  WeChatOwnerID: '',
  WeChatMenu: '',
};

const BASIC_KEYS = [
  'WeChatToken',
  'WeChatAppID',
  'WeChatAppSecret',
  'WeChatEncodingAESKey',
  'WeChatOwnerID',
];

export default function WeChatConfigPanel({ serverAddress, onSaved }) {
  const [inputs, setInputs] = useState(INITIAL_WECHAT);
  const [origin, setOrigin] = useState(INITIAL_WECHAT);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingMenu, setSavingMenu] = useState(false);

  const loadOptions = async () => {
    setLoading(true);
    try {
      const res = await API.get('/api/option/');
      const { success, message, data } = res.data;
      if (success) {
        const next = { ...INITIAL_WECHAT };
        (data || []).forEach((item) => {
          if (item.key in next) {
            next[item.key] = item.value ?? '';
          }
        });
        setInputs(next);
        setOrigin(next);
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

  const callbackUrl = useMemo(() => {
    const base = (serverAddress || window.location.origin).replace(/\/+$/, '');
    return `${base}/api/wechat`;
  }, [serverAddress]);

  const dirtyBasicKeys = useMemo(
    () => BASIC_KEYS.filter((k) => inputs[k] !== origin[k]),
    [inputs, origin]
  );

  const menuDirty = inputs.WeChatMenu !== origin.WeChatMenu;

  const menuJsonStatus = useMemo(() => {
    if (!inputs.WeChatMenu.trim()) {
      return { valid: false, message: '菜单内容为空' };
    }
    try {
      JSON.parse(inputs.WeChatMenu);
      return { valid: true, message: 'JSON 格式有效' };
    } catch (err) {
      return { valid: false, message: `JSON 语法错误：${err.message}` };
    }
  }, [inputs.WeChatMenu]);

  const handleChange = (key, value) => {
    setInputs((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveBasic = async () => {
    if (dirtyBasicKeys.length === 0) return;
    setSavingConfig(true);
    try {
      for (const key of dirtyBasicKeys) {
        const res = await API.put('/api/option/', {
          key,
          value: inputs[key].trim(),
        });
        if (!res.data.success) {
          showError(res.data.message || `保存 ${key} 失败`);
          return;
        }
      }
      const next = { ...inputs };
      dirtyBasicKeys.forEach((k) => {
        next[k] = next[k].trim();
      });
      setInputs(next);
      setOrigin((prev) => {
        const updated = { ...prev };
        dirtyBasicKeys.forEach((k) => {
          updated[k] = next[k];
        });
        return updated;
      });
      showSuccess('微信配置已保存');
      if (onSaved) onSaved();
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResetBasic = () => {
    setInputs((prev) => {
      const next = { ...prev };
      BASIC_KEYS.forEach((k) => {
        next[k] = origin[k];
      });
      return next;
    });
  };

  const handleFormatMenu = () => {
    try {
      const parsed = JSON.parse(inputs.WeChatMenu);
      handleChange('WeChatMenu', JSON.stringify(parsed, null, 2));
      showSuccess('已格式化菜单 JSON');
    } catch (err) {
      showError(`无法格式化：${err.message}`);
    }
  };

  const handleSaveMenu = async () => {
    if (!menuJsonStatus.valid) {
      showError(menuJsonStatus.message);
      return;
    }
    setSavingMenu(true);
    try {
      const res = await API.put('/api/option/', {
        key: 'WeChatMenu',
        value: inputs.WeChatMenu,
      });
      if (res.data.success) {
        setOrigin((prev) => ({ ...prev, WeChatMenu: inputs.WeChatMenu }));
        showSuccess('公众号菜单已保存并同步至微信');
      } else {
        showError(res.data.message || '菜单同步失败');
      }
    } finally {
      setSavingMenu(false);
    }
  };

  if (loading) {
    return (
      <div className="card p-8 flex items-center justify-center gap-3 text-slate-500">
        <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
        <span className="text-sm">正在加载微信后台配置...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Callback Endpoint Banner */}
      <div className="card p-4 sm:p-5 bg-gradient-to-r from-emerald-50/70 via-white to-white border-emerald-200/70">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              微信公众号服务器回调地址（URL）
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <code className="truncate rounded-lg bg-slate-900 px-3 py-1.5 font-mono text-xs sm:text-sm text-emerald-300">
                {callbackUrl}
              </code>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => copyText(callbackUrl, '回调地址已复制')}
              className="btn-secondary"
            >
              <Copy className="h-4 w-4" />
              复制地址
            </button>
            <button
              type="button"
              onClick={loadOptions}
              className="btn-secondary"
              title="重新加载配置"
            >
              <RefreshCw className="h-4 w-4" />
              刷新
            </button>
          </div>
        </div>
      </div>

      {/* Main WeChat Credentials & Security Form */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200/80 px-6 py-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              公众号接入与安全配置
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              所有配置项默认明文显示，修改后点击底部按钮统一保存，不会因误输入立即覆盖线上配置。
            </p>
          </div>
          {dirtyBasicKeys.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20">
              <AlertTriangle className="h-3.5 w-3.5" />
              有 {dirtyBasicKeys.length} 项未保存更改
            </span>
          )}
        </div>

        <div className="p-6 space-y-5">
          {/* WeChatToken */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium text-slate-700">
                令牌（Token）
                <span className="ml-1.5 text-xs font-normal text-rose-600">
                  必填 · 用于校验微信回调签名
                </span>
              </label>
              <button
                type="button"
                onClick={() => handleChange('WeChatToken', generateRandomToken(32))}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                随机生成 32 位 Token
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={inputs.WeChatToken}
                onChange={(e) => handleChange('WeChatToken', e.target.value)}
                placeholder="与微信公众号后台「服务器配置」中的 Token 保持一致"
                className="input-field font-mono"
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => copyText(inputs.WeChatToken, 'Token 已复制')}
                disabled={!inputs.WeChatToken}
                className="btn-secondary shrink-0"
                title="复制 Token"
              >
                <Copy className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* AppID & AppSecret */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                开发者 ID（AppID）
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inputs.WeChatAppID}
                  onChange={(e) => handleChange('WeChatAppID', e.target.value)}
                  placeholder="形如 wx1234567890abcdef"
                  className="input-field font-mono"
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => copyText(inputs.WeChatAppID, 'AppID 已复制')}
                  disabled={!inputs.WeChatAppID}
                  className="btn-secondary shrink-0"
                  title="复制 AppID"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                开发者密码（AppSecret）
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inputs.WeChatAppSecret}
                  onChange={(e) => handleChange('WeChatAppSecret', e.target.value)}
                  placeholder="微信公众号开发者密码"
                  className="input-field font-mono"
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => copyText(inputs.WeChatAppSecret, 'AppSecret 已复制')}
                  disabled={!inputs.WeChatAppSecret}
                  className="btn-secondary shrink-0"
                  title="复制 AppSecret"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* OwnerID & EncodingAESKey */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                公众号原始 ID（ToUserName）
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inputs.WeChatOwnerID}
                  onChange={(e) => handleChange('WeChatOwnerID', e.target.value)}
                  placeholder="形如 gh_xxxxxxxxxxxx（留空则不校验接收方）"
                  className="input-field font-mono"
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => copyText(inputs.WeChatOwnerID, '原始 ID 已复制')}
                  disabled={!inputs.WeChatOwnerID}
                  className="btn-secondary shrink-0"
                  title="复制原始 ID"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                填写后将强制校验回调 XML 的 <code className="font-mono text-slate-700">ToUserName</code> 必须与该原始 ID 一致（注意不是个人 OpenID）。
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                消息加解密密钥（EncodingAESKey）
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inputs.WeChatEncodingAESKey}
                  onChange={(e) =>
                    handleChange('WeChatEncodingAESKey', e.target.value)
                  }
                  placeholder="43 位加解密密钥（明文模式可留空）"
                  className="input-field font-mono"
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() =>
                    copyText(inputs.WeChatEncodingAESKey, 'EncodingAESKey 已复制')
                  }
                  disabled={!inputs.WeChatEncodingAESKey}
                  className="btn-secondary shrink-0"
                  title="复制 EncodingAESKey"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                已支持微信「安全模式（AES）」自动加解密与 <code className="font-mono text-slate-700">msg_signature</code> 校验；明文模式可留空。
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200/80 bg-slate-50/70 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {dirtyBasicKeys.length > 0
              ? `待保存字段：${dirtyBasicKeys.join('、')}`
              : '当前配置已与服务器同步'}
          </div>
          <div className="flex items-center gap-2">
            {dirtyBasicKeys.length > 0 && (
              <button
                type="button"
                onClick={handleResetBasic}
                className="btn-secondary"
              >
                <RotateCcw className="h-4 w-4" />
                撤销修改
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveBasic}
              disabled={savingConfig || dirtyBasicKeys.length === 0}
              className="btn-primary"
            >
              <Save className="h-4 w-4" />
              {savingConfig ? '保存中...' : '保存微信配置'}
            </button>
          </div>
        </div>
      </div>

      {/* WeChat Custom Menu Card */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200/80 px-6 py-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              公众号自定义菜单
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              点击 key 为 <code className="font-mono text-slate-700">USER_VERIFICATION</code> 的菜单项或发送「验证码」即可获取 6 位登录验证码。
            </p>
          </div>
          <a
            href="https://developers.weixin.qq.com/doc/offiaccount/Custom_Menus/Creating_Custom-Defined_Menu.html"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700"
          >
            微信菜单文档
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="p-6">
          <textarea
            value={inputs.WeChatMenu}
            onChange={(e) => handleChange('WeChatMenu', e.target.value)}
            rows={10}
            spellCheck={false}
            placeholder="请输入微信自定义菜单 JSON"
            className="input-field font-mono text-xs leading-relaxed"
          />
          <div className="mt-2.5 flex items-center justify-between text-xs">
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                menuJsonStatus.valid ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {menuJsonStatus.valid ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              {menuJsonStatus.message}
            </span>
            {menuDirty && <span className="text-amber-600">菜单内容已修改</span>}
          </div>
        </div>

        <div className="border-t border-slate-200/80 bg-slate-50/70 px-6 py-3.5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleFormatMenu}
            className="btn-secondary"
          >
            <Code2 className="h-4 w-4" />
            格式化 JSON
          </button>
          <button
            type="button"
            onClick={handleSaveMenu}
            disabled={savingMenu || !menuJsonStatus.valid}
            className="btn-primary"
          >
            <Send className="h-4 w-4" />
            {savingMenu ? '同步中...' : '保存并同步到微信'}
          </button>
        </div>
      </div>
    </div>
  );
}
