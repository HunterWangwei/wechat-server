import axios from 'axios';
import { showError } from './utils';

export const API = axios.create({
  baseURL: '',
});

API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      localStorage.removeItem('user');
      if (window.location.pathname !== '/login') {
        window.location.replace('/login');
      }
    }
    showError(error);
    return Promise.reject(error);
  }
);
