#!/usr/bin/env node
/**
 * 遠端 seed：把 data/stores.raw.json（+ 選配 users.csv）用 HTTPS 送到跳板 API，
 * 由 API 寫入 Atlas。全程走 443，不受公司防火牆 27017 封鎖影響。
 *
 * 用法：
 *   SEED_KEY='<Cloud Run 上的 JWT_SECRET>' node src/seed-remote.js [API網址]
 *   SEED_KEY='...' node src/seed-remote.js --users-only     # 只匯入 users.csv，不上傳商店資料
 *   （預設直接打 Cloud Run；也可用 SEED_API 環境變數覆寫）
 *   users.csv 放在專案根目錄，格式：empNo,name[,role]，會一併匯入
 */
// 自動讀取專案根目錄 .env（免手動帶 SEED_KEY；已設定的環境變數優先）
(function loadDotEnv() {
  try {
    const envFile = require('path').join(__dirname, '..', '..', '.env');
    for (const line of require('fs').readFileSync(envFile, 'utf8').split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const i = t.indexOf('=');
      if (i < 1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim().replace(/^["']|["']$/g, '');
      if (!(k in process.env)) process.env[k] = v;
    }
    if (!process.env.SEED_KEY && process.env.JWT_SECRET) process.env.SEED_KEY = process.env.JWT_SECRET;
  } catch { /* 沒有 .env 就照舊要求環境變數 */ }
})();
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const USERS_ONLY = args.includes('--users-only');
const API = args.find(a => a.startsWith('http')) || process.env.SEED_API
  || 'https://pouchen-eats-api-311379965756.asia-east1.run.app';
const KEY = process.env.SEED_KEY;
if (!KEY) { console.error('請設定 SEED_KEY（= Cloud Run 上的 JWT_SECRET）'); process.exit(1); }

const RAW = path.join(__dirname, '..', '..', 'data', 'stores.raw.json');
const USERS = path.join(__dirname, '..', '..', 'users.csv');

(async () => {
  // --users-only：只匯入名單，不上傳商店資料（新增同事時用，快很多也不需要 data/ 檔案）
  const stores = USERS_ONLY ? null : JSON.parse(fs.readFileSync(RAW, 'utf8'));

  // 若本機已有轉好的圖，順便掛上 images 路徑
  const imgRoot = path.join(__dirname, '..', '..', 'public', 'assets', 'img');
  if (stores && fs.existsSync(imgRoot)) {
    for (const s of Object.values(stores)) {
      const dir = path.join(imgRoot, String(s.id));
      if (!fs.existsSync(dir)) continue;
      let imgs = fs.readdirSync(dir).sort();
      // 已有折扣文字的店，不重複顯示「文字轉圖」版（內容相同）
      if (s.discount) imgs = imgs.filter(f => !f.includes('inline-text_to_image'));
      s.images = imgs.map(f => `/assets/img/${s.id}/${f}`);
    }
  }

  let users;
  if (fs.existsSync(USERS)) {
    users = fs.readFileSync(USERS, 'utf8').split('\n').map(l => l.trim()).filter(Boolean)
      .map(l => { const [empNo, name, role] = l.split(',').map(x => (x || '').trim()); return { empNo, name, role }; })
      .filter(u => u.empNo && /^[A-Za-z0-9_-]+$/.test(u.empNo)
        && !['empno', 'id', 'employeeid', 'staffid'].includes(u.empNo.toLowerCase())); // 排除標題列與雜訊
  }

  if (USERS_ONLY && !users) { console.error('找不到 users.csv（要放在專案根目錄）'); process.exit(1); }

  const what = [stores ? `${Object.keys(stores).length} 家商店` : null, users ? `${users.length} 位使用者` : null]
    .filter(Boolean).join('、');
  console.log(`送出 ${what} → ${API}`);

  const payload = {};
  if (stores) payload.stores = stores;
  if (users) payload.users = users;

  const r = await fetch(API + '/api/admin/seed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-seed-key': KEY },
    body: JSON.stringify(payload),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('失敗:', r.status, out); process.exit(1); }
  console.log('完成:', out);

  const s = await fetch(API + '/api/admin/stats', { headers: { 'x-seed-key': KEY } });
  console.log('資料庫現況:', await s.json());
})();
