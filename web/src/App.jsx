import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { API, showError } from './helpers';
import Layout from './components/Layout';
import { PrivateRoute } from './components/PrivateRoute';
import Dashboard from './pages/Dashboard';
import AuditLogsPage from './pages/AuditLogsPage';
import SystemSettingsPage from './pages/SystemSettingsPage';
import UsersPage from './pages/UsersPage';
import UserFormPage from './pages/UserFormPage';
import ProfilePage from './pages/ProfilePage';
import AboutPage from './pages/AboutPage';
import NotFoundPage from './pages/NotFoundPage';
import { useUser } from './context/UserContext';
import {
  GitHubOAuthPage,
  LoginPage,
  PasswordResetPage,
  RegisterPage,
} from './pages/AuthPages';

export default function App() {
  const [userState, userDispatch] = useUser();
  const [status, setStatus] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('status') || '{}');
    } catch {
      return {};
    }
  });

  const loadStatus = useCallback(async () => {
    try {
      const res = await API.get('/api/status');
      const { success, data } = res.data;
      if (success && data) {
        setStatus(data);
        localStorage.setItem('status', JSON.stringify(data));
      } else {
        showError('无法正常连接至服务器');
      }
    } catch {
      // handled by axios interceptor
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!userState.user) return;
    const verifySession = async () => {
      try {
        const res = await API.get('/api/user/self');
        if (res.data?.success && res.data?.data) {
          userDispatch({ type: 'login', payload: res.data.data });
          localStorage.setItem('user', JSON.stringify(res.data.data));
        } else {
          userDispatch({ type: 'logout' });
          localStorage.removeItem('user');
        }
      } catch {
        userDispatch({ type: 'logout' });
        localStorage.removeItem('user');
      }
    };
    verifySession();
    // Only verify once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Layout status={status}>
      <Routes>
        <Route
          path="/"
          element={
            <PrivateRoute>
              <Dashboard status={status} onRefreshStatus={loadStatus} />
            </PrivateRoute>
          }
        />
        <Route path="/setting" element={<Navigate to="/" replace />} />
        <Route
          path="/audit-logs"
          element={
            <PrivateRoute requireRoot>
              <AuditLogsPage />
            </PrivateRoute>
          }
        />
        <Route
          path="/settings/system"
          element={
            <PrivateRoute requireRoot>
              <SystemSettingsPage onRefreshStatus={loadStatus} />
            </PrivateRoute>
          }
        />
        <Route
          path="/user"
          element={
            <PrivateRoute requireAdmin>
              <UsersPage />
            </PrivateRoute>
          }
        />
        <Route
          path="/user/add"
          element={
            <PrivateRoute requireAdmin>
              <UserFormPage mode="add" />
            </PrivateRoute>
          }
        />
        <Route
          path="/user/edit/:id"
          element={
            <PrivateRoute requireAdmin>
              <UserFormPage mode="edit" />
            </PrivateRoute>
          }
        />
        <Route
          path="/user/edit"
          element={
            <PrivateRoute>
              <UserFormPage mode="edit" />
            </PrivateRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <PrivateRoute>
              <ProfilePage />
            </PrivateRoute>
          }
        />
        <Route
          path="/about"
          element={
            <PrivateRoute>
              <AboutPage status={status} />
            </PrivateRoute>
          }
        />
        <Route path="/login" element={<LoginPage status={status} />} />
        <Route path="/register" element={<RegisterPage status={status} />} />
        <Route path="/reset" element={<PasswordResetPage />} />
        <Route path="/oauth/github" element={<GitHubOAuthPage />} />
        <Route
          path="*"
          element={
            <PrivateRoute>
              <NotFoundPage />
            </PrivateRoute>
          }
        />
      </Routes>
    </Layout>
  );
}
