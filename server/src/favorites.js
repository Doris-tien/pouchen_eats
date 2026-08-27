// 收藏（喜愛清單）API — 一人一份文件：{ empNo, storeIds: [...] }
// 寫入用 $addToSet / $pull：天生冪等，前端連點重送也不會壞資料
const express = require('express');
const { getDb } = require('./db');
const { ah } = require('./util');

const router = express.Router();
const MAX_FAVORITES = 300; // 上限保險（全站也才 817 家）

let indexed = false;
async function favCol() {
  const db = await getDb();
  const col = db.collection('favorites');
  if (!indexed) { await col.createIndex({ empNo: 1 }, { unique: true }); indexed = true; }
  return col;
}

// GET /api/favorites → { storeIds: ["89351", ...] }
router.get('/', ah(async (req, res) => {
  const col = await favCol();
  const doc = await col.findOne({ empNo: req.user.sub }, { projection: { _id: 0, storeIds: 1 } });
  res.json({ storeIds: doc?.storeIds || [] });
}));

// PUT /api/favorites/:storeId  body: { fav: true|false }
// 傳「最終狀態」而非 toggle：連點 N 下前端只需送最後一次，順序錯亂也不會反轉結果
router.put('/:storeId', ah(async (req, res) => {
  const storeId = String(req.params.storeId).trim();
  if (!/^\d{1,12}$/.test(storeId)) return res.status(400).json({ error: '無效的店家編號' });
  const fav = !!(req.body && req.body.fav);
  const col = await favCol();

  if (fav) {
    const db = await getDb();
    const exists = await db.collection('stores').countDocuments({ id: storeId }, { limit: 1 });
    if (!exists) return res.status(404).json({ error: '找不到此商店' });
    // 上限檢查（$expr 不能與 upsert 併用，改成先查再寫；收藏是低頻操作，多一次查詢無妨）
    const doc = await col.findOne({ empNo: req.user.sub }, { projection: { storeIds: 1 } });
    const cur = doc?.storeIds || [];
    if (cur.length >= MAX_FAVORITES && !cur.includes(storeId))
      return res.status(409).json({ error: '收藏數已達上限' });
    await col.updateOne(
      { empNo: req.user.sub },
      { $addToSet: { storeIds: storeId }, $set: { updatedAt: new Date() } },
      { upsert: true },
    );
  } else {
    await col.updateOne(
      { empNo: req.user.sub },
      { $pull: { storeIds: storeId }, $set: { updatedAt: new Date() } },
    );
  }
  res.json({ ok: true, storeId, fav });
}));

module.exports = router;
