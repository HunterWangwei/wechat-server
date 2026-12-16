import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  CheckCircle,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { API, showError, showSuccess } from '../helpers';

const PAGE_SIZE = 10;

function RoleBadge({ role }) {
  if (role >= 100) {
    return (
      <span className="inline-flex items-center rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700 ring-1 ring-inset ring-purple-600/20">
        超级管理员
      </span>
    );
  }
  if (role >= 10) {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20">
        管理员
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
      普通用户
    </span>
  );
}

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await API.get('/api/user/');
      const { success, message, data } = res.data;
      if (success) {
        setUsers(data || []);
      } else {
        showError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.username || '').toLowerCase().includes(q) ||
        (u.display_name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
    );
  }, [users, keyword]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const manageUser = async (username, action) => {
    if (action === 'delete' && !window.confirm(`确定要删除用户「${username}」吗？`)) {
      return;
    }
    const res = await API.post('/api/user/manage', { username, action });
    if (res.data.success) {
      showSuccess('操作已完成');
      await loadUsers();
    } else {
      showError(res.data.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            用户管理
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            共 {users.length} 个账号，可管理角色权限与启用状态。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={loadUsers} className="btn-secondary">
            <RefreshCw className="h-4 w-4" />
            刷新
          </button>
          <Link to="/user/add" className="btn-primary">
            <Plus className="h-4 w-4" />
            添加用户
          </Link>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-200/80 p-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(1);
              }}
              placeholder="搜索用户名、显示名称或邮箱..."
              className="input-field pl-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200/80 text-sm">
            <thead className="bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">用户名</th>
                <th className="px-5 py-3.5">显示名称</th>
                <th className="px-5 py-3.5">邮箱</th>
                <th className="px-5 py-3.5">角色</th>
                <th className="px-5 py-3.5">状态</th>
                <th className="px-5 py-3.5 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    正在加载用户列表...
                  </td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    没有找到匹配的用户
                  </td>
                </tr>
              ) : (
                pageItems.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60 transition">
                    <td className="px-5 py-3.5 font-medium text-slate-900 font-mono">
                      {u.username}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">
                      {u.display_name || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">
                      {u.email || '—'}
                    </td>
                    <td className="px-5 py-3.5">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-5 py-3.5">
                      {u.status === 1 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          已激活
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                          已禁用
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => manageUser(u.username, 'promote')}
                          title="提升权限"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 transition"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => manageUser(u.username, 'demote')}
                          title="降低权限"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 transition"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            manageUser(
                              u.username,
                              u.status === 1 ? 'disable' : 'enable'
                            )
                          }
                          title={u.status === 1 ? '禁用用户' : '启用用户'}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 transition"
                        >
                          {u.status === 1 ? (
                            <Ban className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                        </button>
                        <Link
                          to={`/user/edit/${u.id}`}
                          title="编辑用户"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 transition"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => manageUser(u.username, 'delete')}
                          title="删除用户"
                          className="rounded-lg border border-rose-200 bg-rose-50/50 p-1.5 text-rose-600 hover:bg-rose-100 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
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
              第 {currentPage} / {totalPages} 页（共 {filtered.length} 条）
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                上一页
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
