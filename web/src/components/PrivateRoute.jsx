import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getStoredUser } from '../helpers/utils';

export function PrivateRoute({ children, requireRoot = false, requireAdmin = false }) {
  const location = useLocation();
  const user = getStoredUser();

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (requireRoot && user.role < 100) {
    return <Navigate to="/" replace />;
  }
  if (requireAdmin && user.role < 10) {
    return <Navigate to="/" replace />;
  }
  return children;
}
