# Menu Scroll — 歐洲四國菜單翻譯點餐 PWA 規格書

## 1. 專案目標與架構
- **形態**：免費 PWA 網頁版（支援 iPhone Safari「加入主畫面」全螢幕使用）。
- **託管**：程式碼放 GitHub（Private），部署至 Vercel（免費方案）。
- **無 Demo 模式**：首頁直接進入拍照／多圖上傳流程。
- **目錄結構**：
  ```text
  menu/
  ├── public/
  │   ├── index.html       # 單頁前端 UI（4 畫面 + Canvas 壓縮 + Google 登入）
  │   ├── manifest.json    # PWA 設定檔
  │   └── icon.png         # 512x512 App 圖示（請先用 SVG 或簡易圖示佔位）
  ├── api/
  │   └── parse-menu.js    # Vercel Serverless Function
  ├── package.json
  └── vercel.json
  ```

## 2. 視覺與配色系統（Design Tokens）

主題：中歐舊書房 × 復古羊皮紙捲軸（低飽和、高對比、昏暗餐廳好讀）。

- 外殼背景（普魯士夜藍）：`#1B2430`
- 內層深卡（石板靛藍）：`#253141`
- 捲軸紙張（舊羊皮紙）：`#F6EFE2`
- 捲軸邊緣（焦茶米色）：`#E2D1B3`
- 軸心與飾線（舊黃銅金）：`#B08D57`
- 主要強調色 / CTA（蠟封酒紅）：`#8C2F39`（文字色 `#FAF6EE`）
- 狀態確認色（森林鼠尾草）：`#3D6B52`
- 捲軸主文字（濃縮咖啡褐）：`#2D241E`
- 捲軸次文字（溫潤棕灰）：`#6B5B4E`
- 選中品項底色：`#EFE4CA`（左側加 3px 蠟封酒紅 `#8C2F39` 直條）
- 字體：繁中用系統黑體（PingFang TC / Noto Sans TC），歐文店名與菜名用襯線體（Georgia / Playfair Display）。

## 3. 四國預設參數（存於前端 localStorage 記憶）

| 國旗 | 國家 | 代碼 | TTS 語系 | 幣別 | 預設匯率（可微調） | 結帳 / 致謝常用語 |
|---|---|---|---|---|---|---|
| 🇨🇿 | 捷克 | CZ | cs-CZ | CZK（Kč） | 1.4 | Účet, prosím. / Děkuji, bylo to moc dobré! |
| 🇦🇹 | 奧地利 | AT | de-AT | EUR（€） | 35.5 | Die Rechnung, bitte. / Danke, es war sehr lecker! |
| 🇩🇪 | 德國 | DE | de-DE | EUR（€） | 35.5 | Die Rechnung, bitte. / Danke, es hat sehr gut geschmeckt! |
| 🇭🇺 | 匈牙利 | HU | hu-HU | HUF（Ft） | 0.088 | A számlát, kérem. / Köszönöm, nagyon finom volt! |

## 4. 四大畫面與互動需求

### 畫面 1：拍攝首頁（Home / Capture）
- 頂部導覽列：
  - 左側：圖示與標題「Menu Scroll」
  - 右側：單一圓形國旗 Icon（外圈黃銅金 `#B08D57` 細框，下方極小字顯示代碼如 CZ/AT/DE/HU），點擊展開底部選單（Bottom Sheet）切換四國；旁為「設定齒輪 Icon」（檢視 Google 登入狀態與自訂匯率）。
- 主視覺文案：
  - 主標題：今天想吃點什麼？
  - 副標：拍下桌上的外文菜單（支援多頁），輕鬆翻譯不踩雷。
- 上傳與多圖預覽：
  - 主按鈕（蠟封酒紅）：「拍照新增菜單」（`<input type="file" accept="image/*" capture="environment">`）
  - 次按鈕（黃銅金外框）：「從相簿上傳（可多選）」（`multiple`）
  - 支援 1～4 張照片縮圖預覽、單張刪除、繼續補拍，並顯示「開始翻譯（共 N 張）」主按鈕。
  - 前端送出前以 `<canvas>` 將每張圖壓縮至長邊 1400px JPEG（品質 0.75）。

