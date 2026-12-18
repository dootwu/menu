# Menu Scroll — 歐洲四國菜單翻譯點餐 PWA

拍下捷克／奧地利／德國／匈牙利的外文菜單 → AI 翻譯成繁中 → 點餐、算小費、分帳 → 給店員看並朗讀。
完整規格見 [SPEC.md](SPEC.md)。

## 結構

```text
public/index.html      單頁前端（4 畫面、Canvas 灰階壓縮、平行上傳、加拍更多頁、語音朗讀）
public/manifest.json   PWA 設定
public/icon.png|svg    App 圖示
api/parse-menu.js      POST：驗證通行碼 → Gemini 多模型對沖備援結構化輸出（每次 1 張圖）
scripts/test-gemini.mjs 本機測試腳本（npm run test:list / test:models / test:fallback / test:handler）
vercel.json            輸出目錄 public、Function 最長 60 秒
```

## 部署

1. 推到 GitHub（Private）→ 在 Vercel 匯入此 repo（Framework Preset 選 **Other**，不需 Build Command）。
2. Vercel → Settings → Environment Variables：
   - `GEMINI_API_KEY`：Google AI Studio 金鑰
   - `APP_PASSCODE`：自訂通行碼（建議 8 碼以上英數混合，給同行親友輸入一次即永久記住）
   - `GEMINI_MODELS`（選填）：覆蓋預設模型順序，預設為 `gemini-3-flash-preview,gemini-3.1-flash-lite,gemini-4-helium`
   - `GEMINI_THINKING_LEVEL`（選填）：預設 `minimal`
3. 重新部署後，用 iPhone Safari 開啟 → 分享 →「加入主畫面」，輸入通行碼即可使用。

## 本機開發與測試

- 語法檢查：`npm run check`
- 在根目錄建立 `.env.local` 寫入 `GEMINI_API_KEY=...` 後，可執行：
  - `npm run test:list`（查詢可用模型）
  - `npm run test:handler`（平行跑完整 API）
