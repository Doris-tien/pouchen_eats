#!/usr/bin/env node
/**
 * pouchen_eats 附件下載 + 明細補爬腳本（在自己電腦執行，Node 18+，無相依套件）
 * v2：修正折扣內容混入「分享文」的問題；補抓「內嵌折扣圖」（部分店家折扣內容是圖片）
 *
 * 用法：
 *   PE_COOKIE='PHPSESSID=xxxx' node scraper/scrape.js
 *
 * 輸入：../data/stores.raw.json
 * 輸出：
 *   ../data/stores.raw.json（就地更新明細欄位，_v:2 標記已處理）
 *   ../files/<storeId>/<檔名>（優惠附件 + 內嵌折扣圖）
 *
 * 特性：節流 2.5s+抖動、429 冷卻 90s 重試 3 次、可中斷續跑（_v:2 會跳過）
 */
require('./env'); // 載入專案根目錄 .env
const fs = require('fs');
const path = require('path');

const BASE = 'https://pouchen.benefit.com.tw';
const COOKIE = process.env.PE_COOKIE;
const DATA = path.join(__dirname, '..', 'data', 'stores.raw.json');
const FILES_DIR = path.join(__dirname, '..', 'files');
const VERSION = 2;

if (!COOKIE) { console.error('請設定環境變數 PE_COOKIE（登入後的 Cookie 字串）'); process.exit(1); }
if (!fs.existsSync(DATA)) { console.error('找不到 ' + DATA); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const jitter = base => base + Math.random() * 800;

async function req(url, asBuffer = false, attempt = 1) {
  try {
    const r = await fetch(url, { headers: { Cookie: COOKIE, 'User-Agent': 'Mozilla/5.0', Referer: BASE + '/benefit_authorized_store.php' }, redirect: 'follow' });
    if (r.status === 429) {
      if (attempt > 3) throw new Error('429 rate-limited, giving up');
      console.log(`  429 限流，冷卻 90s 後重試 (${attempt}/3)`);
      await sleep(90000 * attempt);
      return req(url, asBuffer, attempt + 1);
    }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return asBuffer ? Buffer.from(await r.arrayBuffer()) : await r.text();
  } catch (e) {
    if (attempt > 3) throw e;
    await sleep(3000 * 2 ** attempt);
    return req(url, asBuffer, attempt + 1);
  }
}

function htmlToText(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '') // 評價元件藏在註解裡，必須先移除
    .replace(/<img[^>]+text_to_image\.php\?data=([^"'&\s]+)[^>]*>/gi, (_, b64) => {
      try { return '\n' + Buffer.from(decodeURIComponent(b64), 'base64').toString('utf8') + '\n'; } catch { return ''; }
    })
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .split('\n').map(s => s.trim()).join('\n');
}

/** 取 HTML 中「◎折扣內容」到下一個區段之間的原始片段（用來找內嵌圖） */
function discountHtmlSlice(html) {
  const start = html.indexOf('折扣內容');
  if (start < 0) return '';
  let end = html.length;
  for (const marker of ['優惠附件', '商店說明', '分享文', '回上一頁']) {
    const i = html.indexOf(marker, start + 10);
    if (i > 0 && i < end) end = i;
  }
  return html.slice(start, end);
}

function parseDetail(html) {
  const txt = htmlToText(html);
  const g = l => { const m = txt.match(new RegExp(l + '\\s*[:：]\\s*([^\\n]+)')); return m ? m[1].trim() : ''; };
  // v2：邊界加入「分享文」，並把殘留的「通報」行清掉
  const dm = txt.match(/◎折扣內容([\s\S]*?)(◎優惠附件|◎商店說明|分享文|回上一頁)/);
  const ds = txt.match(/◎商店說明([\s\S]*?)(分享文|回上一頁|$)/);
  const clean = t => (t || '').split('\n').filter(l => l.trim() !== '通報').join('\n').trim();
  const atts = [...html.matchAll(/https?:\/\/mgr\.benefit\.com\.tw\/store\/redirect\.php\?[^"'\s]+/g)].map(m => m[0].replace(/&amp;/g, '&'));
  // 內嵌折扣圖：折扣內容區段裡的 <img>
  const slice = discountHtmlSlice(html);
  const inlineImgs = [...slice.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)]
    .map(m => m[1].replace(/&amp;/g, '&'))
    .filter(src => !/logo|icon|btn|menu|nav|banner/i.test(src));
  return {
    a: g('店家地址'), p: g('店家電話'), w: g('店家網址').split('?')[0], c: g('合約期間'),
    d: clean(dm ? dm[1] : ''), s: clean(ds ? ds[1] : ''),
    attUrls: [...new Set(atts)],
    inlineImgs: [...new Set(inlineImgs)],
  };
}

(async () => {
  const stores = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const ids = Object.keys(stores);
  const todo = ids.filter(id => stores[id]._v !== VERSION);
  console.log(`共 ${ids.length} 家，本輪需處理 ${todo.length} 家（v${VERSION} 全量重新解析）`);
  let n = 0;
  for (const id of todo) {
    n++;
    const s = stores[id];
    const url = `${BASE}/benefit_authorized_store_content.php?store=${id}&storename=&kind=0&city=${encodeURIComponent('台中市')}&pageno=1&page_start=0&order_by=0&location=2`;
    console.log(`[${n}/${todo.length}] store=${id} ${s.name || ''}`);
    let html;
    try { html = await req(url); } catch (e) { console.log('  明細失敗: ' + e.message); continue; }
    if (html.length < 1000) { console.log('  回應異常（可能被登出/限流），略過'); continue; }
    const det = parseDetail(html);
    Object.assign(s, { a: det.a || s.address, p: det.p, w: det.w, c: det.c,
      address: det.a || s.address, phone: det.p || s.phone, website: det.w || s.website,
      contract: det.c || s.contract, discount: det.d, description: det.s });

    const dir = path.join(FILES_DIR, id);

    // 1) 簽章附件（PDF/JPG）
    if (det.attUrls.length) {
      fs.mkdirSync(dir, { recursive: true });
      s.att = s.att || [];
      for (const u of det.attUrls) {
        const fname = decodeURIComponent((u.match(/file=([^&]+)/) || [])[1] || ('att_' + Date.now()));
        const fp = path.join(dir, fname);
        if (fs.existsSync(fp) && fs.statSync(fp).size > 0) continue;
        await sleep(jitter(2500));
        try {
          const buf = await req(u, true);
          fs.writeFileSync(fp, buf);
          if (!s.att.some(x => x.file === fname)) s.att.push({ label: '優惠附件', file: fname });
          console.log(`  ⬇ 附件 ${fname} (${Math.round(buf.length / 1024)} KB)`);
        } catch (e) { console.log(`  附件失敗 ${fname}: ${e.message}`); }
      }
    }

    // 2) 內嵌折扣圖
    if (det.inlineImgs.length) {
      fs.mkdirSync(dir, { recursive: true });
      s.att = s.att || [];
      for (const src of det.inlineImgs) {
        let abs;
        try { abs = new URL(src, BASE + '/').href; } catch { continue; }
        const fname = 'inline-' + (abs.split('?')[0].split('/').pop() || 'img');
        const fp = path.join(dir, fname);
        if (fs.existsSync(fp) && fs.statSync(fp).size > 0) continue;
        await sleep(jitter(1500));
        try {
          const buf = await req(abs, true);
          if (buf.length < 500) continue; // 太小的多半是 spacer
          fs.writeFileSync(fp, buf);
          if (!s.att.some(x => x.file === fname)) s.att.push({ label: '折扣內容圖', file: fname });
          console.log(`  ⬇ 內嵌圖 ${fname} (${Math.round(buf.length / 1024)} KB)`);
        } catch (e) { console.log(`  內嵌圖失敗 ${fname}: ${e.message}`); }
      }
    }

    s._v = VERSION;
    fs.writeFileSync(DATA, JSON.stringify(stores, null, 1));
    await sleep(jitter(2500));
  }
  console.log('完成。附件與內嵌圖在 files/，資料在 data/stores.raw.json');
  console.log('下一步：node scraper/convert.js 轉圖 → cd server && SEED_KEY=... node src/seed-remote.js');
})();