### 畫面 2：復古捲軸菜單頁（Translated Scroll Menu）
- 頂部導覽列：左側「新菜單／重拍」、中央顯示餐廳原文名稱、右側「檢視原圖」（燈箱可縮放核對原圖）與「設定 Icon」。
- 捲軸視覺：羊皮紙主體上下附黃銅金橫向圓桿與捲曲陰影，載入時帶輕微垂直展開動畫；右上角蓋森林鼠尾草綠斜角印章（「翻譯完成 / OK」）。
- 單品資訊：
  - 繁體中文菜名（粗體）+ 原文菜名（斜體，保留特殊符號與容量）+ 簡短說明
  - 原幣單價 + 台幣參考價（模糊或未拍到顯示「價格未顯示」，點擊價格可手動修改）
  - 標籤膠囊：在地特色、素食標示、過敏原（麩質、乳製品、堅果等）
  - 數量控制：未選顯示黃銅圓形 +，已選展開 - 1 +
- 底部固定摘要列：左側顯示「已選 N 道｜原幣總計 ≈ NT$」，右側蠟封酒紅按鈕「確認點餐」。

### 畫面 3：訂單確認與分帳頁（Order Summary）
- 頂部導覽列：中央「點餐確認」、右側「返回加點」。
- 已選清單：石板靛藍卡片，顯示中文名、原文名、小計、數量加減與垃圾桶移除按鈕。
- 服務費 / 小費選擇器：膠囊按鈕快速切換 無、5%、10%、12%、15%、自訂 %；若有偵測到菜單服務費註記，以黃銅金文字提示。
- 總計與平分試算：顯示含小費總額（原幣 + 台幣約略值）及「平分人數」加減器（預設 5 人）即時算出每人平均。
- 底部按鈕：主按鈕「給店員看」、次按鈕「清空訂單」。

### 畫面 4：給店員看與發音頁（Show to Staff）
- 全螢幕羊皮紙高對比設計：加大深褐色襯線字，每列顯示「數量 × 原文菜名」。
- 語音朗讀：每列右側附黃銅喇叭 Icon，使用瀏覽器原生 `window.speechSynthesis` 依選定國家語系朗讀。
- 總金額與禮貌句：顯示總計原幣金額（小字附台幣約略值），底部提供兩張可點擊朗讀的「結帳」與「致謝」常用語卡片。
- 底部按鈕：「返回訂單」。

## 5. 後端與資安規格（api/parse-menu.js）
- 使用純 Node.js 內建 `fetch`（無額外 npm 依賴）。
- 環境變數：
  - `GEMINI_API_KEY`
  - `GOOGLE_CLIENT_ID`
  - `ALLOWED_EMAILS`（逗號分隔的允許 Gmail 白名單）
- 驗證流程：
  1. 檢查前端傳來的 Google idToken（呼叫 `oauth2.googleapis.com/tokeninfo`），驗證 `aud === process.env.GOOGLE_CLIENT_ID` 且 `email_verified === true`。
  2. 檢查 email 是否在 `ALLOWED_EMAILS` 白名單內，否則回傳 403。
- API 介面：
  - Request JSON：`{ idToken, country, images: [{ mimeType, data }] }`
  - 呼叫 Gemini API（`gemini-2.5-flash`）並開啟 Structured Output（`responseMimeType: "application/json"`），將多張圖一次送出並提示合併去重、保留精確原文拼法。
  - Response JSON：`{ restaurantNameOriginal, restaurantNameZh, currency, currencySymbol, serviceChargeNote, items: [{ id, category, originalName, translatedName, description, price, tags }] }`（價格模糊回傳 `null`，總額一律由前端計算）。

---

### 部署前小提醒
程式碼生成完成、推上 GitHub 並連結 Vercel 後，記得到這兩個地方把設定補齊：
1. **Vercel Environment Variables**：填入 `GEMINI_API_KEY`、`GOOGLE_CLIENT_ID`、`ALLOWED_EMAILS`。
2. **Google Cloud Console**：把 Vercel 正式網址加進 OAuth 用戶端的「已授權的 JavaScript 來源」，並把同行 5 人的 Gmail 加進「測試使用者」。