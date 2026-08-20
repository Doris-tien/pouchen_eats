#!/usr/bin/env node
/**
 * 遠端 seed：把 data/stores.raw.json（+ 選配 users.csv）用 HTTPS 送到跳板 API，
 * 由 API 寫入 Atlas。全程走 443，不受公司防火牆 27017 封鎖影響。
 *
 * 用法：
 *   SEED_KEY='<Cloud Run 上的 JWT_SECRET>' node src/seed-remote.js [API網址]
 *   （預設直接打 Cloud Run；也可用 SEED_API 環境變數覆寫）
 *   users.csv 放在專案根目錄，格式：empNo,name[,role]，會一併匯入
 */
const fs = require('fs');
const path = require('path');

const API = process.argv[2] || process.env.SEED_API || 'https://pouchen-eats-api-742235866384.asia-east1.run.app';
const KEY = process.env.SEED_KEY;
if (!KEY) { console.error('請設定 SEED_KEY（= Render 上的 JWT_SECRET）'); process.exit(1); }

const RAW = path.join(__dirname, '..', '..', 'data', 'stores.raw.json');
const USERS = path.join(__dirname, '..', '..', 'users.csv');

(async () => {
  const stores = JSON.parse(fs.readFileSync(RAW, 'utf8'));

  // 若本機已有轉好的圖，順便掛上 images 路徑
  const imgRoot = path.join(__dirname, '..', '..', 'public', 'assets', 'img');
  if (fs.existsSync(imgRoot)) {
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
      .filter(u => u.empNo && u.empNo !== 'empNo');
  }

  console.log(`送出 ${Object.keys(stores).length} 家商店${users ? `、${users.length} 位使用者` : ''} → ${API}`);
  console.log('（免費方案若在休眠，喚醒可能要等 30-60 秒…）');

  const r = await fetch(API + '/api/admin/seed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-seed-key': KEY },
    body: JSON.stringify({ stores, users }),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('失敗:', r.status, out); process.exit(1); }
  console.log('完成:', out);

  const s = await fetch(API + '/api/admin/stats', { headers: { 'x-seed-key': KEY } });
  console.log('資料庫現況:', await s.json());
})();
