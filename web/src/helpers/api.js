import axios from 'axios';
import { showError } from './utils';

export const API = axios.create({
  baseURL: '',
});

API.interceptors.response.use(
  (response) => response,
  (error) => {
    showError(error);
    return Promise.reject(error);
  }
);
