import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import app from '../server.js';
import dataManager from '../src/utils/dataManager.js';

const execFileAsync = promisify(execFile);
const cliPath = path.resolve(process.cwd(), 'bin/script-hub.js');
const testScriptFile = path.resolve(process.cwd(), 'cli_temp_test_script.js');

let server;
let port;

test.before(async () => {
  // 啟動專案伺服器
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      port = server.address().port;
      resolve();
    });
  });

  // 確保 admin 帳號密碼為 admin / admin123
  const users = await dataManager.getUsers();
  const admin = users.find((u) => u.username === 'admin');
  admin.password = 'admin123';
  await dataManager.writeJson(dataManager.usersFile, users);

  // 建立臨時腳本供 CLI 測試
  await fsp.writeFile(
    testScriptFile,
    'console.log("CLI Test output: OK"); console.log("ARGV:", process.argv.slice(2));',
    'utf8'
  );

  // 清除使用者家目錄中可能殘留的舊 CLI 憑證
  const configPath = path.join(os.homedir(), '.script-hub.json');
  if (fs.existsSync(configPath)) {
    await fsp.unlink(configPath).catch(() => {});
  }
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (fs.existsSync(testScriptFile)) {
    await fsp.unlink(testScriptFile).catch(() => {});
  }
  // 清理測試產生的腳本與設定檔
  const configPath = path.join(os.homedir(), '.script-hub.json');
  if (fs.existsSync(configPath)) {
    await fsp.unlink(configPath).catch(() => {});
  }
});

test('CLI 1. upload 免登入上傳，且未指定 --name 與 --description 時預設為檔名', async () => {
  const { stdout } = await execFileAsync(process.execPath, [
    cliPath,
    'upload',
    testScriptFile,
    '--port',
    String(port)
  ]);

  assert.ok(stdout.includes('腳本上傳成功'));
  const filename = path.basename(testScriptFile);
  assert.ok(stdout.includes(filename));

  // 驗證後端確實存入了此腳本
  const script = await dataManager.getScriptByName(filename);
  assert.ok(script);
  assert.equal(script.name, filename);
  assert.equal(script.description, filename);
});

test('CLI 2. 未登入執行 exec 應被拒絕並提示登入', async () => {
  const filename = path.basename(testScriptFile);
  try {
    await execFileAsync(process.execPath, [
      cliPath,
      'exec',
      filename,
      '--port',
      String(port)
    ]);
    assert.fail('應丟出未登入錯誤');
  } catch (err) {
    assert.ok(err.stderr.includes('此操作需要登入') || err.stdout.includes('此操作需要登入'));
  }
});

test('CLI 3. login 登入並儲存憑證', async () => {
  const { stdout } = await execFileAsync(process.execPath, [
    cliPath,
    'login',
    '--username',
    'admin',
    '--password',
    'admin123',
    '--port',
    String(port)
  ]);

  assert.ok(stdout.includes('登入成功'));
  const configPath = path.join(os.homedir(), '.script-hub.json');
  assert.ok(fs.existsSync(configPath));
  const config = JSON.parse(await fsp.readFile(configPath, 'utf8'));
  assert.ok(config.token);
  assert.equal(config.username, 'admin');
});

test('CLI 4. 登入後執行 exec 成功並輸出控制台結果', async () => {
  const filename = path.basename(testScriptFile);
  const { stdout } = await execFileAsync(process.execPath, [
    cliPath,
    'exec',
    filename,
    '--port',
    String(port)
  ]);

  assert.ok(stdout.includes('執行結果'));
  assert.ok(stdout.includes('CLI Test output: OK'));
  assert.ok(stdout.includes('成功'));
});

test('CLI 5. 檢視腳本執行歷史 history', async () => {
  const filename = path.basename(testScriptFile);
  const { stdout } = await execFileAsync(process.execPath, [
    cliPath,
    'history',
    filename,
    '--port',
    String(port)
  ]);

  assert.ok(stdout.includes('執行歷史紀錄'));
  assert.ok(stdout.includes('CLI Test output: OK'));
});

test('CLI 6. 編輯腳本 update 驗證：不能既不指定 name 也不指定 description', async () => {
  const filename = path.basename(testScriptFile);
  try {
    await execFileAsync(process.execPath, [
      cliPath,
      'update',
      filename,
      '--port',
      String(port)
    ]);
    assert.fail('應提示不能既不指定 name 也不指定 description');
  } catch (err) {
    assert.ok(err.stderr.includes('不能既不指定 --name 也不指定 --description'));
  }
});

