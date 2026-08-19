#!/usr/bin/env node
/**
 * pouchen_eats 附件下載 + 明細補爬腳本（在自己電腦執行，Node 18+，無相依套件）
 *
 * 用法：
 *   1. 在瀏覽器登入 pouchen.benefit.com.tw 後，打開 DevTools > Application > Cookies，
 *      複製整串 Cookie（格式如 "PHPSESSID=xxxx; other=yyy"）
 *   2. 執行：
 *      PE_COOKIE='PHPSESSID=xxxx' node scrape.js
 *
 * 輸入：../data/stores.raw.json（由瀏覽器匯出的原始資料）
 * 輸出：
 *   ../data/stores.raw.json（就地補齊缺漏的明細欄位）
 *   ../files/<storeId>/<原始檔名>（優惠附件 PDF/JPG，即抓即存）
 *
 * 特性：
 *   - 節流：每請求間隔 2.5s + 隨機抖動（來源站有 WAF，429 會觸發「安全檢測控制中心」）
 *   - Retry：429/5xx/網路錯誤 指數退避重試 3 次；429 額外冷卻 90 秒
 *   - 可中斷續跑：已存在的附件檔與已完整的明細會自動跳過
 */
const fs = require('fs');
const path = require('path');

const BASE = 'https://pouchen.benefit.com.tw';
const COOKIE = process.env.PE_COOKIE;
const DATA = path.join(__dirname, '..', 'data', 'stores.raw.json');
const FILES_DIR = path.join(__dirname, '..', 'files');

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
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .split('\n').map(s => s.trim()).join('\n');
}

function parseDetail(html) {
  const txt = htmlToText(html);
  const g = l => { const m = txt.match(new RegExp(l + '\\s*[:：]\\s*([^\\n]+)')); return m ? m[1].trim() : ''; };
  const dm = txt.match(/◎折扣內容([\s\S]*?)(◎優惠附件|◎商店說明|回上一頁)/);
  const ds = txt.match(/◎商店說明([\s\S]*?)(分享文|回上一頁|$)/);
  const atts = [...html.matchAll(/https?:\/\/mgr\.benefit\.com\.tw\/store\/redirect\.php\?[^"'\s]+/g)].map(m => m[0].replace(/&amp;/g, '&'));
  return {
    a: g('店家地址'), p: g('店家電話'), w: g('店家網址').split('?')[0], c: g('合約期間'),
    d: dm ? dm[1].trim() : '', s: ds ? ds[1].trim() : '',
    attUrls: [...new Set(atts)],
  };
}

(async () => {
  const stores = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const ids = Object.keys(stores);
  console.log(`共 ${ids.length} 家商店`);
  let n = 0;
  for (const id of ids) {
    n++;
    const s = stores[id];
    const needDetail = !s.a || (!s.d && !s.s && !(s.att && s.att.length));
    const needFiles = true; // 附件一律檢查（簽章連結過期，須從明細頁重新取得）
    if (!needDetail && s._filesDone) continue;

    const url = `${BASE}/benefit_authorized_store_content.php?store=${id}&storename=&kind=0&city=${encodeURIComponent('台中市')}&pageno=1&page_start=0&order_by=0&location=2`;
    console.log(`[${n}/${ids.length}] store=${id} ${s.name || ''}`);
    let html;
    try { html = await req(url); } catch (e) { console.log('  明細失敗: ' + e.message); continue; }
    if (html.length < 1000) { console.log('  回應異常（可能被登出/限流），略過'); continue; }
    const det = parseDetail(html);
    Object.assign(s, { a: det.a || s.a, p: det.p || s.p, w: det.w || s.w, c: det.c || s.c, d: det.d || s.d, s: det.s || s.s });

    // 下載附件（簽章連結即抓即存）
    if (needFiles && det.attUrls.length) {
      const dir = path.join(FILES_DIR, id);
      fs.mkdirSync(dir, { recursive: true });
      s.att = s.att || [];
      for (const u of det.attUrls) {
        const fname = decodeURIComponent((u.match(/file=([^&]+)/) || [])[1] || ('att_' + Date.now()));
        const fp = path.join(dir, fname);
        if (fs.existsSync(fp) && fs.statSync(fp).size > 0) { continue; }
        await sleep(jitter(2500));
        try {
          const buf = await req(u, true);
          fs.writeFileSync(fp, buf);
          if (!s.att.some(x => x.file === fname)) s.att.push({ label: '優惠附件', file: fname });
          console.log(`  ⬇ ${fname} (${Math.round(buf.length / 1024)} KB)`);
        } catch (e) { console.log(`  附件失敗 ${fname}: ${e.message}`); }
      }
    }
    s._filesDone = true;
    fs.writeFileSync(DATA, JSON.stringify(stores, null, 1)); // 隨時落盤，可中斷續跑
    await sleep(jitter(2500));
  }
  console.log('完成。附件在 files/，資料在 data/stores.raw.json');
})();
