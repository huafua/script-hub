import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { spawn } from 'node:child_process';
import config from '../utils/env.js';
import dataManager from '../utils/dataManager.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// 確保上傳目錄存在
const formulasDir = path.resolve(process.cwd(), config.formulasDir);
if (!fs.existsSync(formulasDir)) {
  fs.mkdirSync(formulasDir, { recursive: true });
}

// Multer 儲存配置
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, formulasDir);
  },
  filename: function (req, file, cb) {
    // 檔名前綴加上時間戳以避免同檔名實體覆蓋衝突
    const sanitizedOriginal = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const uniqueFilename = `${Date.now()}_${sanitizedOriginal}`;
    cb(null, uniqueFilename);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 限制 5MB
  },
  fileFilter: (req, file, cb) => {
    if (!file.originalname.endsWith('.js')) {
      return cb(new Error('只允許上傳 .js 腳本檔案'));
    }
    cb(null, true);
  }
});

/**
 * 腳本上傳 API
 * 名稱 + 描述 + 腳本文件
 * 依需求：只有上傳不需要登入即可操作，若有 Token 則記錄當前用戶，無 Token 則記錄為 anonymous
 * 檢查同名：若已存在則失敗並刪除上傳檔案；若不存在則成功
 */
router.post('/upload', (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      if (req.file && fs.existsSync(req.file.path)) {
        await fsp.unlink(req.file.path).catch(() => {});
      }
      return res.status(400).json({ error: err.message || '檔案上傳失敗' });
    }

    if (!req.file) {
      return res.status(400).json({ error: '請選擇要上傳的 .js 腳本檔案' });
    }

    const name = req.body.name ? req.body.name.trim() : '';
    const description = req.body.description ? req.body.description.trim() : '';

    if (!name) {
      // 驗證失敗，不可保留上傳之檔案
      await fsp.unlink(req.file.path).catch(() => {});
      return res.status(400).json({ error: '請輸入腳本名稱' });
    }

    try {
      // 檢查是否已存在同名腳本
      const existing = await dataManager.getScriptByName(name);
      if (existing) {
        // 名稱重複：上傳失敗，並且後端不可保留上傳之文件
        await fsp.unlink(req.file.path).catch(() => {});
        return res.status(400).json({ error: `已存在名為「${name}」的腳本，請更換名稱` });
      }

      // 檢查是否有登入憑證
      let uploadedBy = 'anonymous';
      const authHeader = req.headers['authorization'];
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        const user = await dataManager.validateSession(token);
        if (user) {
          uploadedBy = user.username;
        }
      }

      // 相對路徑統一為 POSIX 風格 (e.g. formulas/filename.js)
      const relativePath = path.posix.join(config.formulasDir, req.file.filename);

      const script = await dataManager.addScript({
        name,
        description,
        filename: req.file.filename,
        relativePath,
        uploadedBy
      });

      return res.status(201).json({
        success: true,
        message: '腳本上傳成功',
        data: script
      });
    } catch (saveError) {
      // 儲存出錯時清理檔案
      if (req.file && fs.existsSync(req.file.path)) {
        await fsp.unlink(req.file.path).catch(() => {});
      }
      console.error('Save script error:', saveError);
      return res.status(500).json({ error: '儲存腳本資訊失敗' });
    }
  });
});

// 其餘所有腳本操作 (列表、搜尋、編輯、刪除、執行、執行歷史) 皆強制需要驗證身分
router.use(authenticateToken);

/**
 * 依精準名稱尋找腳本 API (供 CLI 與程式快速定位使用)
 */
router.get('/find', async (req, res) => {
  try {
    const name = req.query.name ? req.query.name.trim() : '';
    if (!name) {
      return res.status(400).json({ error: '請提供欲查詢的腳本名稱' });
    }
    const script = await dataManager.getScriptByName(name);
    if (!script) {
      return res.status(404).json({ error: `找不到名為「${name}」的腳本` });
    }
    return res.json({ success: true, data: script });
  } catch (err) {
    console.error('Find script error:', err);
    return res.status(500).json({ error: '查詢腳本失敗' });
  }
});

/**
 * 腳本分頁列表查詢 API
 * 支援分頁、指定每頁筆數、關鍵字查詢 (名稱或描述)
 */
router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 10));
    const search = req.query.search ? req.query.search.trim().toLowerCase() : '';

    let scripts = await dataManager.getScripts();

    // 關鍵字篩選 (名稱或描述)
    if (search) {
      scripts = scripts.filter(
        (s) =>
          s.name.toLowerCase().includes(search) ||
          (s.description && s.description.toLowerCase().includes(search))
      );
    }

    const total = scripts.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const startIndex = (page - 1) * limit;
    const items = scripts.slice(startIndex, startIndex + limit);

    return res.json({
      success: true,
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages
      }
    });
  } catch (err) {
    console.error('Get scripts error:', err);
    return res.status(500).json({ error: '取得腳本列表失敗' });
  }
});

