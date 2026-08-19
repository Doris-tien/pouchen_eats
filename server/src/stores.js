// 商店查詢 API
const express = require('express');
const { getDb } = require('./db');

const router = express.Router();
const CATEGORIES = ['食品餐飲','衣著配件','住屋居家','行車運輸','育才學術','樂在休閒','醫療保健','百貨購物','資訊通信','其他'];

// GET /api/stores?category=&district=&keyword=&page=1&limit=20
router.get('/', async (req, res) => {
  const db = await getDb();
  const { category, district, keyword } = req.query;
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));

  const q = { active: { $ne: false } };
  if (category && CATEGORIES.includes(category)) q.category = category;
  if (district) q.district = district;
  if (keyword) {
    const kw = String(keyword).trim().slice(0, 50);
    q.$or = [
      { name: { $regex: kw, $options: 'i' } },
      { discount: { $regex: kw, $options: 'i' } },
      { address: { $regex: kw, $options: 'i' } },
    ];
  }
  const col = db.collection('stores');
  const [items, total] = await Promise.all([
    col.find(q).project({ _id: 0, discount: 0, description: 0 })
      .sort({ name: 1 }).skip((page - 1) * limit).limit(limit).toArray(),
    col.countDocuments(q),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
});

// GET /api/stores/meta —— 類別/行政區清單與數量
router.get('/meta', async (req, res) => {
  const db = await getDb();
  const col = db.collection('stores');
  const [byCat, byDist] = await Promise.all([
    col.aggregate([{ $match: { active: { $ne: false } } }, { $group: { _id: '$category', n: { $sum: 1 } } }]).toArray(),
    col.aggregate([{ $match: { active: { $ne: false } } }, { $group: { _id: '$district', n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray(),
  ]);
  res.json({
    categories: CATEGORIES.map(c => ({ name: c, count: byCat.find(x => x._id === c)?.n || 0 })),
    districts: byDist.map(d => ({ name: d._id, count: d.n })),
  });
});

// GET /api/stores/:id —— 明細
router.get('/:id', async (req, res) => {
  const db = await getDb();
  const store = await db.collection('stores').findOne(
    { id: String(req.params.id), active: { $ne: false } }, { projection: { _id: 0 } });
  if (!store) return res.status(404).json({ error: '找不到此商店' });
  res.json(store);
});

module.exports = router;
