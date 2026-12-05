# JS ScriptHub - 腳本在線執行與管理平台

JS ScriptHub 是一個基於 **Express** 與 **Multer** 構建的 Node.js 腳本在線管理與執行平台。使用者可透過現代質感的純原生前端介面或功能強大的命令列工具 (`script-hub`)，上傳、管理並即時執行 Node.js 腳本。

---

## 🌟 核心特色與技術亮點

### 1. 嚴格純原生前端 (Pure Vanilla Frontend)
- **零外部依賴**：完全採用原生 HTML5、CSS3 (現代亮色主題) 與 ES Modules JavaScript，**禁止引入任何第三方 CSS/JS 套件或 CDN**。
- **無行內代碼**：無任何行內樣式 (`style="..."`)，無行內事件監聽 (`onclick="..."`)，遵循內容與表現分離原則。
- **現代質感與全 Modal 互動**：
  - 全站採用現代清爽的**亮色質感主題 (Modern Light Theme)**。
  - 完全自訂 Modal 對話框系統，取代原生 `alert`、`confirm` 與 `prompt`。
- **原生 Markdown 渲染器**：內建零依賴純原生 Markdown 解析器 (`public/js/readme.js`)，免裝外部套件即可直接排版渲染系統說明文檔。

### 2. 嚴謹後端架構 (Strict Backend Constraints)
- **依賴極簡**：後端**嚴格僅使用 Node.js 原生模組 + `express` + `multer`**，無額外外部依賴。
- **環境設定檔 (`.env`)**：由 Node.js 原生讀取支援，提供埠號、靜態目錄與檔案儲存路徑配置。
- **資料儲存**：全系統資料存儲於 `data/*.json`，並透過統一的工具類 `DataManager` 進行管理。預設管理員帳號 (`data/users.json`) 納入版本追蹤，而執行期產生的腳本記錄、歷史日誌與會話快取 (`scripts.json`, `logs.json`, `sessions.json`) 皆自動由 `.gitignore` 排除。

### 3. 全功能命令列工具 (CLI Support: script-hub)
- 提供 `npx script-hub` 工具，完整支援啟動伺服器、登入憑證管理、免登入快速上傳、執行、查詢、編輯、刪除與歷史紀錄檢視。

---

## 💻 命令行工具指南 (CLI: script-hub)

ScriptHub 內建開箱即用的命令列工具，可透過 `npx script-hub` 呼叫執行：

### 全域配置選項
所有命令皆支援自訂服務主機與通訊埠：
- `--host <host>`：系統服務主機地址 (預設: `localhost` 或已儲存之配置)
- `--port <port>`：系統服務連接埠 (預設: `3000` 或已儲存之配置)

### 支援命令一覽

```bash
# 1. 啟動服務
npx script-hub start [--port 3000]

# 2. 停止服務 (支援 --host 與 --port，停止指定主機與通訊埠之服務)
npx script-hub stop [--host localhost] [--port 3000]

# 3. 登錄帳號 (儲存 Token 至 ~/.script-hub.json，只要未執行 logout 便持續保持登入狀態)
npx script-hub login [--username admin] [--password admin123]

# 4. 登出帳號 (登出當前登入狀態，刪除 ~/.script-hub.json 中登入資訊)
npx script-hub logout

# 5. 上傳腳本 (只有上傳不需要登入！未指定 --name 或 --description 時預設以檔名作為值)
npx script-hub upload <filepath> [--name 名稱] [--description 描述]

# 6. 執行腳本 (需登入，執行符合名稱之腳本並輸出控制台日誌)
npx script-hub exec <名稱>

# 7. 刪除腳本 (需登入，同時從資料庫與伺服器硬碟刪除腳本)
npx script-hub rm <名稱>

# 8. 編輯腳本 (需登入，可修改名稱或描述任一項，不可兩者皆空)
npx script-hub update [--name 新名稱] [--description 新描述] <名稱>

# 9. 查看執行歷史 (需登入，檢視符合指定名稱的所有歷史執行輸出)
npx script-hub history <名稱>

# 10. 搜尋腳本 (需登入，依關鍵字搜尋名稱或描述；若未指定關鍵字則列出全部腳本)
npx script-hub search [關鍵字]
```

---

## 🚀 網頁版功能清單

