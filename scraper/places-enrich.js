#!/usr/bin/env node
/**
 * Google Places 資料擴充（只處理「食品餐飲」類）
 *
 * 首次：Text Search (New) 用「店名 地址」配對 → 存 placeId + priceLevel + rating + 經緯度
 * 之後：已有 placeId 的店改走 Place Details (New)，呼叫更便宜也不會配錯店
 *
 * 用法：
 *   PLACES_KEY='<Places API 金鑰>' node scraper/places-enrich.js            # 增量（只補沒處理過的）
 *   PLACES_KEY='<金鑰>' node scraper/places-enrich.js --refresh             # 刷新所有已有 placeId 的店
 *   PLACES_KEY='<金鑰>' node scraper/places-enrich.js --find "店名 地址"    # 查某店的 placeId（列前 5 個候選）
 *   PLACES_KEY='<金鑰>' node scraper/places-enrich.js --set <店家id> <placeId>  # 手動指定配對並抓資料
 *
 * 費用：Text Search / Place Details 皆在每月免費額度內（餐飲類約 214 家，一次跑完 $0）。
 * 注意：金鑰只放環境變數，不要寫進任何檔案。
 */
require('./env'); // 載入專案根目錄 .env
const fs = require('fs');
const path = require('path');

const KEY = process.env.PLACES_KEY;
const DATA = path.join(__dirname, '..', 'data', 'stores.raw.json');
const REFRESH = process.argv.includes('--refresh');
const PLACES_VERSION = 1; // _p 標記：本輪已處理

if (!KEY) { console.error('請設定 PLACES_KEY 環境變數'); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));

