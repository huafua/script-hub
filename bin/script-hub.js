#!/usr/bin/env node

/**
 * ScriptHub 命令行工具 (嚴格只使用 Node.js 原生模組，零外部依賴)
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline/promises';
import { spawn, execSync } from 'node:child_process';
import process from 'node:process';

const CONFIG_PATH = path.join(os.homedir(), '.script-hub.json');

// --- 設定檔讀寫工具 ---

async function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const data = await fsp.readFile(CONFIG_PATH, 'utf8');
      return JSON.parse(data);
    }
  } catch (err) {
    // 忽略讀取錯誤
  }
  return {};
}

async function saveConfig(updates) {
  const current = await loadConfig();
  const merged = { ...current, ...updates };
  await fsp.writeFile(CONFIG_PATH, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

// --- 命令列參數解析器 (原生實現) ---

function parseArgs(args) {
  const parsed = {
    command: '',
    positionals: [],
    flags: {}
  };

  let i = 0;
  while (i < args.length) {
    const arg = args[i];

    if (arg.startsWith('--')) {
      const keyVal = arg.slice(2);
      if (keyVal.includes('=')) {
        const [k, ...v] = keyVal.split('=');
        parsed.flags[k] = v.join('=');
      } else {
        const nextArg = args[i + 1];
        if (nextArg && !nextArg.startsWith('-')) {
          parsed.flags[keyVal] = nextArg;
          i++;
        } else {
          parsed.flags[keyVal] = true;
        }
      }
    } else if (arg.startsWith('-')) {
      const flagChar = arg.slice(1);
      const nextArg = args[i + 1];
      if (nextArg && !nextArg.startsWith('-')) {
        parsed.flags[flagChar] = nextArg;
        i++;
      } else {
        parsed.flags[flagChar] = true;
      }
    } else {
      if (!parsed.command) {
        parsed.command = arg;
      } else {
        parsed.positionals.push(arg);
      }
    }
    i++;
  }

  return parsed;
}

// --- 取得連線 Base URL 與 Token ---

async function getContext(flags) {
  const config = await loadConfig();

  const host = flags.host || config.host || 'localhost';
  const port = parseInt(flags.port || config.port || 3000, 10);
  const baseUrl = `http://${host}:${port}`;
  const token = config.token || null;

  return { host, port, baseUrl, token, config };
}

// --- 輔助 HTTP 請求函式 ---

async function apiRequest(url, options = {}, requireAuth = true) {
  const headers = { ...options.headers };

  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  } else if (requireAuth) {
    throw new Error('此操作需要登入。請先執行「npx script-hub login」登入系統。');
  }

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers
    });
  } catch (err) {
    throw new Error(`無法連線至 ScriptHub 伺服器 (${url}): ${err.message}`);
  }

  const contentType = response.headers.get('content-type');
  let data;
  if (contentType && contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    const msg = (data && data.error) ? data.error : (typeof data === 'string' ? data : `HTTP ${response.status}`);
    const err = new Error(msg);
    err.status = response.status;
    throw err;
  }

  return data;
}

// --- 各子命令實作 ---

/**
 * 1. 啟動伺服器 (start)
 */
async function handleStart(parsed, flags) {
  const port = flags.port || 3000;
  console.log(`===============================================`);
  console.log(` 🚀 正在啟動 ScriptHub 伺服器...`);
  console.log(` 連接埠: ${port}`);
  console.log(`===============================================`);

  const serverFile = path.resolve(process.cwd(), 'server.js');
  if (!fs.existsSync(serverFile)) {
    console.error(`✖ 找不到伺服器主程式: ${serverFile}`);
    process.exit(1);
  }

  const env = { ...process.env, PORT: String(port) };
  const child = spawn(process.execPath, [serverFile], {
    env,
    stdio: 'inherit'
  });

  child.on('exit', (code) => {
    process.exit(code || 0);
  });
}

/**
 * 輔助函式：強制終止本機佔用特定 TCP 連接埠的程序
 */
