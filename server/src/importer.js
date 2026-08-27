// 匯入邏輯（seed.js 與 /api/admin/seed 共用）
function parseContract(c) {
  const m = String(c || '').match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})\s*~\s*(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!m) return null;
  const d = (y, mo, dd) => new Date(Date.UTC(+y, +mo - 1, +dd));
  return { from: d(m[1], m[2], m[3]), to: d(m[4], m[5], m[6]) };
}

async function importStores(db, raw) {
  const col = db.collection('stores');
  await col.createIndex({ id: 1 }, { unique: true });
  await col.createIndex({ category: 1 });
  await col.createIndex({ district: 1 });
  const now = new Date();
  const ops = Object.values(raw).filter(s => s && s.id).map(s => {
    const contract = parseContract(s.contract);
    return {
      updateOne: {
        filter: { id: String(s.id) },
        update: {
          $set: {
            id: String(s.id), name: s.name || '', category: s.category || '其他',
            district: s.district || '', address: s.address || '', phone: s.phone || '',
            website: s.website || '', contract, contractRaw: s.contract || '',
            discount: s.discount || '', description: s.description || '',
            attachments: s.att || [], images: s.images || [],
            // Google Places 擴充欄位（places-enrich.js 產生；非餐飲類為 null/undefined）
            placeId: s.placeId ?? null,
            priceLevel: s.priceLevel ?? null,   // 1=$ … 4=$$$$
            priceRange: s.priceRange ?? null,   // { start, end }（TWD；end 為 null 表示「以上」）
            rating: s.rating ?? null,
            ratingCount: s.ratingCount ?? null,
            geo: s.geo ?? null,
            businessStatus: s.businessStatus ?? null, // OPERATIONAL / CLOSED_TEMPORARILY / CLOSED_PERMANENTLY
            active: !contract || contract.to >= now,
            scrapedAt: now,
          },
        },
        upsert: true,
      },
    };
  });
  if (!ops.length) return 0;
  const r = await col.bulkWrite(ops, { ordered: false });
  return r.upsertedCount + r.matchedCount; // 新增 + 既有（已存在者不論內容是否變動都算處理過）
}

async function importUsers(db, users) {
  const col = db.collection('users');
  await col.createIndex({ empNo: 1 }, { unique: true });
  const ops = (users || []).map(u => ({ empNo: String(u.empNo || '').trim(), name: u.name || '', role: u.role === 'admin' ? 'admin' : 'user' }))
    .filter(u => u.empNo)
    .map(u => ({
      updateOne: {
        filter: { empNo: u.empNo },
        update: { $setOnInsert: { ...u, createdAt: new Date() } },
        upsert: true,
      },
    }));
  if (!ops.length) return 0;
  await col.bulkWrite(ops, { ordered: false });
  return ops.length;
}

module.exports = { parseContract, importStores, importUsers };
