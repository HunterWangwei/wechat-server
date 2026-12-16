import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Github, Lock, Mail, RefreshCw, User } from 'lucide-react';
import { API, showError, showSuccess } from '../helpers';
import { useUser } from '../context/UserContext';

export function LoginPage({ status }) {
  const [inputs, setInputs] = useState({ username: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [userState, userDispatch] = useUser();
  const navigate = useNavigate();

  if (userState.user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!inputs.username || !inputs.password) {
      showError('请输入用户名和密码');
      return;
    }
    setLoading(true);
    try {
      const res = await API.post('/api/user/login', inputs);
      const { success, message, data } = res.data;
      if (success) {
        userDispatch({ type: 'login', payload: data });
        localStorage.setItem('user', JSON.stringify(data));
        showSuccess('登录成功');
        navigate('/');
      } else {
        showError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <div className="card p-7 sm:p-8">
        <div className="text-center mb-6">
          <img
            src="/logo.png"
            alt="Logo"
            className="mx-auto h-12 w-12 rounded-2xl shadow-sm"
          />
          <h1 className="mt-4 text-xl font-bold text-slate-900">管理员登录</h1>
          <p className="mt-1 text-sm text-slate-500">
            登录后直接管理微信公众号接入与系统配置
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              用户名
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={inputs.username}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, username: e.target.value }))
                }
                placeholder="请输入用户名"
                className="input-field pl-9"
                autoComplete="username"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              密码
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                value={inputs.password}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, password: e.target.value }))
                }
                placeholder="请输入密码"
                className="input-field pl-9"
                autoComplete="current-password"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-2.5"
          >
            {loading ? '登录中...' : '登录控制台'}
          </button>
        </form>

        {status?.github_oauth && (
          <div className="mt-5">
            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-slate-400">或</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                window.open(
                  `https://github.com/login/oauth/authorize?client_id=${status.github_client_id}&scope=user:email`,
                  '_self'
                )
              }
              className="btn-secondary w-full"
            >
              <Github className="h-4 w-4" />
              使用 GitHub 登录
            </button>
          </div>
        )}

        <div className="mt-6 flex items-center justify-between text-xs text-slate-500">
          <Link to="/reset" className="hover:text-emerald-600 transition">
            忘记密码？
          </Link>
          {status?.register_enabled && (
            <Link to="/register" className="hover:text-emerald-600 transition">
              注册新账号
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export function RegisterPage({ status }) {
  const [inputs, setInputs] = useState({
    username: '',
    password: '',
    password2: '',
    email: '',
    verification_code: '',
  });
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const navigate = useNavigate();

  const sendCode = async () => {
    if (!inputs.email) {
      showError('请先输入邮箱地址');
      return;
    }
    setSendingCode(true);
    try {
      const res = await API.get(
        `/api/verification?email=${encodeURIComponent(inputs.email)}`
      );
      if (res.data.success) {
        showSuccess('验证码已发送，请查收邮件');
      } else {
        showError(res.data.message);
      }
    } finally {
      setSendingCode(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (inputs.password.length < 8) {
      showError('密码长度不得少于 8 位');
      return;
    }
    if (inputs.password !== inputs.password2) {
      showError('两次输入的密码不一致');
      return;
    }
    setLoading(true);
    try {
      const res = await API.post('/api/user/register', inputs);
      if (res.data.success) {
        showSuccess('注册成功，请登录');
        navigate('/login');
      } else {
        showError(res.data.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <div className="card p-7 sm:p-8">
        <div className="text-center mb-6">
          <h1 className="text-xl font-bold text-slate-900">新用户注册</h1>
          <p className="mt-1 text-sm text-slate-500">创建控制台访问账号</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            value={inputs.username}
            onChange={(e) =>
              setInputs((p) => ({ ...p, username: e.target.value }))
            }
            placeholder="用户名（最长 12 位）"
            className="input-field"
          />
          <input
            type="password"
            value={inputs.password}
            onChange={(e) =>
              setInputs((p) => ({ ...p, password: e.target.value }))
            }
            placeholder="密码（8 ~ 20 位）"
            className="input-field"
          />
          <input
            type="password"
            value={inputs.password2}
            onChange={(e) =>
              setInputs((p) => ({ ...p, password2: e.target.value }))
            }
            placeholder="确认密码"
            className="input-field"
          />

          {status?.email_verification && (
            <>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={inputs.email}
                  onChange={(e) =>
                    setInputs((p) => ({ ...p, email: e.target.value }))
                  }
                  placeholder="邮箱地址"
                  className="input-field"
                />
                <button
                  type="button"
                  disabled={sendingCode}
                  onClick={sendCode}
                  className="btn-secondary shrink-0"
                >
                  {sendingCode ? '发送中' : '获取验证码'}
                </button>
              </div>
              <input
                type="text"
                value={inputs.verification_code}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, verification_code: e.target.value }))
                }
                placeholder="邮箱验证码"
                className="input-field"
              />
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-2.5"
          >
            {loading ? '提交中...' : '注册'}
          </button>
        </form>

        <div className="mt-5 text-center text-xs text-slate-500">
          已有账号？
          <Link to="/login" className="ml-1 text-emerald-600 hover:underline">
            立即登录
          </Link>
        </div>
      </div>
    </div>
  );
}

export function PasswordResetPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email) {
      showError('请输入邮箱地址');
      return;
    }
    setLoading(true);
    try {
      const res = await API.get(
        `/api/reset_password?email=${encodeURIComponent(email)}`
      );
      if (res.data.success) {
        showSuccess('重置邮件已发送，请查收邮箱');
      } else {
        showError(res.data.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <div className="card p-7 sm:p-8">
        <div className="text-center mb-6">
          <h1 className="text-xl font-bold text-slate-900">重置密码</h1>
          <p className="mt-1 text-sm text-slate-500">
            输入注册邮箱以接收密码重置链接
          </p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="请输入邮箱地址"
              className="input-field pl-9"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-2.5"
          >
            {loading ? '发送中...' : '发送重置邮件'}
          </button>
        </form>
        <div className="mt-5 text-center text-xs text-slate-500">
          <Link to="/login" className="text-emerald-600 hover:underline">
            返回登录
          </Link>
        </div>
      </div>
    </div>
  );
}

export function GitHubOAuthPage() {
  const [searchParams] = useSearchParams();
  const [, userDispatch] = useUser();
  const navigate = useNavigate();

  useEffect(() => {
    const code = searchParams.get('code');
    if (!code) {
      navigate('/login');
      return;
    }
    const run = async () => {
      try {
        const res = await API.get(
          `/api/oauth/github?code=${encodeURIComponent(code)}`
        );
        const { success, message, data } = res.data;
        if (success) {
          userDispatch({ type: 'login', payload: data });
          localStorage.setItem('user', JSON.stringify(data));
          showSuccess('GitHub 登录成功');
          navigate('/');
        } else {
          showError(message);
          navigate('/login');
        }
      } catch {
        navigate('/login');
      }
    };
    run();
  }, [searchParams, userDispatch, navigate]);

  return (
    <div className="card p-8 flex items-center gap-3 text-slate-600">
      <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
      <span className="text-sm">正在完成 GitHub 授权登录...</span>
    </div>
  );
}
