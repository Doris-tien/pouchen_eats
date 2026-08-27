// 正式環境：前端在 Firebase Hosting（pouchen-eats 專案），
// 後端 Cloud Run 在另一個專案（pouchen-eats-api，專案編號 742235866384）。
// Hosting 的 rewrite 不支援跨專案，所以這裡直接指向 Cloud Run 網址；
// 跨網域由 server/src/index.js 的 CORS（放行 *.web.app / *.firebaseapp.com）處理。
//
// ⚠️ 部署 Cloud Run 後請核對這個網址與 `gcloud run deploy` 輸出的 Service URL 是否一致，
//    不同就把下面改成實際的網址，再 npm run build。
export const environment = {
  production: true,
  apiBase: 'https://pouchen-eats-api-742235866384.asia-east1.run.app',
  // Maps Embed API 金鑰（本來就會公開於前端；以 HTTP referrer 限制保護，只能呼叫 Embed API）
  mapsEmbedKey: 'AIzaSyCewgNP0BgYRaEzrU7LTwtxp0HCQX-EbrU',
};