// priceLevel 列舉 → 數字（1=$ … 4=$$$$）；抓不到回 null
const PRICE_MAP = {
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

async function textSearch(store) {
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': KEY,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.priceLevel,places.priceRange,places.rating,places.userRatingCount,places.location,places.businessStatus',
    },
    body: JSON.stringify({
      textQuery: `${store.name} ${store.address}`,
      languageCode: 'zh-TW',
      regionCode: 'TW',
      maxResultCount: 1,
    }),
  });
  if (!r.ok) throw new Error(`searchText HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  return d.places?.[0] || null;
}

async function placeDetails(placeId) {
  const r = await fetch(`https://places.googleapis.com/v1/places/${placeId}`, {
    headers: {
      'X-Goog-Api-Key': KEY,
      'X-Goog-FieldMask': 'id,priceLevel,priceRange,rating,userRatingCount,location,businessStatus',
    },
  });
  if (r.status === 404) return null; // 地點已消失
  if (!r.ok) throw new Error(`details HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return await r.json();
}

/** 粗略的配對信心：Google 回傳地址是否包含我們地址的路名段 */
function matchConfidence(store, place) {
  const got = place.formattedAddress || '';
  const road = (store.address.match(/[一-龥]{1,8}(路|街|大道|巷)/) || [])[0] || '';
  const dist = store.district || '';
  let score = 0;
  if (road && got.includes(road)) score += 2;
  if (dist && got.includes(dist)) score += 1;
  const name = (place.displayName?.text || '');
  if (name && (store.name.includes(name.slice(0, 4)) || name.includes(store.name.slice(0, 4)))) score += 1;
  return score; // 0-4；>=2 視為可信
}

// Google Money 物件 → 整數（TWD 直接取 units；nanos 忽略，價位區間不會有小數）
const money = m => (m && m.units != null ? Number(m.units) : null);

function apply(store, p, { fromSearch }) {
  store.placeId = p.id;
  store.priceLevel = PRICE_MAP[p.priceLevel] ?? null;
  // 實際金額區間（例：$100–200）；endPrice 缺 = 「$X 以上」；Google 沒填則為 null
  store.priceRange = p.priceRange
    ? { start: money(p.priceRange.startPrice), end: money(p.priceRange.endPrice) }
    : null;
  store.rating = p.rating ?? null;
  store.ratingCount = p.userRatingCount ?? null;
  if (p.location) store.geo = { lat: p.location.latitude, lng: p.location.longitude };
  // 營業狀態：OPERATIONAL / CLOSED_TEMPORARILY / CLOSED_PERMANENTLY（手動標記過的不覆蓋）
  if (!store.statusManual) store.businessStatus = p.businessStatus || 'OPERATIONAL';
  if (fromSearch) {
    store.placeMatch = matchConfidence(store, p);
    store.placeAddr = (p.formattedAddress || '').slice(0, 80); // 供人工抽查比對
  }
  store.placesAt = new Date().toISOString().slice(0, 10);
}

// --find "關鍵字"：列出候選店家與 placeId，供人工確認配對
async function findMode(query) {
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': KEY,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.priceLevel,places.rating',
    },
    body: JSON.stringify({ textQuery: query, languageCode: 'zh-TW', regionCode: 'TW', maxResultCount: 5 }),
  });
  if (!r.ok) { console.error(`HTTP ${r.status}:`, (await r.text()).slice(0, 200)); process.exit(1); }
  const d = await r.json();
  const places = d.places || [];
  if (!places.length) { console.log('查無結果，試著調整關鍵字（店名 + 路名）'); return; }
  console.log(`「${query}」的候選（${places.length} 筆）：\n`);
  places.forEach((p, i) => {
    const price = PRICE_MAP[p.priceLevel] ? '$'.repeat(PRICE_MAP[p.priceLevel]) : '—';
    console.log(`${i + 1}. ${p.displayName?.text || '(無名)'}  ${price}  ★${p.rating ?? '—'}`);
    console.log(`   ${p.formattedAddress || ''}`);
    console.log(`   placeId: ${p.id}\n`);
  });
  console.log('確認後用：node scraper/places-enrich.js --set <我們的店家id> <placeId>');
}

// --set <storeId> <placeId>：手動指定配對，立即抓該地點的價位/評分/座標
async function setMode(storeId, placeId) {
  const stores = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const s = stores[storeId];
  if (!s) { console.error(`找不到店家 id ${storeId}`); process.exit(1); }
  const p = await placeDetails(placeId);
  if (!p) { console.error('這個 placeId 查不到地點'); process.exit(1); }
  s.placeId = placeId;
  apply(s, p, { fromSearch: false });
  s.placeMatch = 4; // 人工指定視為最高信心
  s._p = PLACES_VERSION;
  fs.writeFileSync(DATA, JSON.stringify(stores, null, 1));
  console.log(`✓ ${s.name} ← ${placeId}`);
  console.log(`  價位: ${s.priceLevel ? '$'.repeat(s.priceLevel) : '無'}  評分: ${s.rating ?? '無'}`);
  console.log('記得重跑 seed-remote 上傳。');
}

(async () => {
  const fi = process.argv.indexOf('--find');
  if (fi >= 0) return findMode(process.argv[fi + 1] || '');
  const si = process.argv.indexOf('--set');
  if (si >= 0) return setMode(process.argv[si + 1], process.argv[si + 2]);

  const stores = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const food = Object.values(stores).filter(s => s.category === '食品餐飲');
  const todo = food.filter(s => REFRESH ? s.placeId : s._p !== PLACES_VERSION);
  console.log(`餐飲類共 ${food.length} 家，本輪處理 ${todo.length} 家（${REFRESH ? '刷新已配對' : '增量'}）`);

  let ok = 0, noResult = 0, lowConf = [], fail = 0, n = 0;
  for (const s of todo) {
    n++;
    try {
      if (s.placeId) {
        const p = await placeDetails(s.placeId);
        if (p) { apply(s, p, { fromSearch: false }); ok++; }
        else { console.log(`  [${n}] ${s.name}：placeId 已失效，改用搜尋`); delete s.placeId; }
      }
      if (!s.placeId) {
        const p = await textSearch(s);
        if (!p) { noResult++; s.placeId = null; }
        else {
          apply(s, p, { fromSearch: true });
          if (s.placeMatch < 2) lowConf.push(`${s.id} ${s.name} → Google:「${s.placeAddr}」`);
          ok++;
        }
      }
      s._p = PLACES_VERSION;
    } catch (e) { fail++; console.log(`  [${n}] ${s.name} 失敗: ${e.message}`); }

    if (n % 20 === 0 || n === todo.length) {
      fs.writeFileSync(DATA, JSON.stringify(stores, null, 1));
      console.log(`[${n}/${todo.length}] 已存檔（成功 ${ok}／無結果 ${noResult}／失敗 ${fail}）`);
    }
    await sleep(120);
  }
  fs.writeFileSync(DATA, JSON.stringify(stores, null, 1));

  const priced = food.filter(s => s.priceLevel).length;
  const ranged = food.filter(s => s.priceRange && s.priceRange.start != null).length;
  const closed = food.filter(s => s.businessStatus && s.businessStatus !== 'OPERATIONAL');
  if (closed.length) {
    console.log(`\n⚠ 非正常營業 ${closed.length} 家：`);
    closed.forEach(s => console.log(`  ${s.id} ${s.name} → ${s.businessStatus === 'CLOSED_PERMANENTLY' ? '永久歇業' : '暫停營業'}`));
  }
  console.log(`\n完成：配對 ${ok}、無結果 ${noResult}、失敗 ${fail}`);
  console.log(`有價位資訊：${priced}/${food.length} 家（Google 上沒填價位的店抓不到，屬正常）`);
  console.log(`有金額區間：${ranged}/${food.length} 家（無區間者前端退回顯示平價/中等等文字標籤）`);
  if (lowConf.length) {
    console.log(`\n⚠ 低信心配對 ${lowConf.length} 家（建議人工抽查，配錯就把該店的 placeId 欄位刪掉重跑）：`);
    lowConf.forEach(x => console.log('  ' + x));
    fs.writeFileSync(path.join(__dirname, 'places-lowconf.log'), lowConf.join('\n'));
  }
  console.log('\n下一步：cd server && SEED_KEY=... node src/seed-remote.js');
})();
