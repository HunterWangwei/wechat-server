import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { API, showError } from './helpers';
import Layout from './components/Layout';
import { PrivateRoute } from './components/PrivateRoute';
import Dashboard from './pages/Dashboard';
import SystemSettingsPage from './pages/SystemSettingsPage';
import UsersPage from './pages/UsersPage';
import UserFormPage from './pages/UserFormPage';
import ProfilePage from './pages/ProfilePage';
import AboutPage from './pages/AboutPage';
import NotFoundPage from './pages/NotFoundPage';
import {
  GitHubOAuthPage,
  LoginPage,
  PasswordResetPage,
  RegisterPage,
} from './pages/AuthPages';

export default function App() {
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

  return (
    <Layout status={status}>
      <Routes>
        <Route
          path="/"
          element={<Dashboard status={status} onRefreshStatus={loadStatus} />}
        />
        <Route path="/setting" element={<Navigate to="/" replace />} />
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
        <Route path="/about" element={<AboutPage status={status} />} />
        <Route path="/login" element={<LoginPage status={status} />} />
        <Route path="/register" element={<RegisterPage status={status} />} />
        <Route path="/reset" element={<PasswordResetPage />} />
        <Route path="/oauth/github" element={<GitHubOAuthPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
}
