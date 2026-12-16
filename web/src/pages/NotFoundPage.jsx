import React from 'react';
import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="card p-10 text-center max-w-md mx-auto">
      <div className="text-4xl font-bold font-mono text-slate-300">404</div>
      <h1 className="mt-3 text-lg font-semibold text-slate-900">页面不存在</h1>
      <p className="mt-1 text-sm text-slate-500">
        你访问的路径未找到，请返回控制台首页。
      </p>
      <Link to="/" className="btn-primary mt-6">
        返回首页
      </Link>
    </div>
  );
}
