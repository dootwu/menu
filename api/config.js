// GET /api/config — 提供前端 Google 登入所需的公開 Client ID（Client ID 本身不是機密）。
// 這樣 Client ID 只需在 Vercel 環境變數設定一次，不必寫死在 index.html。
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ googleClientId: process.env.GOOGLE_CLIENT_ID || null });
}
