// 商店查詢 API
const express = require('express');
const { getDb } = require('./db');
const { ah } = require('./util');

const router = express.Router();
const CATEGORIES = ['食品餐飲','衣著配件','住屋居家','行車運輸','育才學術','樂在休閒','醫療保健','百貨購物','資訊通信','其他'];

// 跳脫 regex 特殊字元，避免使用者輸入 ( * ? [ 等造成查詢錯誤
const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function keywordClause(keyword) {
  const kw = String(keyword || '').trim().slice(0, 50);
  if (!kw) return null;
  const rx = { $regex: escRe(kw), $options: 'i' };
  return { $or: [{ name: rx }, { discount: rx }, { address: rx }, { description: rx }] };
}

// GET /api/stores?category=&district=&keyword=&page=1&limit=20
router.get('/', ah(async (req, res) => {
  const db = await getDb();
  const { category, district, keyword } = req.query;
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));

  const q = { active: { $ne: false } };
  if (category && CATEGORIES.includes(category)) q.category = category;
  if (district) q.district = district;
  const kwc = keywordClause(keyword);
  if (kwc) Object.assign(q, kwc);

  // ids=1,2,3 —— 指定店家清單（喜愛清單頁用），一次最多 300、不分頁
  const ids = String(req.query.ids || '').split(',').map(s => s.trim()).filter(s => /^\d{1,12}$/.test(s)).slice(0, 300);
  if (ids.length) q.id = { $in: ids };
  const effLimit = ids.length ? ids.length : limit;

  const col = db.collection('stores');
  const [items, total] = await Promise.all([
    col.find(q).project({ _id: 0, discount: 0, description: 0 })
      .sort({ name: 1 }).skip(ids.length ? 0 : (page - 1) * limit).limit(effLimit).toArray(),
    col.countDocuments(q),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / effLimit) });
}));

// GET /api/stores/meta?category=&district=&keyword= —— 連動計數（faceted）
// 類別數量：套用「行政區+關鍵字」（排除類別本身維度）
// 行政區數量：套用「類別+關鍵字」（排除行政區本身維度）
router.get('/meta', ah(async (req, res) => {
  const db = await getDb();
  const col = db.collection('stores');
  const { category, district, keyword } = req.query;
  const base = { active: { $ne: false } };
  const kwc = keywordClause(keyword);

  const catMatch = { ...base };
  if (district) catMatch.district = district;
  if (kwc) Object.assign(catMatch, kwc);

  const distMatch = { ...base };
  if (category && CATEGORIES.includes(category)) distMatch.category = category;
  if (kwc) Object.assign(distMatch, kwc);

  const [byCat, byDist] = await Promise.all([
    col.aggregate([{ $match: catMatch }, { $group: { _id: '$category', n: { $sum: 1 } } }]).toArray(),
    col.aggregate([{ $match: distMatch }, { $group: { _id: '$district', n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray(),
  ]);
  res.json({
    categories: CATEGORIES.map(c => ({ name: c, count: byCat.find(x => x._id === c)?.n || 0 })),
    districts: byDist.filter(d => d._id).map(d => ({ name: d._id, count: d.n })),
  });
}));

// GET /api/stores/:id —— 明細
router.get('/:id', ah(async (req, res) => {
  const db = await getDb();
  const store = await db.collection('stores').findOne(
    { id: String(req.params.id), active: { $ne: false } }, { projection: { _id: 0 } });
  if (!store) return res.status(404).json({ error: '找不到此商店' });
  res.json(store);
}));

module.exports = router;