test('CLI 7. 編輯腳本 update 成功修改描述', async () => {
  const filename = path.basename(testScriptFile);
  const { stdout } = await execFileAsync(process.execPath, [
    cliPath,
    'update',
    filename,
    '--description',
    '這是 CLI 更新後的新描述',
    '--port',
    String(port)
  ]);

  assert.ok(stdout.includes('已成功更新'));
  assert.ok(stdout.includes('這是 CLI 更新後的新描述'));

  const script = await dataManager.getScriptByName(filename);
  assert.equal(script.description, '這是 CLI 更新後的新描述');
});

test('CLI 8. 搜尋腳本 search (包含無關鍵字列舉全體與有關鍵字過濾)', async () => {
  // 1. 未指定關鍵字：應列出系統中全部腳本
  const { stdout: allStdout } = await execFileAsync(process.execPath, [
    cliPath,
    'search',
    '--port',
    String(port)
  ]);
  assert.ok(allStdout.includes('腳本清單'));
  assert.ok(allStdout.includes(path.basename(testScriptFile)));

  // 2. 有關鍵字過濾
  const { stdout } = await execFileAsync(process.execPath, [
    cliPath,
    'search',
    'CLI',
    '--port',
    String(port)
  ]);
  assert.ok(stdout.includes('搜尋「CLI」找到'));
});

test('CLI 9. 刪除腳本 rm', async () => {
  const filename = path.basename(testScriptFile);
  const { stdout } = await execFileAsync(process.execPath, [
    cliPath,
    'rm',
    filename,
    '--port',
    String(port)
  ]);

  assert.ok(stdout.includes('已成功刪除'));
  const check = await dataManager.getScriptByName(filename);
  assert.equal(check, undefined);
});

test('CLI 10. 停止伺服器 stop (支援 --host 與 --port)', async () => {
  const testPort = 63333;
  // 啟動一個獨立伺服器程序
  const serverProc = spawn(process.execPath, [path.resolve(process.cwd(), 'server.js')], {
    env: { ...process.env, PORT: String(testPort) },
    stdio: 'ignore'
  });

  // 等待伺服器啟動完成
  let started = false;
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch(`http://localhost:${testPort}/api/readme`);
      if (res.ok) {
        started = true;
        break;
      }
    } catch {
      // 伺服器尚未就緒
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.ok(started, '測試伺服器應成功啟動');

  // 透過 CLI 發送 stop 命令
  const { stdout } = await execFileAsync(process.execPath, [
    cliPath,
    'stop',
    '--host',
    'localhost',
    '--port',
    String(testPort)
  ]);

  assert.ok(stdout.includes('停止'));

  // 驗證伺服器確實已被停止
  let stopped = false;
  for (let i = 0; i < 15; i++) {
    try {
      await fetch(`http://localhost:${testPort}/api/readme`);
      await new Promise((r) => setTimeout(r, 200));
    } catch {
      stopped = true;
      break;
    }
  }
  assert.ok(stopped, '伺服器應已順利停止且無法連線');
});

test('CLI 11. logout 登出當前登錄狀態，刪除 ~/.script-hub.json 中登錄資訊', async () => {
  // 先確認目前處於登入狀態
  const configPath = path.join(os.homedir(), '.script-hub.json');
  assert.ok(fs.existsSync(configPath));
  const beforeConfig = JSON.parse(await fsp.readFile(configPath, 'utf8'));
  assert.ok(beforeConfig.token);

  // 執行 logout 指令
  const { stdout } = await execFileAsync(process.execPath, [
    cliPath,
    'logout',
    '--port',
    String(port)
  ]);
  assert.ok(stdout.includes('登出成功'));

  // 驗證本機設定檔中的 token 已被刪除
  const afterConfig = JSON.parse(await fsp.readFile(configPath, 'utf8'));
  assert.equal(afterConfig.token, undefined);

  // 驗證登出後執行需要認證的操作 (如 search) 會被阻擋要求重新登入
  try {
    await execFileAsync(process.execPath, [
      cliPath,
      'search',
      '--port',
      String(port)
    ]);
    assert.fail('登出後執行 search 應失敗');
  } catch (err) {
    assert.ok(err.stderr.includes('此操作需要登入') || err.stdout.includes('此操作需要登入'));
  }
});
