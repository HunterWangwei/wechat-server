import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { API, showError, showSuccess } from '../helpers';

export default function UserFormPage({ mode = 'edit' }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const isAdd = mode === 'add';

  const [loading, setLoading] = useState(!isAdd);
  const [saving, setSaving] = useState(false);
  const [inputs, setInputs] = useState({
    username: '',
    display_name: '',
    password: '',
  });

  useEffect(() => {
    if (isAdd) return;
    const loadUser = async () => {
      setLoading(true);
      try {
        const res = await API.get(id ? `/api/user/${id}` : '/api/user/self');
        const { success, message, data } = res.data;
        if (success && data) {
          setInputs({
            username: data.username || '',
            display_name: data.display_name || '',
            password: '',
          });
        } else {
          showError(message);
        }
      } finally {
        setLoading(false);
      }
    };
    loadUser();
  }, [id, isAdd]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isAdd && (!inputs.username.trim() || !inputs.password.trim())) {
      showError('请输入用户名和密码');
      return;
    }
    setSaving(true);
    try {
      let res;
      if (isAdd) {
        res = await API.post('/api/user/', inputs);
      } else if (id) {
        res = await API.put('/api/user/', { ...inputs, id: parseInt(id, 10) });
      } else {
        res = await API.put('/api/user/self', inputs);
      }
      if (res.data.success) {
        showSuccess(isAdd ? '用户创建成功' : '用户信息已更新');
        navigate(id || isAdd ? '/user' : '/profile');
      } else {
        showError(res.data.message);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <Link
          to={id || isAdd ? '/user' : '/profile'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {isAdd ? '添加新用户' : id ? '编辑用户' : '更新个人信息'}
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="card overflow-hidden">
        <div className="p-6 space-y-5">
          {loading ? (
            <div className="py-8 text-center text-sm text-slate-500">
              正在加载用户信息...
            </div>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  用户名
                </label>
                <input
                  type="text"
                  value={inputs.username}
                  onChange={(e) =>
                    setInputs((p) => ({ ...p, username: e.target.value }))
                  }
                  placeholder="请输入用户名"
                  className="input-field"
                  autoComplete="off"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  显示名称
                </label>
                <input
                  type="text"
                  value={inputs.display_name}
                  onChange={(e) =>
                    setInputs((p) => ({ ...p, display_name: e.target.value }))
                  }
                  placeholder="请输入显示名称"
                  className="input-field"
                  autoComplete="off"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {isAdd ? '密码' : '新密码（不修改请留空）'}
                </label>
                <input
                  type="password"
                  value={inputs.password}
                  onChange={(e) =>
                    setInputs((p) => ({ ...p, password: e.target.value }))
                  }
                  placeholder={isAdd ? '请输入密码' : '留空则保持原密码不变'}
                  className="input-field"
                  autoComplete="new-password"
                />
              </div>
            </>
          )}
        </div>

        <div className="border-t border-slate-200/80 bg-slate-50/70 px-6 py-3.5 flex justify-end gap-2">
          <Link to={id || isAdd ? '/user' : '/profile'} className="btn-secondary">
            取消
          </Link>
          <button
            type="submit"
            disabled={loading || saving}
            className="btn-primary"
          >
            <Save className="h-4 w-4" />
            {saving ? '提交中...' : '保存'}
          </button>
        </div>
      </form>
    </div>
  );
}
