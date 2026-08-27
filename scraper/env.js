// 極簡 .env 載入器（零依賴）：讀專案根目錄的 .env，已存在的環境變數不覆蓋。
// 支援 KEY=VALUE 與 KEY="VALUE"，# 開頭為註解。
const fs = require('fs');
const path = require('path');

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 1) continue;
    const key = t.slice(0, i).trim();
    let val = t.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadEnv(path.join(__dirname, '..', '.env')); // 專案根目錄 .env（所有本機祕密集中於此）

// SEED_KEY 未設定時，用 JWT_SECRET（兩者本來就相同）
if (!process.env.SEED_KEY && process.env.JWT_SECRET) {
  process.env.SEED_KEY = process.env.JWT_SECRET;
}

module.exports = { loadEnv };
