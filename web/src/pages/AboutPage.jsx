import React, { useState } from 'react';
import { marked } from 'marked';
import { ExternalLink, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { API, showError, showSuccess } from '../helpers';

const REPO_URL = 'https://github.com/HunterWangwei/wechat-server';
const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

export default function AboutPage({ status }) {
  const currentVersion = status?.version || appVersion;
  const [checking, setChecking] = useState(false);
  const [updateModal, setUpdateModal] = useState(null);

  const checkUpdate = async () => {
    setChecking(true);
    try {
      const res = await API.get('/api/release/latest');
      const { success, message, data } = res.data;
      if (!success || !data) {
        showError(message || '检查更新失败，请稍后重试');
        return;
      }
      const { tag_name, body, html_url } = data;
      if (tag_name === currentVersion) {
        showSuccess(`当前已是最新版本：${tag_name}`);
      } else {
        setUpdateModal({
          tag: tag_name,
          html: marked.parse(body || ''),
          url: html_url || `${REPO_URL}/releases/latest`,
        });
      }
    } catch {
      showError('检查更新失败，请稍后重试');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          版本与关于
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          WeChat Server 为微信公众号登录验证码与 AccessToken 托管提供轻量级服务。
        </p>
      </div>

      <div className="card p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
            当前运行版本
          </div>
          <div className="mt-1 text-xl font-bold font-mono text-slate-900">
            {currentVersion}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checking}
            onClick={checkUpdate}
            className="btn-primary"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? '检查中...' : '检查更新'}
          </button>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="btn-secondary"
          >
            GitHub 仓库
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>

      <div className="card p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          安全机制说明
        </div>
        <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-600">
          <li>
            所有微信回调请求（<code className="font-mono text-slate-800">GET/POST /api/wechat</code>）均强制校验微信 SHA1 签名与 ±5 分钟时间戳窗口。
          </li>
          <li>
            配置公众号原始 ID（<code className="font-mono text-slate-800">ToUserName</code>）后将拒绝发往其他账号的回调消息，并对发送者 OpenID 格式进行校验。
          </li>
          <li>
            后台配置接口仅对已登录的超级管理员开放，所有配置项默认明文展示以便核对与维护。
          </li>
        </ul>
      </div>

      {/* Update Modal */}
      {updateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setUpdateModal(null)}
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                发现新版本：{updateModal.tag}
              </h3>
              <button
                type="button"
                onClick={() => setUpdateModal(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className="max-h-[60vh] overflow-y-auto px-6 py-4 text-sm text-slate-700 space-y-2 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_code]:font-mono [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:rounded"
              dangerouslySetInnerHTML={{ __html: updateModal.html }}
            />
            <div className="border-t border-slate-200 bg-slate-50 px-6 py-3.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUpdateModal(null)}
                className="btn-secondary"
              >
                关闭
              </button>
              <a
                href={updateModal.url}
                target="_blank"
                rel="noreferrer"
                className="btn-primary"
              >
                前往 Release
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
