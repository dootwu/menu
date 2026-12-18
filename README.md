# Menu Scroll — 歐洲四國菜單翻譯點餐 PWA

拍下捷克／奧地利／德國／匈牙利的外文菜單 → AI 翻譯成繁中 → 點餐、算小費、分帳 → 給店員看並朗讀。
完整規格見 [SPEC.md](SPEC.md)。

## 結構

```text
public/index.html      單頁前端（4 畫面、Canvas 壓縮、Google 登入、語音朗讀）
public/manifest.json   PWA 設定
public/icon.png|svg    App 圖示
api/parse-menu.js      POST：驗證 Google idToken + 白名單 → Gemini 2.5 Flash 結構化輸出
api/config.js          GET：提供前端公開的 GOOGLE_CLIENT_ID
vercel.json            輸出目錄 public、Function 最長 60 秒
```

## 部署

1. 推到 GitHub（Private）→ 在 Vercel 匯入此 repo（Framework Preset 選 **Other**，不需 Build Command）。
2. Vercel → Settings → Environment Variables：
   - `GEMINI_API_KEY`：Google AI Studio 金鑰
   - `GOOGLE_CLIENT_ID`：OAuth 2.0 用戶端 ID（類型「網頁應用程式」）
   - `ALLOWED_EMAILS`：`a@gmail.com,b@gmail.com,...`
3. Google Cloud Console → OAuth 用戶端 →「已授權的 JavaScript 來源」加入 `https://<你的專案>.vercel.app`；OAuth 同意畫面為「測試」時，把同行成員加入「測試使用者」。
4. 重新部署後，用 iPhone Safari 開啟 → 分享 →「加入主畫面」。

## 本機開發

- 只看前端排版：`python3 -m http.server 5173 --directory public`（登入／翻譯需要後端，本機會顯示「無法載入 Google 登入設定」）。
- 含後端：`npm i -g vercel && vercel dev`（需先 `vercel env pull`，並把 `http://localhost:3000` 加到 OAuth 的 JavaScript 來源）。
- 語法檢查：`npm run check`
