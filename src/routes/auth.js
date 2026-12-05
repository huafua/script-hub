import express from 'express';
import dataManager from '../utils/dataManager.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

/**
 * 用戶登錄 API
 * 只有一個用戶 (admin/admin123)
 */
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: '請輸入使用者名稱與密碼' });
    }

    const isValid = await dataManager.verifyCredentials(username.trim(), password);
    if (!isValid) {
      return res.status(401).json({ error: '使用者名稱或密碼錯誤' });
    }

    const token = await dataManager.createSession(username.trim());
    return res.json({
      success: true,
      token,
      user: { username: username.trim() }
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: '登入失敗，請稍後再試' });
  }
});

/**
 * 忘記密碼 / 重置密碼 API
 * 點擊即重置，產生新密碼並儲存，只回傳顯示一次
 */
router.post('/reset-password', async (req, res) => {
  try {
    const username = req.body.username ? req.body.username.trim() : 'admin';
    const newPassword = await dataManager.resetPassword(username);

    return res.json({
      success: true,
      message: '密碼已成功重置！此密碼僅顯示一次，請妥善保管。',
      username,
      newPassword
    });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(400).json({ error: err.message || '重置密碼失敗' });
  }
});

/**
 * 用戶登出 API
 */
router.post('/logout', authenticateToken, async (req, res) => {
  try {
    await dataManager.removeSession(req.token);
    return res.json({ success: true, message: '登出成功' });
  } catch (err) {
    console.error('Logout error:', err);
    return res.status(500).json({ error: '登出失敗' });
  }
});

/**
 * 取得當前登入者資訊
 */
router.get('/me', authenticateToken, (req, res) => {
  return res.json({ success: true, user: req.user });
});

export default router;
