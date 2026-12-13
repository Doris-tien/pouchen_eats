// 正式環境：前端（Firebase Hosting）與後端（Cloud Run）都在 pouchen-eats 專案
// （專案編號 311379965756；2026-12-13 從舊的 pouchen-eats-api 專案合併過來）。
// 這裡仍直接指向 Cloud Run 網址；
// 跨網域由 server/src/index.js 的 CORS（放行 *.web.app / *.firebaseapp.com）處理。
//
// ⚠️ 部署 Cloud Run 後請核對這個網址與 `gcloud run deploy` 輸出的 Service URL 是否一致，
//    不同就把下面改成實際的網址，再 npm run build。
export const environment = {
  production: true,
  apiBase: 'https://pouchen-eats-api-311379965756.asia-east1.run.app',
  // Maps Embed API 金鑰（本來就會公開於前端；以 HTTP referrer 限制保護，只能呼叫 Embed API）
  mapsEmbedKey: 'AIzaSyAyJN-P5j6fsinP6Gfm7lUtv5sjy1bYB48',
};