| 功能模組 | 詳細說明 |
| :--- | :--- |
| **使用者登入** | 預設管理員帳號：`admin` / `admin123`，支援 Bearer Token 會話驗證機制。 |
| **忘記密碼** | 登入按鈕旁提供「忘記密碼？」快捷重置功能；點擊即重置並於 Modal 醒目呈現新密碼（**僅顯示一次**），支援多次重置。 |
| **說明文檔跳轉** | 登入卡片底部提供「**查看系統說明文件 (README.md)**」鏈接，點擊無縫跳轉至專屬渲染頁面 (`/readme.html`)，附帶返回按鈕。 |
| **腳本上傳** | 點擊「+ 上傳腳本」彈出 Modal，填寫名稱、描述並上傳 `.js` 檔案。<br>・**防重複檢查**：若已存在同名腳本，提示失敗並**立即從伺服器磁碟刪除暫存檔案**。<br>・若無同名則成功保存並更新列表。 |
| **腳本分頁列表** | 表格呈現：**名稱**、**描述**、**腳本相對路徑**、**上傳人**、**上傳時間**與**操作欄**。<br>・支援自訂每頁筆數（5 / 10 / 20 / 50 筆）。<br>・支援關鍵字即時搜尋（依名稱或描述比對）。 |
| **腳本執行** | 點擊「執行」按鈕，伺服器以獨立子程序執行該腳本，並於**終端風格 Modal 彈窗**即時呈現標準輸出 (`stdout`)、錯誤輸出 (`stderr`)、耗時 (`ms`) 與結束代碼，支援一鍵複製輸出。 |
| **執行歷史紀錄** | 點擊「歷史」按鈕，可查看誰在什麼時間執行過該腳本，並支援收合/展開檢視每次執行的詳細控制台輸出。 |
| **腳本編輯** | 僅允許修改**名稱**與**描述**（更名時具備重複性校驗）。 |
| **腳本刪除** | 點擊「刪除」跳出二次確認 Modal，確認後**同步從資料庫中移除資料並實體刪除伺服器上的 `.js` 檔案**。 |
| **登出** | 支援安全登出，銷毀後端 Token 會話並重置介面狀態。 |

---

## 📂 專案目錄結構

```text
xx/
├── .env                       # 環境變數設定檔 (PORT, PUBLIC_DIR, FORMULAS_DIR)
├── DESIGN.md                  # 原始需求與架構規範說明文件
├── README.md                  # 專案詳細說明文檔
├── package.json               # 專案依賴、CLI 入口與腳本配置
├── server.js                  # Express 伺服器主入口程式 (提供 API 與靜態代管)
├── bin/                       # 命令行工具執行程式
│   ├── script-hub.js          # script-hub CLI 主程式 (Node 原生實現)
│   └── cli.js                 # CLI 入口轉發
├── data/                      # 系統資料庫 (JSON 檔案儲存)
│   ├── users.json             # 使用者帳號與密碼資料
│   ├── scripts.json           # 腳本元數據清單
│   ├── logs.json              # 腳本執行歷史紀錄
│   └── sessions.json          # 登入 Token 與會話憑證
├── formulas/                  # 上傳之 .js 實體腳本儲存目錄
├── public/                    # 靜態資源根目錄 (純原生前端)
│   ├── index.html             # 單頁應用 (SPA) 入口 HTML
│   ├── readme.html            # README.md 在線渲染檢視頁面
│   ├── css/
│   │   ├── main.css           # 全域樣式、亮色主題變數與佈局
│   │   ├── components.css     # 按鈕、輸入框、表格、分頁卡片
│   │   ├── modal.css          # 自訂 Modal 彈窗、終端輸出器、通知
│   │   └── readme.css         # Markdown 文檔閱讀專屬樣式表
│   └── js/
│       ├── api.js             # 原生 Fetch API 客戶端與 Token 處理
│       ├── modal.js           # 彈窗管理器 (Alert, Confirm, Forms, Terminal)
│       ├── readme.js          # 純原生 Markdown 解析與頁面渲染模組
│       └── app.js             # 前端主程式邏輯與事件綁定
├── src/
│   ├── middleware/
│   │   └── auth.js            # Bearer Token 權限檢驗中介軟體
│   ├── routes/
│   │   ├── auth.js            # 登入、重置密碼、登出路由
│   │   └── scripts.js         # 腳本上傳、CRUD、執行與紀錄路由
│   └── utils/
│       ├── dataManager.js     # 統一管理 data/*.json 的工具類
│       └── env.js             # 原生環境變數載入與解析工具
└── test/
    ├── test_all.js            # 11 項 Web 端對端整合測試套件
    └── test_cli.js            # 9 項 CLI 命令行功能完整測試套件
```

---

## ⚙️ 環境配置 (.env)

專案根目錄下的 `.env` 提供各項執行環境配置：