function killLocalPort(port) {
  try {
    if (process.platform === 'win32') {
      const out = execSync('netstat -ano -p tcp', { encoding: 'utf8' });
      const lines = out.split(/\r?\n/);
      const regex = new RegExp(`:${port}\\s+.*LISTENING\\s+(\\d+)`, 'i');
      let killedAny = false;
      for (const line of lines) {
        const m = line.match(regex);
        if (m && m[1]) {
          const pid = parseInt(m[1], 10);
          if (pid && pid !== process.pid) {
            try {
              process.kill(pid, 'SIGTERM');
            } catch {
              execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
            }
            killedAny = true;
          }
        }
      }
      return killedAny;
    } else {
      const pids = execSync(`lsof -ti :${port}`, { encoding: 'utf8' }).trim();
      if (pids) {
        for (const p of pids.split(/\s+/)) {
          const pid = parseInt(p, 10);
          if (pid && pid !== process.pid) {
            process.kill(pid, 'SIGKILL');
          }
        }
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * 輔助函式：檢查本機特定連接埠是否被監聽中
 */
function checkPortInUse(port) {
  try {
    if (process.platform === 'win32') {
      const out = execSync('netstat -ano -p tcp', { encoding: 'utf8' });
      const regex = new RegExp(`:${port}\\s+.*LISTENING`, 'i');
      return regex.test(out);
    } else {
      const out = execSync(`lsof -ti :${port}`, { encoding: 'utf8' }).trim();
      return !!out;
    }
  } catch {
    return false;
  }
}

/**
 * 2. 停止伺服器 (stop)
 * 支援 --host 和 --port 指定主機與通訊埠
 */
async function handleStop(parsed, flags) {
  const { host, port, baseUrl, token } = await getContext(flags);
  console.log(`🛑 正在嘗試停止位於 ${host}:${port} 的 ScriptHub 服務...`);

  const isLocal =
    host === 'localhost' || host === '127.0.0.1' || host === '::1';
  let stopped = false;

  // 1. 優先嘗試透過 API 發送優雅停機請求
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);

    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${baseUrl}/api/system/stop`, {
      method: 'POST',
      headers,
      signal: controller.signal
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      console.log(`✔ 伺服器已成功接收停止指令 (${data.message || '正在關閉'})`);
      stopped = true;
    }
  } catch {
    // 忽略連線失敗或逾時錯誤，後續檢查本機連接埠
  }

  // 2. 若為本機連線，檢查連接埠並於必要時終止遺留程序
  if (isLocal) {
    // 稍候 300ms 讓伺服器正常退出
    await new Promise((r) => setTimeout(r, 300));
    const stillInUse = checkPortInUse(port);

    if (!stillInUse) {
      console.log(`✔ 位於 ${host}:${port} 的服務已順利停止。`);
      return;
    }

    // 若仍在監聽，嘗試強制釋放連接埠
    const killed = killLocalPort(port);
    if (killed) {
      console.log(`✔ 已成功終止本機佔用連接埠 ${port} 的伺服器程序。`);
    } else if (stopped) {
      console.log(`✔ 位於 ${host}:${port} 的服務已停止。`);
    } else {
      console.log(`ℹ 連接埠 ${port} 上未發現正在運行的 ScriptHub 服務。`);
    }
  } else {
    if (!stopped) {
      console.error(`✖ 無法停止位於 ${baseUrl} 的遠端服務，請確認主機地址是否正確以及是否具備管理員權限。`);
      process.exit(1);
    } else {
      console.log(`✔ 遠端伺服器 (${baseUrl}) 停止成功。`);
    }
  }
}

/**
 * 輔助函式：多層回退尋找腳本，徹底防禦伺服器未重啟或路由缺失情況
 */
async function findScriptByName(baseUrl, name, token) {
  if (!token) {
    throw new Error('此操作需要登入。請先執行「npx script-hub login」登入系統。');
  }

  const trimmed = name.trim();

  // 1. 優先嘗試專屬接口 /api/scripts/find?name=...
  try {
    const findRes = await apiRequest(
      `${baseUrl}/api/scripts/find?name=${encodeURIComponent(trimmed)}`,
      { token },
      true
    );
    if (findRes && findRes.data) {
      return findRes.data;
    }
  } catch (err) {
    if (err.status === 401 || err.message.includes('需要登入')) throw err;
  }

  // 2. 降級回退：使用列表過濾 /api/scripts?search=...
  try {
    const searchRes = await apiRequest(
      `${baseUrl}/api/scripts?search=${encodeURIComponent(trimmed)}&limit=100`,
      { token },
      true
    );
    const list = searchRes.data || [];
    const found = list.find((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (found) return found;
  } catch (err) {
    if (err.status === 401 || err.message.includes('需要登入')) throw err;
  }

  // 3. 全局回退：取得全量列表匹配
  try {
    const allRes = await apiRequest(`${baseUrl}/api/scripts?limit=1000`, { token }, true);
    const list = allRes.data || [];
    const found = list.find((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (found) return found;
  } catch (err) {
    if (err.status === 401 || err.message.includes('需要登入')) throw err;
  }

  throw new Error(`找不到名為「${trimmed}」的腳本`);
}

/**
 * 3. 登入 (login)
 */
async function handleLogin(parsed, flags) {
  const { baseUrl, host, port } = await getContext(flags);

  let username = flags.username || flags.u;
  let password = flags.password || flags.p;

  if (!username || !password) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    try {
      if (!username) {
        username = await rl.question('請輸入使用者名稱 (預設: admin): ');
        username = username.trim() || 'admin';
      }
      if (!password) {
        password = await rl.question('請輸入登入密碼: ');
      }
    } finally {
      rl.close();
    }
  }

  if (!password) {
    console.error('✖ 密碼不可為空');
    process.exit(1);
  }

  try {
    const res = await apiRequest(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ username, password })
    }, false);

    await saveConfig({
      host,
      port,
      token: res.token,
      username: res.user ? res.user.username : username,
      loginAt: new Date().toISOString()
    });

    console.log(`✔ 登入成功！已將憑證儲存至本機 (${CONFIG_PATH})`);
    console.log(`  目前使用者: ${username}`);
    console.log(`  連線伺服器: ${baseUrl}`);
  } catch (err) {
    console.error(`✖ 登入失敗: ${err.message}`);
    process.exit(1);
  }
}

/**
 * 4. 登出 (logout)
 * 登出當前登錄狀態，刪除 ~/.script-hub.json 中登錄資訊
 */
async function handleLogout(parsed, flags) {
  const { baseUrl, token, config } = await getContext(flags);

  if (token) {
    try {
      await apiRequest(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        token
      }, false);
    } catch {
      // 伺服器離線時仍繼續清理本機登入憑證
    }
  }

  // 刪除 ~/.script-hub.json 中之 token 與使用者資訊，保留主機與連接埠配置
  const newConfig = {
    host: config.host || 'localhost',
    port: config.port || 3000
  };
  await fsp.writeFile(CONFIG_PATH, JSON.stringify(newConfig, null, 2), 'utf8');

  console.log(`✔ 登出成功！已清除本機登入憑證 (${CONFIG_PATH})。`);
}

/**
 * 3. 上傳腳本 (upload)
 * 只有這個不需要登入，其他都需登入
 * 如果沒有指定 name 和 description，則都以檔案名稱作為值
 */
async function handleUpload(parsed, flags) {
  const filepath = parsed.positionals[0];
  if (!filepath) {
    console.error('✖ 請指定要上傳的腳本檔案路徑: npx script-hub upload <filepath>');
    process.exit(1);
  }

  const absolutePath = path.resolve(process.cwd(), filepath);
  if (!fs.existsSync(absolutePath)) {
    console.error(`✖ 檔案不存在: ${absolutePath}`);
    process.exit(1);
  }

  if (!absolutePath.endsWith('.js')) {
    console.error('✖ 僅支援上傳 .js 格式的腳本檔案');
    process.exit(1);
  }

  const filename = path.basename(absolutePath);
  // 如果沒有指定 name 和 description，則都以文件名稱作為值
  const name = flags.name || flags.n || filename;
  const description = flags.description || flags.d || filename;

  const { baseUrl, token } = await getContext(flags);

  try {
    const fileBuffer = await fsp.readFile(absolutePath);
    const blob = new Blob([fileBuffer], { type: 'text/javascript' });

    const formData = new FormData();
    formData.append('name', name);
    formData.append('description', description);
    formData.append('file', blob, filename);

    const res = await apiRequest(`${baseUrl}/api/scripts/upload`, {
      method: 'POST',
      body: formData,
      token // 若有則帶入，無則亦可上傳
    }, false);

    console.log(`✔ 腳本上傳成功！`);
    console.log(`  名稱: ${res.data.name}`);
    console.log(`  描述: ${res.data.description}`);
    console.log(`  相對路徑: ${res.data.relativePath}`);
    console.log(`  ID: ${res.data.id}`);
  } catch (err) {
    console.error(`✖ 上傳失敗: ${err.message}`);
    process.exit(1);
  }
}

/**
 * 4. 執行腳本 (exec)
 * 需要登入
 */
async function handleExec(parsed, flags) {
  const name = parsed.positionals[0];
  if (!name) {
    console.error('✖ 請指定欲執行的腳本名稱: npx script-hub exec <名稱>');
    process.exit(1);
  }

  const { baseUrl, token } = await getContext(flags);

  try {
    // 1. 依名稱查詢腳本 (具備多層回退相容性)
    const script = await findScriptByName(baseUrl, name, token);
    console.log(`▶ 正在執行腳本「${script.name}」...`);

    // 2. 執行腳本
    const execRes = await apiRequest(`${baseUrl}/api/scripts/${script.id}/execute`, {
      method: 'POST',
      token
    }, true);

    const result = execRes.result;
    const isSuccess = result.status === 'success';

    console.log(`\n================== 執行結果 ==================`);
    console.log(`狀態: ${isSuccess ? '✔ 成功' : '✖ 異常'} (退出碼: ${result.exitCode})`);
    console.log(`耗時: ${result.durationMs}ms`);
    console.log(`時間: ${new Date(result.executedAt).toLocaleString()}`);
    console.log(`----------------------------------------------`);

    if (result.stdout) {
      console.log(`[標準輸出 stdout]:`);
      console.log(result.stdout.trimEnd());
    }
    if (result.stderr) {
      console.log(`[錯誤輸出 stderr]:`);
      console.error(result.stderr.trimEnd());
    }
    if (!result.stdout && !result.stderr) {
      console.log(`(程式執行完畢，無輸出)`);
    }
    console.log(`==============================================`);

    if (!isSuccess) {
      process.exit(result.exitCode || 1);
    }
  } catch (err) {
    console.error(`✖ 執行失敗: ${err.message}`);
    process.exit(1);
  }
}

/**
 * 5. 刪除腳本 (rm)
 * 需要登入
 */
async function handleRm(parsed, flags) {
  const name = parsed.positionals[0];
  if (!name) {
    console.error('✖ 請指定欲刪除的腳本名稱: npx script-hub rm <名稱>');
    process.exit(1);
  }

  const { baseUrl, token } = await getContext(flags);

  try {
    // 依名稱查詢腳本 (具備多層回退相容性)
    const script = await findScriptByName(baseUrl, name, token);

    // 執行刪除
    await apiRequest(`${baseUrl}/api/scripts/${script.id}`, {
      method: 'DELETE',
      token
    }, true);

    console.log(`✔ 腳本「${name}」及其關聯實體檔案已成功刪除。`);
  } catch (err) {
    console.error(`✖ 刪除失敗: ${err.message}`);
    process.exit(1);
  }
}

/**
 * 6. 編輯腳本 (update)
 * 格式: npx script-hub update [--name name] [--description description] 名稱
 * 可以修改這兩項任何一個，但不能既不指定name也不指定description
 * 需要登入
 */
async function handleUpdate(parsed, flags) {
  const name = parsed.positionals[0];
  if (!name) {
    console.error('✖ 請指定欲修改的腳本名稱: npx script-hub update [--name name] [--description description] <名稱>');
    process.exit(1);
  }

  const newName = flags.name || flags.n;
  const newDesc = flags.description || flags.d;

  // 不能既不指定 name 也不指定 description
  if (newName === undefined && newDesc === undefined) {
    console.error('✖ 錯誤: 不能既不指定 --name 也不指定 --description。請至少指定一項欲修改的屬性。');
    process.exit(1);
  }

  const { baseUrl, token } = await getContext(flags);

  try {
    // 1. 依舊名稱尋找目標腳本 (具備多層回退相容性)
    const script = await findScriptByName(baseUrl, name, token);

    const payload = {};
    if (newName !== undefined) payload.name = newName;
    if (newDesc !== undefined) payload.description = newDesc;

    // 2. 更新腳本
    const updateRes = await apiRequest(`${baseUrl}/api/scripts/${script.id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
      token
    }, true);

    console.log(`✔ 腳本「${name}」已成功更新！`);
    if (newName) console.log(`  新名稱: ${updateRes.data.name}`);
    if (newDesc !== undefined) console.log(`  新描述: ${updateRes.data.description}`);
  } catch (err) {
    console.error(`✖ 更新失敗: ${err.message}`);
    process.exit(1);
  }
}

/**
 * 7. 查看執行歷史 (history)
 * 需要登入
 */
async function handleHistory(parsed, flags) {
  const name = parsed.positionals[0];
  if (!name) {
    console.error('✖ 請指定欲查看歷史紀錄的腳本名稱: npx script-hub history <名稱>');
    process.exit(1);
  }

  const { baseUrl, token } = await getContext(flags);

  try {
    // 依名稱查詢腳本 (具備多層回退相容性)
    const script = await findScriptByName(baseUrl, name, token);

    const logsRes = await apiRequest(`${baseUrl}/api/scripts/${script.id}/logs`, {
      token
    }, true);

    const logs = logsRes.data || [];

    if (logs.length === 0) {
      console.log(`ℹ 腳本「${name}」目前尚無任何執行歷史紀錄。`);
      return;
    }

    console.log(`================ 腳本「${name}」執行歷史紀錄 (共 ${logs.length} 筆) ================`);
    logs.forEach((log, idx) => {
      const isSuccess = log.status === 'success';
      const timeStr = new Date(log.executedAt).toLocaleString();
      console.log(`\n[#${idx + 1}] 時間: ${timeStr} | 執行者: ${log.executedBy} | 耗時: ${log.durationMs}ms`);
      console.log(`    狀態: ${isSuccess ? '✔ 成功' : '✖ 失敗'} (退出碼: ${log.exitCode})`);
      if (log.stdout) {
        console.log(`    輸出: ${log.stdout.trim().replace(/\n/g, '\n          ')}`);
      }
      if (log.stderr) {
        console.log(`    錯誤: ${log.stderr.trim().replace(/\n/g, '\n          ')}`);
      }
    });
    console.log(`================================================================================`);
  } catch (err) {
    console.error(`✖ 查詢歷史失敗: ${err.message}`);
    process.exit(1);
  }
}

/**
 * 8. 搜尋 / 列舉腳本 (search)
 * 能夠根據關鍵字(name或description)查詢符合條件的腳本；
 * 如果沒有指定關鍵字，則列舉出全部
 * 需要登入
 */
async function handleSearch(parsed, flags) {
  const keyword = parsed.positionals[0] ? parsed.positionals[0].trim() : '';
  const { baseUrl, token } = await getContext(flags);

  try {
    const url = keyword
      ? `${baseUrl}/api/scripts?search=${encodeURIComponent(keyword)}&limit=100`
      : `${baseUrl}/api/scripts?limit=1000`;

    const res = await apiRequest(url, {
      token
    }, true);

    const scripts = res.data || [];

    if (scripts.length === 0) {
      if (keyword) {
        console.log(`ℹ 查無符合關鍵字「${keyword}」的腳本。`);
      } else {
        console.log(`ℹ 目前系統中尚無任何腳本。`);
      }
      return;
    }

    if (keyword) {
      console.log(`\n🔍 搜尋「${keyword}」找到 ${scripts.length} 筆符合條件的腳本：`);
    } else {
      console.log(`\n📋 系統中共有 ${scripts.length} 筆腳本清單：`);
    }
    console.log(`--------------------------------------------------------------------------------`);
    scripts.forEach((s, idx) => {
      console.log(`[${idx + 1}] 名稱: ${s.name}`);
      console.log(`    描述: ${s.description || '(無描述)'}`);
      console.log(`    路徑: ${s.relativePath}`);
      console.log(`    上傳人: ${s.uploadedBy} | 時間: ${new Date(s.uploadedAt).toLocaleString()}`);
      console.log(`--------------------------------------------------------------------------------`);
    });
  } catch (err) {
    console.error(`✖ 查詢失敗: ${err.message}`);
    process.exit(1);
  }
}

// --- 說明資訊 (Help) ---

function showHelp() {
  console.log(`
ScriptHub 命令行工具 (script-hub)

使用方式:
  npx script-hub <command> [options] [arguments]

共用全域配置項:
  --host <host>          指定伺服器主機地址 (預設: localhost 或已保存配置)
  --port <port>          指定伺服器通訊埠 (預設: 3000 或已保存配置)

支援功能與命令:
  start                  啟動 ScriptHub 伺服器
  stop                   停止指定主機與通訊埠之 ScriptHub 伺服器
  login                  登入帳號以完成後續操作 (儲存憑證至 ~/.script-hub.json)
  logout                 登出當前帳號並清除本機登入憑證 (~/.script-hub.json)
  upload <filepath>      上傳指定腳本檔案 (免登入，未指定 --name/--description 時預設為檔名)
  exec <名稱>            執行符合指定名稱的腳本 (需登入)
  rm <名稱>              刪除符合指定名稱的腳本與關聯檔案 (需登入)
  update <名稱>          更新符合名稱腳本的名稱或描述 (需登入，不可兩者皆空)
  history <名稱>         查看符合指定名稱腳本的執行歷史紀錄 (需登入)
  search [關鍵字]        依關鍵字搜尋腳本 (未指定關鍵字則列舉全部，需登入)

命令選項:
  --name, -n <name>      指定腳本名稱 (用於 upload 或 update)
  --description, -d <d>  指定腳本描述 (用於 upload 或 update)
  --username, -u <user>  使用者名稱 (用於 login)
  --password, -p <pass>  登入密碼 (用於 login)

範例:
  npx script-hub start --port 3000
  npx script-hub login
  npx script-hub upload ./test.js
  npx script-hub upload ./my.js --name "計算工具" --description "處理數據計算"
  npx script-hub exec "計算工具"
  npx script-hub update --description "新描述內容" "計算工具"
  npx script-hub history "計算工具"
  npx script-hub search              # 列出全部腳本
  npx script-hub search "計算"       # 關鍵字查詢
  npx script-hub rm "計算工具"
`);
}

// --- 主進入點 (Main Entry) ---

async function main() {
  const rawArgs = process.argv.slice(2);
  const parsed = parseArgs(rawArgs);

  if (!parsed.command || parsed.flags.help || parsed.flags.h) {
    showHelp();
    return;
  }

  switch (parsed.command) {
    case 'start':
      await handleStart(parsed, parsed.flags);
      break;
    case 'stop':
      await handleStop(parsed, parsed.flags);
      break;
    case 'login':
      await handleLogin(parsed, parsed.flags);
      break;
    case 'logout':
      await handleLogout(parsed, parsed.flags);
      break;
    case 'upload':
      await handleUpload(parsed, parsed.flags);
      break;
    case 'exec':
      await handleExec(parsed, parsed.flags);
      break;
    case 'rm':
      await handleRm(parsed, parsed.flags);
      break;
    case 'update':
      await handleUpdate(parsed, parsed.flags);
      break;
    case 'history':
      await handleHistory(parsed, parsed.flags);
      break;
    case 'search':
      await handleSearch(parsed, parsed.flags);
      break;
    default:
      console.error(`✖ 未知的命令: 「${parsed.command}」。請參閱說明：npx script-hub --help`);
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(`✖ 發生未預期錯誤:`, err.message);
  process.exit(1);
});
