import { toast } from 'sonner';

export function getStoredUser() {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function isAdmin(user = getStoredUser()) {
  return Boolean(user && user.role >= 10);
}

export function isRoot(user = getStoredUser()) {
  return Boolean(user && user.role >= 100);
}

export async function copyText(text, successMsg = '已复制到剪贴板') {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    if (successMsg) toast.success(successMsg);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      if (successMsg) toast.success(successMsg);
      return true;
    } catch {
      toast.error('复制失败，请手动复制');
      return false;
    } finally {
      document.body.removeChild(textarea);
    }
  }
}

export function generateRandomToken(length = 32) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function showError(error) {
  if (!error) return;
  if (typeof error === 'string') {
    toast.error(error);
    return;
  }
  const status = error?.response?.status;
  if (status === 429) {
    toast.error('请求过于频繁，请稍后再试');
    return;
  }
  if (status === 500) {
    toast.error('服务器内部错误，请检查服务日志');
    return;
  }
  if (status === 401 || status === 403) {
    toast.error(error?.response?.data?.message || '无权执行该操作或登录已过期');
    return;
  }
  toast.error(error?.response?.data?.message || error?.message || '操作失败');
}

export function showSuccess(message) {
  toast.success(message);
}

export function showInfo(message) {
  toast.info(message);
}
