import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import app from '../server.js';
import dataManager from '../src/utils/dataManager.js';
import config from '../src/utils/env.js';

let server;
let baseUrl;
let authToken;

test.before(async () => {
  // 啟動測試用伺服器 (使用隨機 port)
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      const address = server.address();
      baseUrl = `http://localhost:${address.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('1. 認證功能測試 - 預設帳號密碼登入 (admin / admin123)', async () => {
  // 確保 admin 密碼為 admin123
  const users = await dataManager.getUsers();
  const admin = users.find((u) => u.username === 'admin');
  admin.password = 'admin123';
  await dataManager.writeJson(dataManager.usersFile, users);

  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin123' })
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.ok(data.token);
  authToken = data.token;
});

test('2. 認證功能測試 - 密碼重置與單次顯示', async () => {
  const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin' })
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.ok(data.newPassword);
  assert.notEqual(data.newPassword, 'admin123');

  // 使用新密碼登入驗證
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: data.newPassword })
  });

  assert.equal(loginRes.status, 200);
  const loginData = await loginRes.json();
  assert.ok(loginData.token);
  authToken = loginData.token; // 更新 token

  // 還原回 admin123 以便後續測試或手動登入
  const users = await dataManager.getUsers();
  const admin = users.find((u) => u.username === 'admin');
  admin.password = 'admin123';
  await dataManager.writeJson(dataManager.usersFile, users);
});

test('3. 腳本上傳測試 - 成功上傳 .js 腳本', async () => {
  const scriptContent = `
    const args = process.argv.slice(2);
    console.log("Hello from automated test script!");
    console.log("Current timestamp:", Date.now());
  `;

  const blob = new Blob([scriptContent], { type: 'text/javascript' });
  const formData = new FormData();
  formData.append('name', '自動化測試腳本');
  formData.append('description', '這是透過測試腳本上傳的測試腳本');
  formData.append('file', blob, 'test_sample.js');

  const res = await fetch(`${baseUrl}/api/scripts/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken}`
    },
    body: formData
  });

  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.data.name, '自動化測試腳本');
  assert.ok(data.data.id);
  assert.ok(fs.existsSync(path.resolve(process.cwd(), data.data.relativePath)));
});

test('4. 腳本上傳測試 - 同名衝突時拒絕上傳且不得保留實體檔案', async () => {
  const filesBefore = fs.readdirSync(path.resolve(process.cwd(), config.formulasDir));

  const scriptContent = `console.log("Duplicate upload attempt");`;
  const blob = new Blob([scriptContent], { type: 'text/javascript' });
  const formData = new FormData();
  formData.append('name', '自動化測試腳本'); // 重複的名稱
  formData.append('description', '重複名稱應被拒絕');
  formData.append('file', blob, 'duplicate.js');

  const res = await fetch(`${baseUrl}/api/scripts/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken}`
    },
    body: formData
  });

  assert.equal(res.status, 400);
  const data = await res.json();
  assert.ok(data.error.includes('已存在'));

  const filesAfter = fs.readdirSync(path.resolve(process.cwd(), config.formulasDir));
  // 伺服器端目錄中的檔案數量不得增加 (必須被 unlink 刪除)
  assert.equal(filesAfter.length, filesBefore.length);
});

test('5. 腳本列表與關鍵字搜尋、分頁測試', async () => {
  const res = await fetch(`${baseUrl}/api/scripts?page=1&limit=5&search=自動化`, {
    headers: {
      Authorization: `Bearer ${authToken}`
    }
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.ok(data.data.length >= 1);
  assert.equal(data.data[0].name, '自動化測試腳本');
  assert.ok(data.pagination);
  assert.equal(data.pagination.limit, 5);
});

test('6. 腳本執行與輸出捕捉測試', async () => {
  const scripts = await dataManager.getScripts();
  const script = scripts.find((s) => s.name === '自動化測試腳本');
  assert.ok(script);

  const res = await fetch(`${baseUrl}/api/scripts/${script.id}/execute`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken}`
    }
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.result.status, 'success');
  assert.equal(data.result.exitCode, 0);
  assert.ok(data.result.stdout.includes('Hello from automated test script!'));
  assert.ok(data.result.durationMs >= 0);
});

test('7. 腳本執行歷史紀錄查詢測試', async () => {
  const scripts = await dataManager.getScripts();
  const script = scripts.find((s) => s.name === '自動化測試腳本');

  const res = await fetch(`${baseUrl}/api/scripts/${script.id}/logs`, {
    headers: {
      Authorization: `Bearer ${authToken}`
    }
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.ok(data.data.length >= 1);
  assert.equal(data.data[0].scriptId, script.id);
  assert.ok(data.data[0].stdout.includes('Hello from automated test script!'));
});

test('8. 腳本編輯測試 (僅允許名稱與描述)', async () => {
  const scripts = await dataManager.getScripts();
  const script = scripts.find((s) => s.name === '自動化測試腳本');

  const res = await fetch(`${baseUrl}/api/scripts/${script.id}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: '更新後的測試腳本',
      description: '更新後的描述內容'
    })
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.data.name, '更新後的測試腳本');
  assert.equal(data.data.description, '更新後的描述內容');
});

test('9. 腳本刪除測試 (同時刪除資料庫與實體檔案)', async () => {
  const scripts = await dataManager.getScripts();
  const script = scripts.find((s) => s.name === '更新後的測試腳本');
  assert.ok(script);

  const filePath = path.resolve(process.cwd(), script.relativePath);
  assert.ok(fs.existsSync(filePath), '刪除前檔案應存在');

  const res = await fetch(`${baseUrl}/api/scripts/${script.id}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${authToken}`
    }
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);

  // 驗證實體檔案已被刪除
  assert.equal(fs.existsSync(filePath), false, '刪除後實體檔案必須不存在');

  // 驗證資料庫中已無該腳本
  const checkScript = await dataManager.getScriptById(script.id);
  assert.equal(checkScript, undefined);
});

test('10. 登出功能測試', async () => {
  const res = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken}`
    }
  });

  assert.equal(res.status, 200);

  // 憑證應已無效
  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: {
      Authorization: `Bearer ${authToken}`
    }
  });
  assert.equal(meRes.status, 401);
});

test('11. 說明文件 API 與頁面測試 (GET /api/readme & /readme.html)', async () => {
  const res = await fetch(`${baseUrl}/api/readme`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.ok(data.content.includes('JS ScriptHub'));

  const pageRes = await fetch(`${baseUrl}/readme.html`);
  assert.equal(pageRes.status, 200);
  const html = await pageRes.text();
  assert.ok(html.includes('系統說明文檔'));
});