/**
 * 腳本編輯 API (僅允許編輯名稱與描述)
 */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;

    // 若有傳入 name，則不可為空白字串
    if (name !== undefined && (!name || !name.trim())) {
      return res.status(400).json({ error: '腳本名稱不可為空' });
    }

    if (name === undefined && description === undefined) {
      return res.status(400).json({ error: '請提供欲更新的名稱或描述' });
    }

    const updated = await dataManager.updateScript(id, {
      name: name !== undefined ? name.trim() : undefined,
      description: description !== undefined ? description.trim() : undefined
    });

    return res.json({
      success: true,
      message: '腳本資訊更新成功',
      data: updated
    });
  } catch (err) {
    console.error('Update script error:', err);
    return res.status(400).json({ error: err.message || '更新腳本失敗' });
  }
});

/**
 * 腳本刪除 API
 * 從資料庫中一併刪除 + 刪除上傳的該實體腳本檔案
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const script = await dataManager.getScriptById(id);
    if (!script) {
      return res.status(404).json({ error: '腳本不存在' });
    }

    // 刪除實體檔案
    const absolutePath = path.resolve(process.cwd(), script.relativePath);
    if (fs.existsSync(absolutePath)) {
      await fsp.unlink(absolutePath).catch((err) => {
        console.warn(`刪除實體檔案失敗 [${absolutePath}]:`, err.message);
      });
    }

    // 從 JSON 移除記錄與日誌
    await dataManager.deleteScript(id);

    return res.json({
      success: true,
      message: '腳本已成功刪除'
    });
  } catch (err) {
    console.error('Delete script error:', err);
    return res.status(500).json({ error: '刪除腳本失敗' });
  }
});

/**
 * 腳本執行 API
 * 點擊執行按鈕，執行腳本並記錄輸出
 */
router.post('/:id/execute', async (req, res) => {
  try {
    const { id } = req.params;
    const script = await dataManager.getScriptById(id);
    if (!script) {
      return res.status(404).json({ error: '找不到指定的腳本' });
    }

    const scriptPath = path.resolve(process.cwd(), script.relativePath);
    if (!fs.existsSync(scriptPath)) {
      return res.status(404).json({ error: '腳本實體檔案不存在或已被移除' });
    }

    const startTime = Date.now();
    let stdout = '';
    let stderr = '';
    let processExited = false;

    // 使用 child_process.spawn 執行腳本，限制最長執行時間 30 秒
    const child = spawn(process.execPath, [scriptPath], {
      cwd: formulasDir,
      timeout: 30000
    });

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      // 防止輸出爆量
      if (stdout.length > 500000) {
        child.kill();
      }
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 500000) {
        child.kill();
      }
    });

    child.on('error', async (err) => {
      if (processExited) return;
      processExited = true;
      const durationMs = Date.now() - startTime;
      const log = await dataManager.addLog({
        scriptId: script.id,
        scriptName: script.name,
        executedBy: req.user.username,
        status: 'error',
        exitCode: -1,
        durationMs,
        stdout,
        stderr: err.message
      });
      return res.json({
        success: false,
        message: `執行失敗: ${err.message}`,
        result: log
      });
    });

    child.on('close', async (code, signal) => {
      if (processExited) return;
      processExited = true;
      const durationMs = Date.now() - startTime;
      const isSuccess = code === 0;
      const log = await dataManager.addLog({
        scriptId: script.id,
        scriptName: script.name,
        executedBy: req.user.username,
        status: isSuccess ? 'success' : 'failed',
        exitCode: code !== null ? code : signal,
        durationMs,
        stdout,
        stderr
      });

      return res.json({
        success: isSuccess,
        message: isSuccess ? '腳本執行完畢' : `腳本執行異常 (退出碼: ${code})`,
        result: log
      });
    });
  } catch (err) {
    console.error('Execute script error:', err);
    return res.status(500).json({ error: `執行腳本時發生伺服器錯誤: ${err.message}` });
  }
});

/**
 * 查詢特定腳本的執行記錄歷史 API
 * 可查看誰在什麼時候執行了該腳本，其輸出為何
 */
router.get('/:id/logs', async (req, res) => {
  try {
    const { id } = req.params;
    const logs = await dataManager.getLogsByScriptId(id);
    return res.json({
      success: true,
      data: logs
    });
  } catch (err) {
    console.error('Get logs error:', err);
    return res.status(500).json({ error: '取得執行歷史紀錄失敗' });
  }
});

export default router;
