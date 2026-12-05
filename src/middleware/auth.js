import dataManager from '../utils/dataManager.js';

/**
 * 認證中介軟體：檢驗 Bearer Token 是否合法有效
 */
export async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  let token = null;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (req.query && req.query.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({ error: '請先登入系統' });
  }

  const user = await dataManager.validateSession(token);
  if (!user) {
    return res.status(401).json({ error: '登入憑證無效或已過期，請重新登入' });
  }

  req.token = token;
  req.user = user;
  next();
}

export default authenticateToken;
