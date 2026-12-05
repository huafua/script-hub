/**
 * API 呼叫模組 (嚴格原生 fetch 實作，自動處理 Token 與錯誤)
 */

const TOKEN_KEY = 'jshub_auth_token';

export const authStorage = {
  getToken() {
    return localStorage.getItem(TOKEN_KEY);
  },
  setToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
  },
  removeToken() {
    localStorage.removeItem(TOKEN_KEY);
  },
  hasToken() {
    return !!localStorage.getItem(TOKEN_KEY);
  }
};

/**
 * 基礎請求函式
 */
async function request(url, options = {}) {
  const token = authStorage.getToken();
  const headers = { ...options.headers };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // 若非 FormData 則加上 Content-Type: application/json
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  const contentType = response.headers.get('content-type');
  let data = null;

  if (contentType && contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    const errorMsg = (data && data.error) ? data.error : (typeof data === 'string' ? data : `請求失敗 (HTTP ${response.status})`);
    const error = new Error(errorMsg);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const api = {
  // --- 認證相關 ---
  async login(username, password) {
    const res = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    if (res.token) {
      authStorage.setToken(res.token);
    }
    return res;
  },

  async resetPassword(username = 'admin') {
    return request('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ username })
    });
  },

  async logout() {
    try {
      await request('/api/auth/logout', { method: 'POST' });
    } finally {
      authStorage.removeToken();
    }
  },

  async getMe() {
    return request('/api/auth/me');
  },

  // --- 腳本管理相關 ---
  async getScripts(page = 1, limit = 10, search = '') {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit)
    });
    if (search) {
      params.append('search', search);
    }
    return request(`/api/scripts?${params.toString()}`);
  },

  async uploadScript(formData) {
    return request('/api/scripts/upload', {
      method: 'POST',
      body: formData
    });
  },

  async updateScript(id, { name, description }) {
    return request(`/api/scripts/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, description })
    });
  },

  async deleteScript(id) {
    return request(`/api/scripts/${id}`, {
      method: 'DELETE'
    });
  },

  async executeScript(id) {
    return request(`/api/scripts/${id}/execute`, {
      method: 'POST'
    });
  },

  async getScriptLogs(id) {
    return request(`/api/scripts/${id}/logs`);
  }
};

export default api;
