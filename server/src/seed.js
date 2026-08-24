// 本機直連 Atlas 匯入（需要連得到 27017 的網路；在公司請改用 seed-remote.js）
// 用法：npm run seed  （users.csv 放專案根目錄會一併匯入）
const fs = require('fs');
const path = require('path');
const { getDb } = require('./db');
const { importStores, importUsers } = require('./importer');

const RAW = path.join(__dirname, '..', '..', 'data', 'stores.raw.json');
const USERS = path.join(__dirname, '..', '..', 'users.csv');

(async () => {
  const raw = JSON.parse(fs.readFileSync(RAW, 'utf8'));

  // 本機若已有轉好的圖，掛上 images 路徑
  const imgRoot = path.join(__dirname, '..', '..', 'public', 'assets', 'img');
  if (fs.existsSync(imgRoot)) {
    for (const s of Object.values(raw)) {
      const dir = path.join(imgRoot, String(s.id));
      if (!fs.existsSync(dir)) continue;
      let imgs = fs.readdirSync(dir).sort();
      // 已有折扣文字的店，不重複顯示「文字轉圖」版（內容相同）
      if (s.discount) imgs = imgs.filter(f => !f.includes('inline-text_to_image'));
      s.images = imgs.map(f => `/assets/img/${s.id}/${f}`);
    }
  }

  const db = await getDb();
  console.log(`已匯入/更新 ${await importStores(db, raw)} 家商店`);

  if (fs.existsSync(USERS)) {
    const users = fs.readFileSync(USERS, 'utf8').split('\n').map(l => l.trim()).filter(Boolean)
      .map(l => { const [empNo, name, role] = l.split(',').map(x => (x || '').trim()); return { empNo, name, role }; })
      .filter(u => u.empNo && /^[A-Za-z0-9_-]+$/.test(u.empNo)
        && !['empno', 'id', 'employeeid', 'staffid'].includes(u.empNo.toLowerCase())); // 排除標題列與雜訊
    console.log(`已匯入 ${await importUsers(db, users)} 位使用者`);
  }
  process.exit(0);
})();
