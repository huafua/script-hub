/**
 * 主應用程式模組 (純原生 JS，事件驅動架構)
 */
import api, { authStorage } from './api.js';
import Modal from './modal.js';

// --- 全域狀態 ---
const state = {
  currentUser: null,
  currentPage: 1,
  pageSize: 10,
  searchKeyword: '',
  scripts: [],
  pagination: {
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1
  }
};

// --- DOM 元素快取 ---
const views = {
  login: document.getElementById('login-view'),
  dashboard: document.getElementById('dashboard-view')
};

const loginForm = document.getElementById('login-form');
const loginUsernameInput = document.getElementById('login-username');
const loginPasswordInput = document.getElementById('login-password');
const btnLoginSubmit = document.getElementById('btn-login-submit');
const btnForgotPassword = document.getElementById('btn-forgot-password');

const currentUserDisplay = document.getElementById('current-user-display');
const btnLogout = document.getElementById('btn-logout');

const inputSearch = document.getElementById('input-search');
const selectPageSize = document.getElementById('select-page-size');
const btnOpenUpload = document.getElementById('btn-open-upload');

const scriptsTableBody = document.getElementById('scripts-table-body');
const scriptsEmptyState = document.getElementById('scripts-empty-state');
const paginationInfo = document.getElementById('pagination-info');
const btnPrevPage = document.getElementById('btn-prev-page');
const btnNextPage = document.getElementById('btn-next-page');
const pageNumbersContainer = document.getElementById('page-numbers-container');

/**
 * 視圖切換
 */
function switchView(viewName) {
  if (viewName === 'login') {
    views.login.classList.remove('hidden');
    views.dashboard.classList.add('hidden');
    loginPasswordInput.value = '';
  } else if (viewName === 'dashboard') {
    views.login.classList.add('hidden');
    views.dashboard.classList.remove('hidden');
    if (state.currentUser) {
      currentUserDisplay.textContent = state.currentUser;
    }
  }
}

/**
 * 防抖函式 (Debounce)
 */
