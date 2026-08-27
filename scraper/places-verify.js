#!/usr/bin/env node
/**
 * Places 配對驗證（離線，不打 API）
 * 比對邏輯：正規化兩邊地址（台/臺、簡繁、去郵遞區號、去里名、之↔-、全形數字）後，
 * 檢查「路/街/巷名」與「門牌號」是否一致。只列出真正對不上的店。
 * 用法：node scraper/places-verify.js
 */
const fs = require('fs');
const path = require('path');
const DATA = path.join(__dirname, '..', 'data', 'stores.raw.json');

const S2T = { '区': '區', '东': '東', '庄': '莊', '复': '復', '兴': '興', '荣': '榮', '长': '長', '干': '干' };

function norm(s) {
  return (s || '')
    .replace(/[区东庄复兴荣长]/g, c => S2T[c] || c)
    .replace(/臺/g, '台')
    .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/\s+/g, '')
    .replace(/之/g, '-')
    .replace(/^\d{3,6}/, '')                                  // 郵遞區號
    .replace(/台中市/g, '')
    .replace(/[一-龥]{1,3}區(?![一-龥]?路)/g, '')              // 區名（保留「工業區二路」這種路名）
    .replace(/[一-龥]{1,4}里(?=[一-龥0-9])/g, '')              // 里名
    .replace(/(\d+)F\b/gi, '$1樓');
}

/** 從（我們的）地址取路名與門牌號 */
function keyParts(addr) {
  const n = norm(addr);
  const road = (n.match(/[一-龥0-9]{2,8}?(?:路|街|大道)(?:[一二三四五六七八九十]+段)?|[一-龥0-9]{2,6}巷/) || [''])[0];
  const num = (n.match(/(\d+(?:-\d+)?)號/) || ['', ''])[1];
  return { road, num };
}

const d = JSON.parse(fs.readFileSync(DATA, 'utf8'));
const food = Object.values(d).filter(s => s.category === '食品餐飲' && s.placeId && s.placeAddr);

let ok = 0, numDiff = [], mismatch = [];
for (const s of food) {
  const { road, num } = keyParts(s.address);
  const g = norm(s.placeAddr);
  const roadHit = road && g.includes(road);
  const numHit = num && g.includes(num + '號');
  if (roadHit && numHit) ok++;
  else if (roadHit) numDiff.push(s);       // 同路不同號：可能隔壁棟/分店，值得看一眼
  else mismatch.push(s);                    // 路名對不上：極可能配錯店
}

console.log(`已配對餐飲 ${food.length} 家（另有 Details 來源無需驗證者未列入）`);
console.log(`✓ 路名+門牌一致：${ok}`);
console.log(`⚠ 同路但門牌不同：${numDiff.length}`);
console.log(`✗ 路名對不上（極可能配錯）：${mismatch.length}\n`);

const show = s => {
  console.log(`${s.id} ${s.name}`);
  console.log(`  我們  : ${s.address}`);
  console.log(`  Google: ${s.placeAddr}\n`);
};
if (mismatch.length) { console.log('── 極可能配錯（用 --find 查正確的店，再 --set 修正）──\n'); mismatch.forEach(show); }
if (numDiff.length) { console.log('── 同路不同門牌（看一眼即可，多半是同棟商場/隔壁號）──\n'); numDiff.forEach(show); }

fs.writeFileSync(path.join(__dirname, 'places-verify.log'),
  [...mismatch, ...numDiff].map(s => `${s.id}\t${s.name}\t${s.address}\t${s.placeAddr}`).join('\n'));
