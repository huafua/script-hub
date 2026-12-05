import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

/**
 * 統一管理 data/*.json 的工具類 (嚴格使用 Node 原生模組)
 */
export class DataManager {
  constructor(dataDir = path.resolve(process.cwd(), 'data')) {
    this.dataDir = dataDir;
    this.usersFile = path.join(this.dataDir, 'users.json');
    this.scriptsFile = path.join(this.dataDir, 'scripts.json');
    this.logsFile = path.join(this.dataDir, 'logs.json');
    this.sessionsFile = path.join(this.dataDir, 'sessions.json');
    this.init();
  }

  /**
   * 初始化資料夾與預設 json 檔案
   */
  init() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }

    // 初始化預設管理員帳號 (admin / admin123)
    if (!fs.existsSync(this.usersFile)) {
      const defaultUsers = [
        {
          id: 'admin-1',
          username: 'admin',
          password: 'admin123',
          updatedAt: new Date().toISOString()
        }
      ];
      fs.writeFileSync(this.usersFile, JSON.stringify(defaultUsers, null, 2), 'utf8');
    }

    if (!fs.existsSync(this.scriptsFile)) {
      fs.writeFileSync(this.scriptsFile, JSON.stringify([], null, 2), 'utf8');
    }

    if (!fs.existsSync(this.logsFile)) {
      fs.writeFileSync(this.logsFile, JSON.stringify([], null, 2), 'utf8');
    }

    if (!fs.existsSync(this.sessionsFile)) {
      fs.writeFileSync(this.sessionsFile, JSON.stringify([], null, 2), 'utf8');
    }
  }

  /**
   * 讀取指定 JSON 檔案
   */
  async readJson(filePath, defaultValue = []) {
    try {
      if (!fs.existsSync(filePath)) {
        return defaultValue;
      }
      const data = await fsp.readFile(filePath, 'utf8');
      return JSON.parse(data);
    } catch (err) {
      console.error(`讀取檔案失敗 [${filePath}]:`, err.message);
      return defaultValue;
    }
  }

  /**
   * 寫入指定 JSON 檔案 (安全寫入，相容 Windows 檔案鎖機制)
   */
  async writeJson(filePath, data) {
    const content = JSON.stringify(data, null, 2);
    const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`;
    try {
      await fsp.writeFile(tempPath, content, 'utf8');
      try {
        await fsp.rename(tempPath, filePath);
      } catch {
        // Windows 上若遇到檔案句柄未釋放導致 rename 報 EPERM，直接寫入目標檔並刪除暫存
        await fsp.writeFile(filePath, content, 'utf8');
        await fsp.unlink(tempPath).catch(() => {});
      }
    } catch {
      await fsp.writeFile(filePath, content, 'utf8');
    }
  }

  // --- 使用者管理 (User) ---

  async getUsers() {
    return this.readJson(this.usersFile, []);
  }

  async getUserByUsername(username) {
    const users = await this.getUsers();
    return users.find((u) => u.username === username);
  }

  async verifyCredentials(username, password) {
    const user = await this.getUserByUsername(username);
    if (!user) return false;
    return user.password === password;
  }

  /**
   * 重置密碼功能：點擊即重置，產生隨機新密碼並儲存
   */
  async resetPassword(username = 'admin') {
    const users = await this.getUsers();
    const userIndex = users.findIndex((u) => u.username === username);
    if (userIndex === -1) {
      throw new Error(`用戶 ${username} 不存在`);
    }

    // 產生 8 碼易讀的隨機新密碼 (字母與數字組合)
    const charset = 'abcdefghjkmnpqrstuvwxyz23456789ABCDEFGHJKMNPQRSTUVWXYZ';
    let newPassword = '';
    const bytes = crypto.randomBytes(8);
    for (let i = 0; i < 8; i++) {
      newPassword += charset[bytes[i] % charset.length];
    }

    users[userIndex].password = newPassword;
    users[userIndex].updatedAt = new Date().toISOString();
    await this.writeJson(this.usersFile, users);

    return newPassword;
  }

  // --- 會話管理 (Session / Token) ---

  async createSession(username) {
    const token = crypto.randomBytes(32).toString('hex');
    const sessions = await this.readJson(this.sessionsFile, []);
    const session = {
      token,
      username,
      createdAt: new Date().toISOString()
      // 保持登入狀態，直到使用者手動執行登出 (logout)
    };
    sessions.push(session);
    await this.writeJson(this.sessionsFile, sessions);
    return token;
  }

  async validateSession(token) {
    if (!token) return null;
    const sessions = await this.readJson(this.sessionsFile, []);
    const session = sessions.find((s) => s.token === token);
    if (!session) return null;
    return { username: session.username };
  }

  async removeSession(token) {
    const sessions = await this.readJson(this.sessionsFile, []);
    const filtered = sessions.filter((s) => s.token !== token);
    await this.writeJson(this.sessionsFile, filtered);
  }

  // --- 腳本管理 (Scripts) ---

  async getScripts() {
    return this.readJson(this.scriptsFile, []);
  }

  async getScriptById(id) {
    const scripts = await this.getScripts();
    return scripts.find((s) => s.id === id);
  }

  async getScriptByName(name) {
    const scripts = await this.getScripts();
    return scripts.find((s) => s.name.trim().toLowerCase() === name.trim().toLowerCase());
  }

  async addScript(scriptData) {
    const scripts = await this.getScripts();
    const newScript = {
      id: crypto.randomUUID(),
      name: scriptData.name.trim(),
      description: scriptData.description ? scriptData.description.trim() : '',
      filename: scriptData.filename,
      relativePath: scriptData.relativePath,
      uploadedBy: scriptData.uploadedBy || 'admin',
      uploadedAt: new Date().toISOString()
    };
    scripts.unshift(newScript);
    await this.writeJson(this.scriptsFile, scripts);
    return newScript;
  }

  async updateScript(id, { name, description }) {
    const scripts = await this.getScripts();
    const index = scripts.findIndex((s) => s.id === id);
    if (index === -1) {
      throw new Error('腳本不存在');
    }

    // 檢查新名稱是否與其他腳本重複
    if (name) {
      const trimmedName = name.trim();
      const duplicate = scripts.find(
        (s) => s.id !== id && s.name.trim().toLowerCase() === trimmedName.toLowerCase()
      );
      if (duplicate) {
        throw new Error('腳本名稱已存在');
      }
      scripts[index].name = trimmedName;
    }

    if (description !== undefined) {
      scripts[index].description = description.trim();
    }

    scripts[index].updatedAt = new Date().toISOString();
    await this.writeJson(this.scriptsFile, scripts);
    return scripts[index];
  }

  async deleteScript(id) {
    const scripts = await this.getScripts();
    const index = scripts.findIndex((s) => s.id === id);
    if (index === -1) {
      throw new Error('腳本不存在');
    }
    const [deleted] = scripts.splice(index, 1);
    await this.writeJson(this.scriptsFile, scripts);

    // 刪除該腳本關聯的執行紀錄
    await this.deleteLogsByScriptId(id);

    return deleted;
  }

  // --- 執行紀錄管理 (Logs) ---

  async getLogs() {
    return this.readJson(this.logsFile, []);
  }

  async getLogsByScriptId(scriptId) {
    const logs = await this.getLogs();
    return logs.filter((l) => l.scriptId === scriptId);
  }

  async addLog(logData) {
    const logs = await this.getLogs();
    const newLog = {
      id: crypto.randomUUID(),
      scriptId: logData.scriptId,
      scriptName: logData.scriptName,
      executedBy: logData.executedBy || 'admin',
      executedAt: new Date().toISOString(),
      status: logData.status || 'success',
      exitCode: logData.exitCode !== undefined ? logData.exitCode : 0,
      durationMs: logData.durationMs || 0,
      stdout: logData.stdout || '',
      stderr: logData.stderr || ''
    };
    logs.unshift(newLog); // 最新在最前
    // 保留最多 500 筆以避免膨脹
    if (logs.length > 500) {
      logs.length = 500;
    }
    await this.writeJson(this.logsFile, logs);
    return newLog;
  }

  async deleteLogsByScriptId(scriptId) {
    const logs = await this.getLogs();
    const filtered = logs.filter((l) => l.scriptId !== scriptId);
    await this.writeJson(this.logsFile, filtered);
  }
}

export const dataManager = new DataManager();
export default dataManager;