function debounce(fn, delay = 300) {
  let timer = null;
  return function (...args) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

/**
 * 格式化時間
 */
function formatDate(isoStr) {
  if (!isoStr) return '-';
  try {
    const d = new Date(isoStr);
    return d.toLocaleString('zh-TW', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
  } catch {
    return isoStr;
  }
}

/**
 * 載入腳本列表
 */
async function loadScripts() {
  try {
    scriptsTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="table-loading-cell">
          載入腳本中...
        </td>
      </tr>
    `;

    const res = await api.getScripts(state.currentPage, state.pageSize, state.searchKeyword);
    state.scripts = res.data || [];
    state.pagination = res.pagination || { total: 0, page: 1, limit: state.pageSize, totalPages: 1 };

    renderScriptsTable();
    renderPagination();
  } catch (err) {
    console.error('Load scripts error:', err);
    Modal.toast(err.message || '無法載入腳本列表', 'error');
    if (err.status === 401) {
      authStorage.removeToken();
      switchView('login');
    }
  }
}

/**
 * 渲染腳本列表表格
 */
function renderScriptsTable() {
  scriptsTableBody.innerHTML = '';

  if (state.scripts.length === 0) {
    scriptsEmptyState.classList.remove('hidden');
    return;
  }

  scriptsEmptyState.classList.add('hidden');

  state.scripts.forEach((script) => {
    const tr = document.createElement('tr');

    // 1. 名稱
    const tdName = document.createElement('td');
    const nameCell = document.createElement('div');
    nameCell.className = 'script-name-cell';
    nameCell.innerHTML = `
      <span class="script-js-icon">JS</span>
      <span>${escapeHtml(script.name)}</span>
    `;
    tdName.appendChild(nameCell);

    // 2. 描述
    const tdDesc = document.createElement('td');
    const descSpan = document.createElement('div');
    descSpan.className = 'script-desc-text';
    descSpan.title = script.description || '無描述';
    descSpan.textContent = script.description || '-';
    tdDesc.appendChild(descSpan);

    // 3. 腳本文件相對路徑
    const tdPath = document.createElement('td');
    const pathCode = document.createElement('code');
    pathCode.className = 'script-path-code';
    pathCode.textContent = script.relativePath || '-';
    tdPath.appendChild(pathCode);

    // 4. 上傳人
    const tdAuthor = document.createElement('td');
    const authorSpan = document.createElement('span');
    authorSpan.className = 'script-author-badge';
    authorSpan.textContent = script.uploadedBy || 'admin';
    tdAuthor.appendChild(authorSpan);

    // 5. 上傳時間
    const tdTime = document.createElement('td');
    const timeSpan = document.createElement('span');
    timeSpan.className = 'script-time-text';
    timeSpan.textContent = formatDate(script.uploadedAt);
    tdTime.appendChild(timeSpan);

    // 6. 操作欄位 (執行、歷史、編輯、刪除)
    const tdActions = document.createElement('td');
    const actionsGroup = document.createElement('div');
    actionsGroup.className = 'table-actions';

    // 執行按鈕
    const btnExecute = document.createElement('button');
    btnExecute.className = 'btn btn-success btn-sm';
    btnExecute.title = '執行此腳本';
    btnExecute.innerHTML = `
      <svg class="btn-svg-icon" viewBox="0 0 24 24">
        <polygon points="5 3 19 12 5 21 5 3"></polygon>
      </svg>
      <span>執行</span>
    `;
    btnExecute.addEventListener('click', () => handleExecuteScript(script, btnExecute));

    // 執行記錄按鈕
    const btnHistory = document.createElement('button');
    btnHistory.className = 'btn btn-secondary btn-sm';
    btnHistory.title = '查看歷史執行紀錄';
    btnHistory.innerHTML = `
      <svg class="btn-svg-icon" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="10"></circle>
        <polyline points="12 6 12 12 16 14"></polyline>
      </svg>
      <span>歷史</span>
    `;
    btnHistory.addEventListener('click', () => handleShowHistory(script));

    // 編輯按鈕
    const btnEdit = document.createElement('button');
    btnEdit.className = 'btn btn-secondary btn-sm';
    btnEdit.title = '編輯名稱與描述';
    btnEdit.innerHTML = `
      <svg class="btn-svg-icon" viewBox="0 0 24 24">
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
      </svg>
      <span>編輯</span>
    `;
    btnEdit.addEventListener('click', () => handleEditScript(script));

    // 刪除按鈕
    const btnDelete = document.createElement('button');
    btnDelete.className = 'btn btn-danger btn-sm';
    btnDelete.title = '刪除腳本與檔案';
    btnDelete.innerHTML = `
      <svg class="btn-svg-icon" viewBox="0 0 24 24">
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
      </svg>
      <span>刪除</span>
    `;
    btnDelete.addEventListener('click', () => handleDeleteScript(script));

    actionsGroup.appendChild(btnExecute);
    actionsGroup.appendChild(btnHistory);
    actionsGroup.appendChild(btnEdit);
    actionsGroup.appendChild(btnDelete);
    tdActions.appendChild(actionsGroup);

    tr.appendChild(tdName);
    tr.appendChild(tdDesc);
    tr.appendChild(tdPath);
    tr.appendChild(tdAuthor);
    tr.appendChild(tdTime);
    tr.appendChild(tdActions);

    scriptsTableBody.appendChild(tr);
  });
}

/**
 * 渲染分頁控制項
 */
function renderPagination() {
  const { total, page, limit, totalPages } = state.pagination;

  if (total === 0) {
    paginationInfo.textContent = '共 0 筆記錄';
    btnPrevPage.disabled = true;
    btnNextPage.disabled = true;
    pageNumbersContainer.innerHTML = '';
    return;
  }

  const startIdx = (page - 1) * limit + 1;
  const endIdx = Math.min(page * limit, total);
  paginationInfo.textContent = `顯示第 ${startIdx} 至 ${endIdx} 筆，共 ${total} 筆 (第 ${page}/${totalPages} 頁)`;

  btnPrevPage.disabled = page <= 1;
  btnNextPage.disabled = page >= totalPages;

  // 渲染頁碼按鈕
  pageNumbersContainer.innerHTML = '';
  const maxButtons = 5;
  let startPage = Math.max(1, page - Math.floor(maxButtons / 2));
  let endPage = Math.min(totalPages, startPage + maxButtons - 1);
  if (endPage - startPage < maxButtons - 1) {
    startPage = Math.max(1, endPage - maxButtons + 1);
  }

  for (let p = startPage; p <= endPage; p++) {
    const pageBtn = document.createElement('button');
    pageBtn.type = 'button';
    pageBtn.className = `page-num-btn ${p === page ? 'active' : ''}`;
    pageBtn.textContent = String(p);
    pageBtn.addEventListener('click', () => {
      if (p !== state.currentPage) {
        state.currentPage = p;
        loadScripts();
      }
    });
    pageNumbersContainer.appendChild(pageBtn);
  }
}

/**
 * 處理腳本執行
 */
async function handleExecuteScript(script, buttonEl) {
  const originalHtml = buttonEl.innerHTML;
  buttonEl.disabled = true;
  buttonEl.innerHTML = `
    <svg class="btn-svg-icon" viewBox="0 0 24 24">
      <line x1="12" y1="2" x2="12" y2="6"></line>
      <line x1="12" y1="18" x2="12" y2="22"></line>
      <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
      <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
      <line x1="2" y1="12" x2="6" y2="12"></line>
      <line x1="18" y1="12" x2="22" y2="12"></line>
    </svg>
    <span>執行中</span>
  `;

  try {
    const res = await api.executeScript(script.id);
    Modal.showExecutionResult({
      scriptName: script.name,
      result: res.result
    });
  } catch (err) {
    console.error('Execute error:', err);
    Modal.toast(err.message || '腳本執行失敗', 'error');
  } finally {
    buttonEl.disabled = false;
    buttonEl.innerHTML = originalHtml;
  }
}

/**
 * 處理查看歷史紀錄
 */
async function handleShowHistory(script) {
  try {
    const res = await api.getScriptLogs(script.id);
    Modal.showExecutionHistory({
      scriptName: script.name,
      logs: res.data || []
    });
  } catch (err) {
    console.error('Get logs error:', err);
    Modal.toast(err.message || '無法取得歷史執行紀錄', 'error');
  }
}

/**
 * 處理編輯腳本
 */
function handleEditScript(script) {
  Modal.showEditModal({
    script,
    onSubmit: async (data) => {
      await api.updateScript(script.id, data);
      Modal.toast('腳本資訊已成功更新', 'success');
      loadScripts();
    }
  });
}

/**
 * 處理刪除腳本
 */
async function handleDeleteScript(script) {
  const ok = await Modal.confirm({
    title: '確認刪除腳本',
    message: `確定要刪除「${script.name}」嗎？此操作將同時永久刪除上傳的伺服器實體腳本與資料庫紀錄！`,
    confirmText: '確定刪除',
    type: 'danger'
  });

  if (!ok) return;

  try {
    await api.deleteScript(script.id);
    Modal.toast(`腳本「${script.name}」已成功刪除`, 'success');
    // 若當前頁已無資料且不是第一頁，回到上一頁
    if (state.scripts.length === 1 && state.currentPage > 1) {
      state.currentPage--;
    }
    loadScripts();
  } catch (err) {
    console.error('Delete script error:', err);
    Modal.toast(err.message || '刪除失敗', 'error');
  }
}

/**
 * 處理上傳腳本提交
 */
async function handleUpload(formData) {
  const res = await api.uploadScript(formData);
  Modal.toast('腳本上傳成功！', 'success');
  state.currentPage = 1;
  loadScripts();
  return res;
}

/**
 * 簡易 HTML 轉義
 */
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// --- 事件綁定 ---

// 1. 登入表單提交
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = loginUsernameInput.value.trim();
  const password = loginPasswordInput.value;

  if (!username || !password) {
    Modal.toast('請輸入使用者名稱與密碼', 'error');
    return;
  }

  btnLoginSubmit.disabled = true;
  btnLoginSubmit.innerHTML = '<span>登入中...</span>';

  try {
    const res = await api.login(username, password);
    state.currentUser = res.user ? res.user.username : username;
    switchView('dashboard');
    Modal.toast(`歡迎回來，${state.currentUser}！`, 'success');
    loadScripts();
  } catch (err) {
    console.error('Login error:', err);
    Modal.toast(err.message || '登入失敗，請檢查使用者名稱與密碼', 'error');
  } finally {
    btnLoginSubmit.disabled = false;
    btnLoginSubmit.innerHTML = '<span>立即登入</span>';
  }
});

// 2. 忘記密碼 / 重置密碼按鈕
btnForgotPassword.addEventListener('click', async () => {
  btnForgotPassword.disabled = true;
  btnForgotPassword.textContent = '重置中...';

  try {
    const res = await api.resetPassword('admin');
    Modal.showPasswordReset({
      username: res.username || 'admin',
      newPassword: res.newPassword
    });
  } catch (err) {
    console.error('Reset password error:', err);
    Modal.toast(err.message || '重置密碼失敗', 'error');
  } finally {
    btnForgotPassword.disabled = false;
    btnForgotPassword.textContent = '忘記密碼？';
  }
});

// 3. 登出按鈕
btnLogout.addEventListener('click', async () => {
  const ok = await Modal.confirm({
    title: '確認登出',
    message: '您確定要結束當前登入狀態嗎？',
    confirmText: '登出',
    cancelText: '取消',
    type: 'warning'
  });

  if (!ok) return;

  try {
    await api.logout();
  } catch {
    // 忽略登出網路錯誤
  } finally {
    state.currentUser = null;
    switchView('login');
    Modal.toast('您已安全登出', 'info');
  }
});

// 4. 上傳腳本彈窗觸發
btnOpenUpload.addEventListener('click', () => {
  Modal.showUploadModal({
    onSubmit: handleUpload
  });
});

// 5. 搜尋框輸入
inputSearch.addEventListener(
  'input',
  debounce((e) => {
    state.searchKeyword = e.target.value.trim();
    state.currentPage = 1;
    loadScripts();
  }, 350)
);

// 6. 每頁筆數變更
selectPageSize.addEventListener('change', (e) => {
  state.pageSize = parseInt(e.target.value, 10) || 10;
  state.currentPage = 1;
  loadScripts();
});

// 7. 分頁上一頁 / 下一頁
btnPrevPage.addEventListener('click', () => {
  if (state.currentPage > 1) {
    state.currentPage--;
    loadScripts();
  }
});

btnNextPage.addEventListener('click', () => {
  if (state.currentPage < state.pagination.totalPages) {
    state.currentPage++;
    loadScripts();
  }
});

// --- 初始化檢查登入狀態 ---
async function initApp() {
  if (authStorage.hasToken()) {
    try {
      const res = await api.getMe();
      if (res && res.user) {
        state.currentUser = res.user.username;
        switchView('dashboard');
        loadScripts();
        return;
      }
    } catch (err) {
      console.warn('憑證失效，轉向登入頁:', err.message);
      authStorage.removeToken();
    }
  }

  // 預設切換至登入頁
  switchView('login');
}

// 啟動應用
initApp();
