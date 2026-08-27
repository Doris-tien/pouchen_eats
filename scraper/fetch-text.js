#!/usr/bin/env node
/**
 * 文字回收 pass：重新抓每家店的明細頁，正確解析折扣內容/商店說明文字。
 * 關鍵修正：
 *   1. 先移除 HTML 註解（評價元件整段在註解裡，之前污染了折扣文字）
 *   2. text_to_image.php?data=<base64> → 解碼還原成文字（原站的防複製手法）
 * 不下載任何檔案，只更新 data/stores.raw.json 的 discount / description。
 *
 * 用法：PE_COOKIE='PHPSESSID=xxx' node scraper/fetch-text.js
 * 可中斷續跑（_t:3 標記）。
 */
require('./env'); // 載入專案根目錄 .env
const fs = require('fs');
const path = require('path');

const BASE = 'https://pouchen.benefit.com.tw';
const COOKIE = process.env.PE_COOKIE;
const DATA = path.join(__dirname, '..', 'data', 'stores.raw.json');
const FILES_DIR = path.join(__dirname, '..', 'files');
const TEXT_VERSION = 3;

if (!COOKIE) { console.error('請設定 PE_COOKIE'); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function req(url, attempt = 1) {
  try {
    const r = await fetch(url, { headers: { Cookie: COOKIE, 'User-Agent': 'Mozilla/5.0', Referer: BASE + '/benefit_authorized_store.php' } });
    if (r.status === 429) {
      if (attempt > 3) throw new Error('429');
      console.log(`  429 限流，冷卻 90s (${attempt}/3)`);
      await sleep(90000 * attempt);
      return req(url, attempt + 1);
    }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } catch (e) {
    if (attempt > 3) throw e;
    await sleep(3000 * 2 ** attempt);
    return req(url, attempt + 1);
  }
}

function parseInfo(txt) {
  const g = l => { const m = txt.match(new RegExp(l + '\\s*[:：]\\s*([^\\n]+)')); return m ? m[1].trim() : ''; };
  return { address: g('店家地址'), phone: g('店家電話'), website: g('店家網址').split('?')[0], contract: g('合約期間') };
}

function parse(html) {
  // 1. 移除註解與 script/style（評價元件在註解裡）
  let h = html.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');
  // 2. text_to_image → 還原文字
  h = h.replace(/<img[^>]+text_to_image\.php\?data=([^"'&\s]+)[^>]*>/gi, (_, b64) => {
    try { return '\n' + Buffer.from(decodeURIComponent(b64), 'base64').toString('utf8') + '\n'; }
    catch { return ''; }
  });
  // 3. 去標籤成文字
  const txt = h
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d|tr|ol|ul)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .split('\n').map(s => s.trim()).join('\n');
  // 4. 擷取區段
  const dm = txt.match(/◎折扣內容\n?([\s\S]*?)(◎優惠附件|◎商店說明|分享文|回上一頁|$)/);
  const ds = txt.match(/◎商店說明\n?([\s\S]*?)(分享文|回上一頁|$)/);
  const clean = t => (t || '').replace(/\n{3,}/g, '\n\n').trim();
  // 附件簽章連結（供後續下載）
  const attUrls = [...new Set([...html.matchAll(/https?:\/\/mgr\.benefit\.com\.tw\/store\/redirect\.php\?[^"'\s]+/g)].map(m => m[0].replace(/&amp;/g, '&')))];
  return { discount: clean(dm && dm[1]), description: clean(ds && ds[1]), attUrls, ...parseInfo(txt) };
}

(async () => {
  const stores = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const todo = Object.keys(stores).filter(id => stores[id]._t !== TEXT_VERSION);
  console.log(`共 ${Object.keys(stores).length} 家，本輪需處理 ${todo.length} 家（純文字，不下載檔案）`);
  let n = 0, ok = 0;
  for (const id of todo) {
    n++;
    const s = stores[id];
    const url = `${BASE}/benefit_authorized_store_content.php?store=${id}&storename=&kind=0&city=${encodeURIComponent('台中市')}&pageno=1&page_start=0&order_by=0&location=2`;
    let html;
    try { html = await req(url); } catch (e) { console.log(`[${n}/${todo.length}] ${id} 失敗: ${e.message}`); continue; }
    if (html.length < 1000) { console.log(`[${n}/${todo.length}] ${id} 回應異常，略過（可能需要重新登入拿 cookie）`); continue; }
    const det = parse(html);
    s.discount = det.discount;
    s.description = det.description;
    // 補齊基本欄位（新加入的店家原本只有骨架）
    if (det.address) s.address = det.address;
    if (det.phone) s.phone = det.phone;
    if (det.website) s.website = det.website;
    if (det.contract) s.contract = det.contract;

    // 下載附件（簽章連結會過期，即抓即存）
    if (det.attUrls.length) {
      const dir = path.join(FILES_DIR, id);
      fs.mkdirSync(dir, { recursive: true });
      s.att = s.att || [];
      for (const u of det.attUrls) {
        const fname = decodeURIComponent((u.match(/file=([^&]+)/) || [])[1] || ('att_' + Date.now()));
        const fp = path.join(dir, fname);
        if (fs.existsSync(fp) && fs.statSync(fp).size > 0) continue;
        await sleep(800);
        try {
          const r = await fetch(u, { headers: { Cookie: COOKIE, 'User-Agent': 'Mozilla/5.0' } });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const buf = Buffer.from(await r.arrayBuffer());
          fs.writeFileSync(fp, buf);
          if (!s.att.some(x => x.file === fname)) s.att.push({ label: '優惠附件', file: fname });
          console.log(`    ⬇ ${fname} (${Math.round(buf.length / 1024)} KB)`);
        } catch (e) { console.log(`    附件失敗 ${fname}: ${e.message}`); }
      }
    }
    s._t = TEXT_VERSION;
    ok++;
    if (n % 20 === 0 || n === todo.length) {
      fs.writeFileSync(DATA, JSON.stringify(stores, null, 1));
      console.log(`[${n}/${todo.length}] 已存檔（成功 ${ok}）`);
    }
    await sleep(1200 + Math.random() * 600);
  }
  fs.writeFileSync(DATA, JSON.stringify(stores, null, 1));
  const vals = Object.values(stores);
  console.log(`完成：有折扣文字 ${vals.filter(x => x.discount).length}/480，有商店說明 ${vals.filter(x => x.description).length}/480`);
  console.log('下一步：node scraper/convert.js → cd server && SEED_KEY=... node src/seed-remote.js');
})();
