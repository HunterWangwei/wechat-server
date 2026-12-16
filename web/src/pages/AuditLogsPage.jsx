import React, { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  Eye,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { API, copyText, showError, showSuccess } from '../helpers';

const ACTION_META = {
  issue_code: {
    label: '签发验证码',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  },
  exchange_code: {
    label: '换取 OpenID 成功',
    cls: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  },
  exchange_code_miss: {
    label: '验证码无效/过期',
    cls: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  },
  verify_server: {
    label: '服务器接入验证',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  },
  ignore_message: {
    label: '忽略普通消息',
    cls: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  },
  rate_limited: {
    label: '频率受限',
    cls: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  },
  rejected_signature: {
    label: '拦截：签名无效',
    cls: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  },
  rejected_to_user: {
    label: '拦截：接收方不匹配',
    cls: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  },
  rejected_from_user: {
    label: '拦截：非法 OpenID',
    cls: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  },
  rejected_decrypt: {
    label: '拦截：AES 解密失败',
    cls: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  },
  rejected_xml: {
    label: '拦截：XML 非法',
    cls: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  },
};

function formatTime(ts) {
  if (!ts) return '—';
  return new Date(ts * 1000).toLocaleString('zh-CN', { hour12: false });
}

function ActionBadge({ action }) {
  const meta = ACTION_META[action] || {
    label: action || '未知',
    cls: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.cls}`}
    >
      {meta.label}
    </span>
  );
}

export default function AuditLogsPage() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [loading, setLoading] = useState(true);

  const [keyword, setKeyword] = useState('');
  const [action, setAction] = useState('');
  const [sigFilter, setSigFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [selected, setSelected] = useState(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
      });
      if (keyword.trim()) params.set('keyword', keyword.trim());
      if (action) params.set('action', action);
      if (sigFilter) params.set('signature_valid', sigFilter);
      if (modeFilter) params.set('encrypt_mode', modeFilter);

      const res = await API.get(`/api/wechat/logs/?${params.toString()}`);
      const { success, message, data } = res.data;
      if (success && data) {
        setItems(data.items || []);
        setTotal(data.total || 0);
      } else {
        showError(message || '加载审计日志失败');
      }
    } finally {
      setLoading(false);
    }
  }, [page, keyword, action, sigFilter, modeFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleClear = async (days) => {
    const tip =
      days > 0
        ? `确定要清理 ${days} 天前的回调审计日志吗？`
        : '确定要清空全部微信回调审计日志吗？此操作不可恢复。';
    if (!window.confirm(tip)) return;
    const res = await API.delete(`/api/wechat/logs/?older_than_days=${days}`);
    if (res.data.success) {
      showSuccess(res.data.message || '日志已清理');
      setPage(1);
      await loadLogs();
    } else {
      showError(res.data.message);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            回调审计日志
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            完整记录每次微信回调（含验签、加解密、原始 XML、来源 IP 与 UA）及外部换取 OpenID 记录，共 {total} 条。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={loadLogs} className="btn-secondary">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
          <button
            type="button"
            onClick={() => handleClear(30)}
            className="btn-secondary"
          >
            <Trash2 className="h-4 w-4" />
            清理 30 天前
          </button>
          <button
            type="button"
            onClick={() => handleClear(0)}
            className="btn-danger py-2 px-3.5 text-sm"
          >
            清空全部
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setPage(1);
            }}
            placeholder="搜索 OpenID / IP / 内容 / 原因..."
            className="input-field pl-9"
          />
        </div>

        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          className="input-field"
        >
          <option value="">全部处理结果</option>
          {Object.entries(ACTION_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </select>

        <select
          value={sigFilter}
          onChange={(e) => {
            setSigFilter(e.target.value);
            setPage(1);
          }}
          className="input-field"
        >
          <option value="">全部验签状态</option>
          <option value="true">验签通过</option>
          <option value="false">验签失败</option>
        </select>

        <select
          value={modeFilter}
          onChange={(e) => {
            setModeFilter(e.target.value);
            setPage(1);
          }}
          className="input-field"
        >
          <option value="">全部模式</option>
          <option value="plain">明文模式 (plain)</option>
          <option value="aes">安全模式 (aes)</option>
          <option value="internal">内部换码 (internal)</option>
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200/80 text-sm">
            <thead className="bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3.5">时间</th>
                <th className="px-4 py-3.5">来源 IP / 模式</th>
                <th className="px-4 py-3.5">验签</th>
                <th className="px-4 py-3.5">FromUserName (OpenID)</th>
                <th className="px-4 py-3.5">处理结果</th>
                <th className="px-4 py-3.5">状态码</th>
                <th className="px-4 py-3.5 text-right">详情</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                    正在加载审计日志...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                    暂无匹配的审计日志记录
                  </td>
                </tr>
              ) : (
                items.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-slate-50/70 transition cursor-pointer"
                    onClick={() => setSelected(log)}
                  >
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-slate-600">
                      {formatTime(log.created_at)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-slate-900">
                        {log.client_ip || '—'}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {log.method} · {log.encrypt_mode}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {log.signature_valid ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          通过
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          失败
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-[220px]">
                      <div className="truncate font-mono text-xs text-slate-800">
                        {log.from_user_name || '—'}
                      </div>
                      {log.detail && (
                        <div className="truncate text-[11px] text-slate-400">
                          {log.detail}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <ActionBadge action={log.action} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-xs">
                      <span
                        className={
                          log.http_status >= 400
                            ? 'font-semibold text-rose-600'
                            : 'text-slate-700'
                        }
                      >
                        {log.http_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected(log);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        详情
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="border-t border-slate-200/80 bg-slate-50/60 px-5 py-3 flex items-center justify-between text-xs text-slate-600">
            <span>
              第 {page} / {totalPages} 页（共 {total} 条）
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                上一页
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setSelected(null)}
          />
          <div className="relative z-10 w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <h3 className="text-base font-semibold text-slate-900">
                  审计日志详情 #{selected.id}
                </h3>
                <ActionBadge action={selected.action} />
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 space-y-5 text-sm">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">时间</div>
                  <div className="mt-1 font-mono text-slate-800">
                    {formatTime(selected.created_at)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">请求与状态</div>
                  <div className="mt-1 font-mono text-slate-800">
                    {selected.method} {selected.path} · HTTP {selected.http_status} · {selected.encrypt_mode}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">来源 IP</div>
                  <div className="mt-1 font-mono text-slate-800">
                    {selected.client_ip || '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">验签 / 签发验证码</div>
                  <div className="mt-1 text-slate-800">
                    验签：{selected.signature_valid ? '通过' : '失败'} ｜ 签发验证码：
                    {selected.code_issued ? '是' : '否'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">FromUserName (OpenID)</div>
                  <div className="mt-1 font-mono text-slate-800 break-all">
                    {selected.from_user_name || '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">ToUserName (公众号原始 ID)</div>
                  <div className="mt-1 font-mono text-slate-800 break-all">
                    {selected.to_user_name || '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                  <div className="text-slate-400">处理说明</div>
                  <div className="mt-1 text-slate-800">{selected.detail || '—'}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                  <div className="text-slate-400">User-Agent</div>
                  <div className="mt-1 font-mono text-slate-700 break-all">
                    {selected.user_agent || '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                  <div className="text-slate-400">Query 参数</div>
                  <div className="mt-1 font-mono text-slate-700 break-all">
                    {selected.query_params || '—'}
                  </div>
                </div>
                {(selected.msg_type || selected.event || selected.content) && (
                  <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                    <div className="text-slate-400">消息字段</div>
                    <div className="mt-1 font-mono text-slate-700">
                      MsgType={selected.msg_type || '—'} | Event={selected.event || '—'} | EventKey={selected.event_key || '—'} | MsgId={selected.msg_id || 0} | Content={selected.content || '—'}
                    </div>
                  </div>
                )}
              </div>

              {selected.raw_body && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-slate-700">
                      原始请求正文（Raw XML）
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(selected.raw_body, '已复制原始正文')}
                      className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      复制
                    </button>
                  </div>
                  <pre className="rounded-xl bg-slate-900 p-4 text-xs font-mono text-slate-100 overflow-x-auto whitespace-pre-wrap break-all">
                    {selected.raw_body}
                  </pre>
                </div>
              )}

              {selected.decrypted_body && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-slate-700">
                      AES 解密后明文（Decrypted XML）
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(selected.decrypted_body, '已复制解密明文')
                      }
                      className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      复制
                    </button>
                  </div>
                  <pre className="rounded-xl bg-slate-900 p-4 text-xs font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all">
                    {selected.decrypted_body}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
