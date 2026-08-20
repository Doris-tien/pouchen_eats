// 包裝 async route handler：Express 4 不會自動接手 async 錯誤，
// 沒包的話一個 DB 連線失敗就會變成 unhandledRejection 讓整個進程崩潰（前端看到 502）。
function ah(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

// 判斷是否為資料庫連線類錯誤（回 503 讓前端 retry，而不是 500）
function isDbDown(err) {
  const s = String(err && (err.name + ' ' + err.message));
  return /MongoNetworkError|MongoServerSelectionError|ETIMEDOUT|ECONNREFUSED|tlsv1|SSL|ENOTFOUND|authentication failed|bad auth/i.test(s);
}

module.exports = { ah, isDbDown };
