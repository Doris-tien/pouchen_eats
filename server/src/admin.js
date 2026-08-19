// 資料匯入端點：讓本機用 443 把資料送進 Atlas（繞過公司防火牆的 27017 封鎖）
// 保護方式：x-seed-key header 必須等於伺服器的 JWT_SECRET
const express = require('express');
const crypto = require('crypto');
const { getDb } = require('./db');
const { importStores, importUsers } = require('./importer');

const router = express.Router();

function keyOk(req) {
  const given = String(req.headers['x-seed-key'] || '');
  const expect = String(process.env.JWT_SECRET || '');
  if (!given || !expect || given.length !== expect.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expect));
}

// POST /api/admin/seed  body: { stores?: {...}, users?: [{empNo,name,role}] }
router.post('/seed', async (req, res) => {
  if (!keyOk(req)) return res.status(403).json({ error: 'forbidden' });
  const db = await getDb();
  const out = {};
  if (req.body?.stores) out.stores = await importStores(db, req.body.stores);
  if (req.body?.users) out.users = await importUsers(db, req.body.users);
  res.json(out);
});

// GET /api/admin/stats —— 匯入後檢查用
router.get('/stats', async (req, res) => {
  if (!keyOk(req)) return res.status(403).json({ error: 'forbidden' });
  const db = await getDb();
  const [stores, users, active] = await Promise.all([
    db.collection('stores').countDocuments(),
    db.collection('users').countDocuments(),
    db.collection('stores').countDocuments({ active: true }),
  ]);
  res.json({ stores, active, users });
});

module.exports = router;