```env
# 伺服器連接埠 (預設 3000)
PORT=3000

# 靜態資源目錄 (預設 public)
PUBLIC_DIR=public

# 上傳腳本儲存目錄 (預設 formulas)
FORMULAS_DIR=formulas
```

---

## 🚦 快速上手

### 1. 安裝環境需求
- **Node.js**：v20.6.0 或更高版本 (建議 Node.js v22 或 v24)
- **NPM**

### 2. 安裝依賴
```bash
npm install
```
*(本專案依據規範僅安裝 express 與 multer)*

### 3. 啟動服務
```bash
# 正式啟動
npm start

# 或透過 CLI 工具啟動
npx script-hub start

# 或開發監聽模式 (檔案變更自動重啟)
npm run dev
```

啟動後於瀏覽器訪問：**http://localhost:3000**

- **預設帳號**：`admin`
- **預設密碼**：`admin123`
- **說明文檔**：點擊登入頁底部「查看系統說明文件」或直接訪問 **http://localhost:3000/readme.html**

---

## 🧪 自動化測試

本專案內建 20 項全覆蓋自動化整合測試（涵蓋 Web 介面 API 與 CLI 命令行工具）：

```bash
# 執行全部測試套件 (使用 Node 原生 node:test)
npm test
```

### 測試覆蓋項目 (共 20 項)：
- **Web 端點整合測試 (11 項)**：
  1. 預設帳號密碼登入 (admin / admin123)
  2. 密碼重置與單次顯示機制
  3. 腳本上傳與實體檔案保存
  4. 同名衝突拒絕上傳且不得保留實體檔案
  5. 腳本列表分頁與關鍵字查詢
  6. 腳本執行與輸出捕捉 (stdout / stderr / exitCode)
  7. 執行歷史紀錄查詢
  8. 腳本名稱與描述編輯
  9. 腳本刪除（同步刪除資料庫與伺服器實體檔案）
  10. 登出與憑證失效機制
  11. 說明文件 API 與渲染頁面測試 (GET /api/readme & /readme.html)
- **CLI 命令行工具測試 (11 項)**：
  1. `upload` 免登入上傳，且未指定 name/desc 時預設為檔名
  2. 未登入執行 `exec` 應被阻擋並提示登入
  3. `login` 登入並儲存本機憑證至 `~/.script-hub.json`
  4. 登入後執行 `exec` 捕捉標準輸出成功
  5. 檢視腳本歷史執行紀錄 `history`
  6. `update` 參數校驗：不能既不指定 name 也不指定 description
  7. `update` 成功更新腳本描述
  8. 關鍵字搜尋 `search` (未指定關鍵字則列出全部腳本)
  9. 刪除腳本 `rm` (同步刪除實體檔案)
  10. 停止伺服器 `stop` (支援 `--host` 與 `--port`)
  11. 登出當前狀態 `logout` (刪除 `~/.script-hub.json` 中登入資訊)

---

## 📡 API 介面規格摘要

所有受保護 API 皆需於 Header 帶入：`Authorization: Bearer <token>`

### 系統與說明 (Public / System)
- `GET /api/readme`：免認證公開接口，讀取並回傳 `README.md` 內容。
- `POST /api/system/stop`：停止伺服器（支援本機請求或已登入管理者）。

### 認證相關 (Auth)
- `POST /api/auth/login`：使用者登入，回傳 Token 與使用者資訊。
- `POST /api/auth/reset-password`：密碼重置，產生隨機密碼並回傳（僅顯示一次）。
- `POST /api/auth/logout`：登出，註銷 Token。
- `GET /api/auth/me`：獲取當前登入者資訊。

### 腳本管理相關 (Scripts)
- `POST /api/scripts/upload`：上傳 `.js` 檔案（**免登入**，Multipart/form-data，包含 `name`、`description`、`file`）。同名則拒絕並刪除暫存檔案。
- `GET /api/scripts`：分頁查詢腳本列表（Query: `page`, `limit`, `search`）。
- `GET /api/scripts/find`：依精確名稱快速定位腳本（Query: `name`）。
- `PUT /api/scripts/:id`：更新腳本資訊（支援單獨或合併編輯 `name` 與 `description`）。
- `DELETE /api/scripts/:id`：刪除腳本（一併刪除資料庫資料與硬碟實體檔案）。
- `POST /api/scripts/:id/execute`：執行指定腳本，捕捉輸出並寫入執行歷史。
- `GET /api/scripts/:id/logs`：取得該腳本的歷史執行紀錄清單。

---

## 📄 授權與宣告
本專案嚴格遵循 `DESIGN.md` 之所有架構限制與規範進行實作。
