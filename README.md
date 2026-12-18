# Menu Scroll

專為歐洲自由行（捷克、奧地利、德國、匈牙利）設計的手機版菜單翻譯與點餐 PWA。
拍下外文菜單即可自動翻譯成繁體中文、換算台幣參考價、點餐分帳，並直接以高對比大字與當地語系朗讀給店員看。

## 主要功能

- **四國快速切換**：支援 🇨🇿 捷克（CZK）、🇦🇹 奧地利（EUR）、🇩🇪 德國（EUR）、🇭🇺 匈牙利（HUF），記住匯率、幣別、語音語系與結帳／致謝常用語。
- **多頁平行翻譯**：一次可拍或從相簿選擇最多 5 張菜單，前端自動於 `<canvas>` 縮圖與灰階對比優化，再以並發限流平行送出並合併去重。
- **復古羊皮紙捲軸菜單**：顯示繁中菜名、原文菜名（保留變音符號）、20 字內食材說明與台幣參考價；點價格可手動修改，並支援在菜單尾端**加拍更多頁**（如酒單／甜點單）且保留已點餐點。
- **點餐確認與分帳**：支援常用小費比例（無／5%／10%／12%／15%／自訂 %）與多人平分試算。
- **給店員看與語音朗讀**：全螢幕高對比大字顯示「數量 × 原文菜名」，點擊喇叭即可透過瀏覽器原生 `speechSynthesis` 以當地語言朗讀，附「結帳」與「致謝」常用語卡片。
- **通行碼保護**：輸入一次通行碼即永久記住於手機，免去 OAuth 彈窗與每小時過期問題。

## 專案結構

```text
menu/
├── public/
│   ├── index.html          # 單頁前端 PWA（4 畫面 + Canvas 預處理 + 平行上傳 + 語音朗讀）
│   ├── manifest.json       # PWA 設定檔（支援 iPhone Safari 加入主畫面）
│   └── icon.png            # 512x512 App 圖示
├── api/
│   └── parse-menu.js       # Vercel Serverless Function（通行碼驗證 + Gemini 多模型對沖備援）
├── scripts/
│   └── test-gemini.mjs     # 本機測試腳本
├── package.json
└── vercel.json
```

## 部署到 Vercel

1. 將此 repo 匯入 Vercel（Framework Preset 選 **Other**，不需設定 Build Command）。
2. 在 Vercel 專案的 **Settings → Environment Variables** 加入：
   - `GEMINI_API_KEY`（必填）：Google AI Studio API 金鑰
   - `APP_PASSCODE`（必填）：自訂通行碼（建議 8 碼以上英數混合）
   - `GEMINI_MODELS`（選填）：逗號分隔的模型優先順序，預設為 `gemini-3-flash-preview,gemini-3.1-flash-lite,gemini-4-helium`
   - `GEMINI_THINKING_LEVEL`（選填）：思考等級，預設為 `minimal`（填 `none` 則不傳送）
3. 部署完成後，以 iPhone Safari 開啟網址 → 分享 → **加入主畫面**，輸入通行碼即可使用。

## 本機開發與測試

1. 在專案根目錄建立 `.env.local`（已被 `.gitignore` 忽略），寫入：
   ```text
   GEMINI_API_KEY=你的金鑰
   ```
2. 執行指令：
   ```bash
   npm run check           # 語法檢查
   npm run test:list       # 查詢金鑰可用的 Gemini 模型
   npm run test:models     # 逐一測試預設模型清單
   npm run test:fallback   # 平行測試多模型對沖備援
   npm run test:handler    # 平行測試完整 /api/parse-menu 流程
   ```
   指定國家與圖片範例：
   ```bash
   node scripts/test-gemini.mjs --handler --country=AT --images=test_data/page1.jpg,test_data/page2.jpg
   ```
