// 資料匯入端點：讓本機用 443 把資料送進 Atlas（繞過公司防火牆的 27017 封鎖）
// 保護方式：x-seed-key header 必須等於伺服器的 JWT_SECRET
const express = require('express');
const crypto = require('crypto');
const { getDb } = require('./db');
const { importStores, importUsers } = require('./importer');
const { ah } = require('./util');

const router = express.Router();

function keyOk(req) {
  const given = String(req.headers['x-seed-key'] || '');
  const expect = String(process.env.JWT_SECRET || '');
  if (!given || !expect || given.length !== expect.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expect));
}

// POST /api/admin/seed  body: { stores?: {...}, users?: [{empNo,name,role}] }
router.post('/seed', ah(async (req, res) => {
  if (!keyOk(req)) return res.status(403).json({ error: 'forbidden' });
  const db = await getDb();
  const out = {};
  if (req.body?.stores) out.stores = await importStores(db, req.body.stores);
  if (req.body?.users) out.users = await importUsers(db, req.body.users);
  res.json(out);
}));

// POST /api/admin/reset-password { empNo }
// 清掉該工號的密碼，讓帳號回到「未啟用」狀態 → 同事自己重新設定密碼。
// 刻意不設臨時密碼：避免用不安全的方式（訊息、口頭）傳遞密碼。
// 工號本身不可變更（它是身分識別，改工號等於換人）。
router.post('/reset-password', ah(async (req, res) => {
  if (!keyOk(req)) return res.status(403).json({ error: 'forbidden' });
  const empNo = String(req.body?.empNo || '').trim();
  if (!empNo) return res.status(400).json({ error: '請提供 empNo' });

  const db = await getDb();
  const r = await db.collection('users').updateOne(
    { empNo },
    { $unset: { passwordHash: '', activatedAt: '' }, $set: { passwordResetAt: new Date() } }
  );
  if (!r.matchedCount) return res.status(404).json({ error: `找不到工號 ${empNo}` });

  res.json({ ok: true, empNo, note: '已清除密碼，請該同事用「首次使用？啟用帳號」重新設定' });
}));

// GET /api/admin/users —— 列出名單與啟用狀態（不含密碼雜湊）
router.get('/users', ah(async (req, res) => {
  if (!keyOk(req)) return res.status(403).json({ error: 'forbidden' });
  const db = await getDb();
  const users = await db.collection('users')
    .find({}, { projection: { _id: 0, empNo: 1, name: 1, role: 1, passwordHash: 1, lastLoginAt: 1 } })
    .sort({ empNo: 1 }).toArray();
  res.json({
    total: users.length,
    activated: users.filter(u => u.passwordHash).length,
    users: users.map(u => ({
      empNo: u.empNo, name: u.name || '', role: u.role || 'user',
      activated: !!u.passwordHash, lastLoginAt: u.lastLoginAt || null,
    })),
  });
}));

// GET /api/admin/stats —— 匯入後檢查用
router.get('/stats', ah(async (req, res) => {
  if (!keyOk(req)) return res.status(403).json({ error: 'forbidden' });
  const db = await getDb();
  const [stores, users, active] = await Promise.all([
    db.collection('stores').countDocuments(),
    db.collection('users').countDocuments(),
    db.collection('stores').countDocuments({ active: true }),
  ]);
  res.json({ stores, active, users });
}));

module.exports = router;
