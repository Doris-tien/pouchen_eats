// 開發環境：apiBase 留空，走 proxy.conf（/api → localhost 或 start:cloud → Render）
export const environment = {
  production: false,
  apiBase: '',
  // Maps Embed API 金鑰（referrer 限制需包含 http://localhost:4200/*）
  mapsEmbedKey: 'AIzaSyAyJN-P5j6fsinP6Gfm7lUtv5sjy1bYB48',
};
