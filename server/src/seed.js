// 匯入資料：data/stores.raw.json → MongoDB（upsert by id，可重跑）
// 用法：MONGODB_URI='mongodb+srv://...' node src/seed.js [--users users.csv]
const fs = require('fs');
const path = require('path');
const { getDb } = require('./db');

const RAW = path.join(__dirname, '..', '..', 'data', 'stores.raw.json');

function parseContract(c) {
  // 來源格式不一：2026-03-02 ~ 2026-12-31 / 2025-12-18 ~ 2026/12/31
  const m = String(c || '').match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})\s*~\s*(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!m) return null;
  const d = (y, mo, dd) => new Date(Date.UTC(+y, +mo - 1, +dd));
  return { from: d(m[1], m[2], m[3]), to: d(m[4], m[5], m[6]) };
}

(async () => {
  const raw = JSON.parse(fs.readFileSync(RAW, 'utf8'));
  const db = await getDb();
  const col = db.collection('stores');
  await col.createIndex({ id: 1 }, { unique: true });
  await col.createIndex({ category: 1 });
  await col.createIndex({ district: 1 });

  let n = 0;
  const now = new Date();
  for (const s of Object.values(raw)) {
    const contract = parseContract(s.contract);
    const images = fs.existsSync(path.join(__dirname, '..', '..', 'files', s.id))
      ? fs.readdirSync(path.join(__dirname, '..', '..', 'files', s.id)).map(f => `/assets/img/${s.id}/${f}`)
      : [];
    await col.updateOne({ id: s.id }, {
      $set: {
        id: s.id, name: s.name, category: s.category, district: s.district,
        address: s.address, phone: s.phone, website: s.website,
        contract, contractRaw: s.contract,
        discount: s.discount, description: s.description,
        attachments: s.att, images,
        active: !contract || contract.to >= now,
        scrapedAt: now,
      },
    }, { upsert: true });
    n++;
  }
  console.log(`已匯入/更新 ${n} 家商店`);

  // 使用者名單（選用）：users.csv 格式 empNo,name[,role]
  const usersCsv = process.argv.includes('--users') ? process.argv[process.argv.indexOf('--users') + 1] : null;
  if (usersCsv && fs.existsSync(usersCsv)) {
    const users = db.collection('users');
    await users.createIndex({ empNo: 1 }, { unique: true });
    const lines = fs.readFileSync(usersCsv, 'utf8').split('\n').map(l => l.trim()).filter(Boolean);
    let u = 0;
    for (const line of lines) {
      const [empNo, name, role] = line.split(',').map(x => (x || '').trim());
      if (!empNo || empNo === 'empNo') continue;
      await users.updateOne({ empNo }, { $setOnInsert: { empNo, name: name || '', role: role || 'user', createdAt: new Date() } }, { upsert: true });
      u++;
    }
    console.log(`已匯入 ${u} 位使用者（未啟用狀態，首次登入設定密碼）`);
  }
  process.exit(0);
})();
