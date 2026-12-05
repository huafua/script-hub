import express from "express";
import path from "node:path";
import fs from "node:fs";
import config from "./src/utils/env.js";
import dataManager from "./src/utils/dataManager.js";
import authRouter from "./src/routes/auth.js";
import scriptsRouter from "./src/routes/scripts.js";

const app = express();

// 解析 JSON 與 URL-encoded 請求本體
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 確保靜態目錄與上傳目錄存在
const publicDir = path.resolve(process.cwd(), config.publicDir);
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

const formulasDir = path.resolve(process.cwd(), config.formulasDir);
if (!fs.existsSync(formulasDir)) {
  fs.mkdirSync(formulasDir, { recursive: true });
}

// 掛載靜態資源 (禁止使用任何第三方外部 CDN，由本地伺服器提供)
app.use(express.static(publicDir));

// 掛載 API 路由
app.use("/api/auth", authRouter);
app.use("/api/scripts", scriptsRouter);

// 提供公開 README.md 內容 API
app.get("/api/readme", async (req, res) => {
  try {
    const readmePath = path.resolve(process.cwd(), "README.md");
    if (!fs.existsSync(readmePath)) {
      return res.status(404).json({ error: "README.md 檔案不存在" });
    }
    const content = await fs.promises.readFile(readmePath, "utf8");
    return res.json({ success: true, content });
  } catch (err) {
    console.error("Read README error:", err);
    return res.status(500).json({ error: "讀取 README.md 失敗" });
  }
});

let serverInstance = null;

// 提供停止伺服器 API (支援本機請求或已登入管理者)
app.post("/api/system/stop", async (req, res) => {
  const isLocal =
    req.ip === "127.0.0.1" ||
    req.ip === "::1" ||
    req.ip === "::ffff:127.0.0.1" ||
    req.hostname === "localhost" ||
    req.hostname === "127.0.0.1";

  let isAuthorized = isLocal;

  if (!isAuthorized) {
    const authHeader = req.headers["authorization"];
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const user = await dataManager.validateSession(authHeader.split(" ")[1]);
      if (user) isAuthorized = true;
    }
  }

  if (!isAuthorized) {
    return res.status(403).json({ error: "非本機請求需要登入管理員憑證" });
  }

  res.json({ success: true, message: "ScriptHub 伺服器正在停止..." });

  // 稍作延遲讓 HTTP 回應順利傳輸完畢後退出程序
  setTimeout(() => {
    if (serverInstance) {
      serverInstance.close(() => {
        process.exit(0);
      });
    } else {
      process.exit(0);
    }
  }, 100);
});

// SPA 路由回退處理 (非 /api 之 GET 請求返回 index.html)
app.use((req, res, next) => {
  if (req.method === "GET" && !req.path.startsWith("/api")) {
    const indexPath = path.join(publicDir, "index.html");
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
  }
  next();
});

// 全域錯誤處理中介軟體
app.use((err, req, res, next) => {
  console.error("Unhandled server error:", err);
  res
    .status(500)
    .json({ error: "伺服器內部錯誤: " + (err.message || "未知錯誤") });
});

import { fileURLToPath } from "node:url";

// 僅在直接透過 node server.js 啟動時監聽連接埠
const currentFile = fileURLToPath(import.meta.url);
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(currentFile);

if (isDirectRun) {
  serverInstance = app.listen(config.port, () => {
    console.log(`===============================================`);
    console.log(` 腳本在線執行平台已啟動`);
    console.log(` 服務位址: http://localhost:${config.port}`);
    console.log(` 靜態目錄: ${config.publicDir}`);
    console.log(` 腳本目錄: ${config.formulasDir}`);
    console.log(` 預設帳號: admin / admin123`);
    console.log(`===============================================`);
  });
}

export default app;
