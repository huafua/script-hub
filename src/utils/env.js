import fs from 'node:fs';
import path from 'node:path';

// 嘗試載入 .env 檔案 (嚴格使用 Node 原生模組)
try {
  if (typeof process.loadEnvFile === 'function') {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      process.loadEnvFile(envPath);
    }
  } else {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx !== -1) {
          const key = trimmed.slice(0, eqIdx).trim();
          const val = trimmed.slice(eqIdx + 1).trim();
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    }
  }
} catch (err) {
  console.warn('載入 .env 失敗，採用預設設定:', err.message);
}

export const config = {
  port: parseInt(process.env.PORT, 10) || 3000,
  publicDir: process.env.PUBLIC_DIR || 'public',
  formulasDir: process.env.FORMULAS_DIR || 'formulas'
};

export default config;
