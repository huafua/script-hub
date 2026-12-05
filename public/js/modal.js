/**
 * 現代化 Modal 互動系統與 Toast 通知模組 (完全原生 DOM 實作，禁止行內樣式與行內腳本)
 */

const modalContainer = document.getElementById('modal-container');
const toastContainer = document.getElementById('toast-container');

/**
 * 簡易 HTML 轉義以防 XSS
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

/**
 * 格式化時間字串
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

export const Modal = {
  /**
   * 輕量 Toast 通知
   */
  toast(message, type = 'info', duration = 3500) {
    if (!toastContainer) return;
    const toastEl = document.createElement('div');
    toastEl.className = `toast toast-${type}`;

    const iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    iconSvg.setAttribute('viewBox', '0 0 24 24');
    iconSvg.classList.add('toast-icon');

    if (type === 'success') {
      iconSvg.innerHTML = '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><polyline points="22 4 12 14.01 9 11.01" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>';
    } else if (type === 'error') {
      iconSvg.innerHTML = '<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none"/><line x1="15" y1="9" x2="9" y2="15" stroke="currentColor" stroke-width="2"/><line x1="9" y1="9" x2="15" y2="15" stroke="currentColor" stroke-width="2"/>';
    } else {
      iconSvg.innerHTML = '<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none"/><line x1="12" y1="16" x2="12" y2="12" stroke="currentColor" stroke-width="2"/><line x1="12" y1="8" x2="12.01" y2="8" stroke="currentColor" stroke-width="2"/>';
    }

    const textSpan = document.createElement('span');
    textSpan.textContent = message;

    toastEl.appendChild(iconSvg);
    toastEl.appendChild(textSpan);
    toastContainer.appendChild(toastEl);

    // 動畫進入
    requestAnimationFrame(() => {
      toastEl.classList.add('show');
    });

    setTimeout(() => {
      toastEl.classList.remove('show');
      setTimeout(() => {
        toastEl.remove();
      }, 300);
    }, duration);
  },

  /**
   * 建立基礎 Modal 框架
   */
  createBaseModal({ title, size = 'default' }) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';

    const dialog = document.createElement('div');
    dialog.className = `modal-dialog ${size !== 'default' ? `modal-${size}` : ''}`;

    // Header
    const header = document.createElement('div');
    header.className = 'modal-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'modal-title-group';

    const titleEl = document.createElement('h3');
    titleEl.className = 'modal-title';
    titleEl.textContent = title;
    titleGroup.appendChild(titleEl);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn';
    closeBtn.setAttribute('type', 'button');
    closeBtn.setAttribute('aria-label', '關閉');
    closeBtn.innerHTML = `
      <svg class="modal-close-icon" viewBox="0 0 24 24">
        <line x1="18" y1="6" x2="6" y2="18"></line>
        <line x1="6" y1="6" x2="18" y2="18"></line>
      </svg>
    `;

    header.appendChild(titleGroup);
    header.appendChild(closeBtn);

    // Body
    const body = document.createElement('div');
    body.className = 'modal-body';

    // Footer
    const footer = document.createElement('div');
    footer.className = 'modal-footer';

    dialog.appendChild(header);
    dialog.appendChild(body);
    dialog.appendChild(footer);
    overlay.appendChild(dialog);

    const close = () => {
      overlay.classList.remove('active');
      setTimeout(() => {
        overlay.remove();
      }, 250);
    };

    closeBtn.addEventListener('click', close);

    // 點擊遮罩外層關閉
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        close();
      }
    });

    const open = () => {
      modalContainer.appendChild(overlay);
      requestAnimationFrame(() => {
        overlay.classList.add('active');
      });
    };

    return { overlay, dialog, header, body, footer, open, close };
  },

  /**
   * 自訂提示訊息框 (取代原生 alert)
   */
  alert({ title = '提示', message, type = 'info' }) {
    return new Promise((resolve) => {
      const modal = this.createBaseModal({ title });
      
      const p = document.createElement('p');
      p.textContent = message;
      modal.body.appendChild(p);

      const okBtn = document.createElement('button');
      okBtn.className = 'btn btn-primary';
      okBtn.textContent = '確定';
      okBtn.addEventListener('click', () => {
        modal.close();
        resolve();
      });

      modal.footer.appendChild(okBtn);
      modal.open();
    });
  },

  /**
   * 自訂確認對話框 (取代原生 confirm)
   */
  confirm({ title = '確認操作', message, confirmText = '確定', cancelText = '取消', type = 'warning' }) {
    return new Promise((resolve) => {
      const modal = this.createBaseModal({ title });

      const p = document.createElement('p');
      p.textContent = message;
      modal.body.appendChild(p);

      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'btn btn-secondary';
      cancelBtn.textContent = cancelText;
      cancelBtn.addEventListener('click', () => {
        modal.close();
        resolve(false);
      });

      const confirmBtn = document.createElement('button');
      confirmBtn.className = `btn btn-${type === 'danger' ? 'danger' : 'primary'}`;
      confirmBtn.textContent = confirmText;
      confirmBtn.addEventListener('click', () => {
        modal.close();
        resolve(true);
      });

      modal.footer.appendChild(cancelBtn);
      modal.footer.appendChild(confirmBtn);
      modal.open();
    });
  },

  /**
   * 密碼重置展示彈窗 (僅顯示一次)
   */
  showPasswordReset({ username, newPassword }) {
    const modal = this.createBaseModal({ title: '密碼重置成功' });

    const card = document.createElement('div');
    card.className = 'password-display-card';

    const title = document.createElement('div');
    title.className = 'password-display-title';
    title.textContent = `使用者「${username}」的新登入密碼如下：`;

    const tokenBox = document.createElement('div');
    tokenBox.className = 'password-token-box';
    tokenBox.textContent = newPassword;

    const warnNote = document.createElement('div');
    warnNote.className = 'password-warning-note';
    warnNote.innerHTML = `
      <svg class="btn-svg-icon" viewBox="0 0 24 24">
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
        <line x1="12" y1="9" x2="12" y2="13"></line>
        <line x1="12" y1="17" x2="12.01" y2="17"></line>
      </svg>
      <span>請妥善記錄此密碼！關閉此視窗後將不再顯示。</span>
    `;

    card.appendChild(title);
    card.appendChild(tokenBox);
    card.appendChild(warnNote);
    modal.body.appendChild(card);

    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn btn-secondary';
    copyBtn.textContent = '複製密碼';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(newPassword);
        copyBtn.textContent = '已複製！';
        Modal.toast('密碼已成功複製到剪貼簿', 'success');
        setTimeout(() => {
          copyBtn.textContent = '複製密碼';
        }, 2000);
      } catch {
        Modal.toast('請手動複製密碼文字', 'info');
      }
    });

    const closeBtn = document.createElement('button');
    closeBtn.className = 'btn btn-primary';
    closeBtn.textContent = '我已記下密碼並關閉';
    closeBtn.addEventListener('click', () => {
      modal.close();
    });

    modal.footer.appendChild(copyBtn);
    modal.footer.appendChild(closeBtn);
    modal.open();
  },

  /**
   * 上傳腳本彈窗
   */
  showUploadModal({ onSubmit }) {
    const modal = this.createBaseModal({ title: '上傳 Node.js 執行腳本' });

    const form = document.createElement('form');

    // 名稱輸入
    const nameGroup = document.createElement('div');
    nameGroup.className = 'form-group';
    nameGroup.innerHTML = `
      <label class="form-label" for="upload-script-name">
        <span>腳本名稱</span>
        <span class="required-mark">*</span>
      </label>
      <input type="text" id="upload-script-name" class="form-control" placeholder="請輸入唯一的腳本名稱" required>
      <span class="form-hint">名稱不可與已上傳之腳本重複。</span>
    `;

    // 描述輸入
    const descGroup = document.createElement('div');
    descGroup.className = 'form-group';
    descGroup.innerHTML = `
      <label class="form-label" for="upload-script-desc">
        <span>腳本描述</span>
      </label>
      <textarea id="upload-script-desc" class="form-control" placeholder="請簡短描述此腳本的執行功能或用途"></textarea>
    `;

    // 檔案選取
    const fileGroup = document.createElement('div');
    fileGroup.className = 'form-group';

    const fileLabel = document.createElement('label');
    fileLabel.className = 'form-label';
    fileLabel.innerHTML = `
      <span>腳本文件 (.js)</span>
      <span class="required-mark">*</span>
    `;

    const dropzone = document.createElement('div');
    dropzone.className = 'file-upload-box';
    dropzone.innerHTML = `
      <svg class="file-upload-icon" viewBox="0 0 24 24">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="17 8 12 3 7 8"></polyline>
        <line x1="12" y1="3" x2="12" y2="15"></line>
      </svg>
      <div class="file-upload-text">點擊選取或拖曳 .js 檔案至此處</div>
      <div class="file-upload-subtext">僅支援標準 JavaScript (.js) 檔案，大小限制 5MB</div>
    `;

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.js';
    fileInput.className = 'hidden';

    const selectedFileBadge = document.createElement('div');
    selectedFileBadge.className = 'selected-file-badge hidden';

    dropzone.addEventListener('click', () => fileInput.click());

    // 拖曳處理
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        fileInput.files = e.dataTransfer.files;
        handleFileChange();
      }
    });

    const handleFileChange = () => {
      const file = fileInput.files[0];
      if (file) {
        if (!file.name.endsWith('.js')) {
          Modal.toast('僅允許上傳 .js 腳本檔案', 'error');
          fileInput.value = '';
          selectedFileBadge.classList.add('hidden');
          return;
        }
        selectedFileBadge.textContent = `已選擇檔案: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
        selectedFileBadge.classList.remove('hidden');

        // 若名稱欄位尚未填寫，可自動代入主檔名
        const nameInput = nameGroup.querySelector('#upload-script-name');
        if (!nameInput.value.trim()) {
          nameInput.value = file.name.replace(/\.js$/, '');
        }
      } else {
        selectedFileBadge.classList.add('hidden');
      }
    };

    fileInput.addEventListener('change', handleFileChange);

    fileGroup.appendChild(fileLabel);
    fileGroup.appendChild(dropzone);
    fileGroup.appendChild(fileInput);
    fileGroup.appendChild(selectedFileBadge);

    form.appendChild(nameGroup);
    form.appendChild(descGroup);
    form.appendChild(fileGroup);
    modal.body.appendChild(form);

    // 按鈕
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.type = 'button';
    cancelBtn.textContent = '取消';
    cancelBtn.addEventListener('click', () => modal.close());

    const submitBtn = document.createElement('button');
    submitBtn.className = 'btn btn-primary';
    submitBtn.type = 'button';
    submitBtn.textContent = '確認上傳';

    submitBtn.addEventListener('click', async () => {
      const nameInput = nameGroup.querySelector('#upload-script-name');
      const descInput = descGroup.querySelector('#upload-script-desc');
      const name = nameInput.value.trim();
      const desc = descInput.value.trim();
      const file = fileInput.files[0];

      if (!name) {
        Modal.toast('請輸入腳本名稱', 'error');
        nameInput.focus();
        return;
      }

      if (!file) {
        Modal.toast('請選擇欲上傳的 .js 檔案', 'error');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = '上傳中...';

      try {
        const formData = new FormData();
        formData.append('name', name);
        formData.append('description', desc);
        formData.append('file', file);

        await onSubmit(formData);
        modal.close();
      } catch (err) {
        Modal.toast(err.message || '上傳失敗', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = '確認上傳';
      }
    });

    modal.footer.appendChild(cancelBtn);
    modal.footer.appendChild(submitBtn);
    modal.open();
  },

  /**
   * 編輯腳本名稱與描述彈窗
   */
  showEditModal({ script, onSubmit }) {
    const modal = this.createBaseModal({ title: `編輯腳本 - ${script.name}` });

    const form = document.createElement('form');

    // 名稱輸入
    const nameGroup = document.createElement('div');
    nameGroup.className = 'form-group';
    nameGroup.innerHTML = `
      <label class="form-label" for="edit-script-name">
        <span>腳本名稱</span>
        <span class="required-mark">*</span>
      </label>
      <input type="text" id="edit-script-name" class="form-control" value="${escapeHtml(script.name)}" required>
    `;

    // 描述輸入
    const descGroup = document.createElement('div');
    descGroup.className = 'form-group';
    descGroup.innerHTML = `
      <label class="form-label" for="edit-script-desc">
        <span>腳本描述</span>
      </label>
      <textarea id="edit-script-desc" class="form-control">${escapeHtml(script.description || '')}</textarea>
    `;

    form.appendChild(nameGroup);
    form.appendChild(descGroup);
    modal.body.appendChild(form);

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.type = 'button';
    cancelBtn.textContent = '取消';
    cancelBtn.addEventListener('click', () => modal.close());

    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn btn-primary';
    saveBtn.type = 'button';
    saveBtn.textContent = '儲存變更';

    saveBtn.addEventListener('click', async () => {
      const nameInput = nameGroup.querySelector('#edit-script-name');
      const descInput = descGroup.querySelector('#edit-script-desc');
      const name = nameInput.value.trim();
      const description = descInput.value.trim();

      if (!name) {
        Modal.toast('腳本名稱不可為空', 'error');
        nameInput.focus();
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = '儲存中...';

      try {
        await onSubmit({ name, description });
        modal.close();
      } catch (err) {
        Modal.toast(err.message || '更新失敗', 'error');
        saveBtn.disabled = false;
        saveBtn.textContent = '儲存變更';
      }
    });

    modal.footer.appendChild(cancelBtn);
    modal.footer.appendChild(saveBtn);
    modal.open();
  },

  /**
   * 執行結果展示彈窗
   */
  showExecutionResult({ scriptName, result }) {
    const modal = this.createBaseModal({
      title: `執行結果：${scriptName}`,
      size: 'lg'
    });

    const isSuccess = result.status === 'success';

    // 終端視窗卡片
    const termWin = document.createElement('div');
    termWin.className = 'terminal-window';

    // 終端頂部資訊列
    const termHeader = document.createElement('div');
    termHeader.className = 'terminal-header-bar';
    termHeader.innerHTML = `
      <div class="terminal-window-dots">
        <span class="terminal-dot dot-red"></span>
        <span class="terminal-dot dot-yellow"></span>
        <span class="terminal-dot dot-green"></span>
      </div>
      <div class="terminal-meta-info">
        <span class="status-badge ${isSuccess ? 'status-success' : 'status-error'}">
          ${isSuccess ? '執行成功' : `異常 (代碼: ${result.exitCode})`}
        </span>
        <span>耗時: ${result.durationMs}ms</span>
        <span>${formatDate(result.executedAt)}</span>
      </div>
    `;

    // 終端內容輸出區
    const termContent = document.createElement('div');
    termContent.className = 'terminal-content-area';

    let hasOutput = false;

    if (result.stdout) {
      hasOutput = true;
      const stdoutEl = document.createElement('div');
      stdoutEl.className = 'terminal-stdout';
      stdoutEl.textContent = result.stdout;
      termContent.appendChild(stdoutEl);
    }

    if (result.stderr) {
      hasOutput = true;
      const stderrEl = document.createElement('div');
      stderrEl.className = 'terminal-stderr';
      stderrEl.textContent = result.stderr;
      termContent.appendChild(stderrEl);
    }

    if (!hasOutput) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'terminal-empty';
      emptyEl.textContent = '(程式順利執行完畢，無任何控制台輸出)';
      termContent.appendChild(emptyEl);
    }

    termWin.appendChild(termHeader);
    termWin.appendChild(termContent);
    modal.body.appendChild(termWin);

    // 複製輸出按鈕
    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn btn-secondary';
    copyBtn.type = 'button';
    copyBtn.textContent = '複製輸出文字';
    copyBtn.addEventListener('click', async () => {
      const fullOutput = [result.stdout, result.stderr].filter(Boolean).join('\n') || '(無輸出)';
      try {
        await navigator.clipboard.writeText(fullOutput);
        Modal.toast('輸出內容已複製到剪貼簿', 'success');
      } catch {
        Modal.toast('複製失敗', 'error');
      }
    });

    const closeBtn = document.createElement('button');
    closeBtn.className = 'btn btn-primary';
    closeBtn.type = 'button';
    closeBtn.textContent = '關閉視窗';
    closeBtn.addEventListener('click', () => modal.close());

    modal.footer.appendChild(copyBtn);
    modal.footer.appendChild(closeBtn);
    modal.open();
  },

  /**
   * 執行記錄歷史展示彈窗
   */
  showExecutionHistory({ scriptName, logs = [] }) {
    const modal = this.createBaseModal({
      title: `歷史執行紀錄：${scriptName}`,
      size: 'lg'
    });

    if (!logs || logs.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'empty-state-box';
      emptyBox.innerHTML = `
        <div class="empty-state-title">目前尚無執行紀錄</div>
        <div class="empty-state-desc">點擊列表中的「執行」按鈕後，每次的執行結果都將保存在此處。</div>
      `;
      modal.body.appendChild(emptyBox);
    } else {
      const listWrapper = document.createElement('div');
      listWrapper.className = 'history-list-wrapper';

      logs.forEach((log) => {
        const isSuccess = log.status === 'success';
        const item = document.createElement('div');
        item.className = 'history-item-card';

        const header = document.createElement('div');
        header.className = 'history-item-header';

        const meta = document.createElement('div');
        meta.className = 'history-meta-group';
        meta.innerHTML = `
          <span class="status-badge ${isSuccess ? 'status-success' : 'status-error'}">
            ${isSuccess ? '成功' : `失敗 (${log.exitCode})`}
          </span>
          <span class="history-user">執行者: ${escapeHtml(log.executedBy)}</span>
          <span class="history-time">${formatDate(log.executedAt)}</span>
          <span class="history-duration">${log.durationMs}ms</span>
        `;

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'history-toggle-output-btn';
        toggleBtn.textContent = '展開輸出 ▼';

        header.appendChild(meta);
        header.appendChild(toggleBtn);
        item.appendChild(header);

        // 輸出摺疊區塊
        const outputBox = document.createElement('div');
        outputBox.className = 'history-output-box hidden';

        const outText = [log.stdout, log.stderr].filter(Boolean).join('\n') || '(無輸出)';
        outputBox.textContent = outText;
        item.appendChild(outputBox);

        toggleBtn.addEventListener('click', () => {
          const isHidden = outputBox.classList.contains('hidden');
          if (isHidden) {
            outputBox.classList.remove('hidden');
            toggleBtn.textContent = '收合輸出 ▲';
          } else {
            outputBox.classList.add('hidden');
            toggleBtn.textContent = '展開輸出 ▼';
          }
        });

        listWrapper.appendChild(item);
      });

      modal.body.appendChild(listWrapper);
    }

    const closeBtn = document.createElement('button');
    closeBtn.className = 'btn btn-primary';
    closeBtn.type = 'button';
    closeBtn.textContent = '關閉';
    closeBtn.addEventListener('click', () => modal.close());

    modal.footer.appendChild(closeBtn);
    modal.open();
  }
};

export default Modal;
