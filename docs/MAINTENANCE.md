# 維護手冊

架構圖見 [architecture.png](architecture.png)。部署與初次設定見 [../DEPLOY.md](../DEPLOY.md)。

---

## 1. 例行工作一覽

| 工作 | 頻率 | 大約耗時 |
|---|---|---|
| 更新商店資料（原站有新店家／優惠變動） | 建議每月一次 | 40–60 分鐘（多為等待） |
| 新增使用者（新同事） | 隨時 | 2 分鐘 |
| 重設忘記密碼的同事 | 隨時 | 1 分鐘 |
| 檢查合約到期下架 | 隨資料更新自動處理 | — |
| 確認 Atlas 白名單仍是永久 0.0.0.0/0 | 每季 | 1 分鐘 |
| 確認 GCP 帳單為 $0 | 每月 | 1 分鐘 |

---

## 2. 更新商店資料（完整流程）

原站沒有 API，資料靠爬取，因此需要人工啟動。全程在專案根目錄執行。

### 步驟 0：取得原站登入 Cookie
1. 瀏覽器登入 https://pouchen.benefit.com.tw
2. F12 → Application → Cookies → `https://pouchen.benefit.com.tw`
3. 複製 `PHPSESSID` 的值

> Cookie 可寫在專案根目錄 `.env` 的 `PE_COOKIE=...`（該檔不進 git），或用環境變數帶。Session 很容易過期，中途失敗就重新取一次再跑（腳本會自動續跑）。

### 步驟 1：重抓完整店家清單（確認有無新店家）
原站台中目前共 **817 家 / 52 頁**。列表頁**不能**用 GET 抓（會被強制登出），要用 POST 分頁。
在已登入的原站分頁開 F12 Console 貼上：

```javascript
(async () => {
  const acc = {};
  for (let p = 1; p <= 60; p++) {
    const body = 'store=&storename=&kind=&city=' + encodeURIComponent('台中市') +
                 '&pageno=' + p + '&page_start=&order_by=0&location=2';
    const r = await fetch('benefit_authorized_store.php', { method:'POST', credentials:'include',
      headers:{'Content-Type':'application/x-www-form-urlencoded'}, body });
    const html = await r.text();
    if (html.length < 1500) { console.log('page', p, '異常，停止'); break; }
    const d = document.createElement('div'); d.innerHTML = html;
    let added = 0;
    d.querySelectorAll('.store_item').forEach(item => {
      const a = item.querySelector("a[href*='store_go']"); if (!a) return;
      const id = (a.getAttribute('href').match(/\d+/) || [])[0]; if (!id || acc[id]) return;
      const L = item.innerText.split('\n').map(s => s.trim()).filter(Boolean);
      acc[id] = { id, category:L[0]||'', district:(L[1]||'').replace('台中市',''), name:L[2]||'', phone:L[3]||'' };
      added++;
    });
    console.log('page', p, '+', added, '累計', Object.keys(acc).length);
    if (added === 0) break;                       // 連續無新增 = 到底了
    await new Promise(z => setTimeout(z, 400));
  }
  const blob = new Blob([JSON.stringify(acc)], { type:'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'taichung_all.json'; a.click();
  console.log('完成，共', Object.keys(acc).length, '家');
})();
```

下載的 `taichung_all.json` 放到 `data/`，然後比對並合併新店家骨架：

```bash
node -e "
const fs=require('fs');
const nu=JSON.parse(fs.readFileSync('./data/taichung_all.json','utf8'));
const d=JSON.parse(fs.readFileSync('./data/stores.raw.json','utf8'));
let add=0;
for(const [id,s] of Object.entries(nu)){
  if(d[id])continue;
  d[id]={id,name:s.name,category:s.category,district:s.district,phone:s.phone,
    address:'',website:'',contract:'',discount:'',description:'',att:[],images:[]};
  add++;
}
fs.writeFileSync('./data/stores.raw.json',JSON.stringify(d,null,1));
console.log('新增',add,'家骨架，總計',Object.keys(d).length);
"
```

### 步驟 2：抓明細（文字＋附件）
```bash
# 只想更新新店家 → 直接跑（腳本會跳過已標記 _t:3 的）
node scraper/fetch-text.js    # PE_COOKIE 可寫在根目錄 .env，或照舊用環境變數帶

# 想全部重抓（例如懷疑優惠內容有變動）→ 先清掉版本標記
node -e "const fs=require('fs');const d=JSON.parse(fs.readFileSync('./data/stores.raw.json','utf8'));Object.values(d).forEach(s=>delete s._t);fs.writeFileSync('./data/stores.raw.json',JSON.stringify(d,null,1));console.log('已重置，下次全量重抓')"
node scraper/fetch-text.js
```

### 步驟 3：附件轉圖
```bash
cd scraper && node convert.js && cd ..
```
需要 `brew install poppler` 與 `scraper/` 內 `npm i sharp`（只需裝一次）。
失敗清單會寫進 `scraper/convert-failed.log`。

### 步驟 4：上傳到資料庫
```bash
cd server && node src/seed-remote.js && cd ..    # SEED_KEY 自動讀 .env（專案根目錄）
```
完成會印出 `資料庫現況: { stores: N, active: N, users: N }`。

### 步驟 5：若圖片有更新，重新部署前端
```bash
npm run build && firebase deploy --only hosting
```

### 步驟 6：驗收
```bash
# 檢查資料品質（無雜訊、欄位齊全）
node -e "
const d=require('./data/stores.raw.json');const v=Object.values(d);
const RE=/分享文|痞客邦|給予評價|送出評價/;
console.log({總數:v.length,缺折扣:v.filter(s=>!s.discount).length,
缺地址:v.filter(s=>!s.address).length,殘留雜訊:v.filter(s=>RE.test((s.discount||'')+(s.description||''))).length});
"
```
再到網站上隨機點幾家，對照原站確認內容正確。

---

## 3. 使用者管理

### 查看名單與啟用狀態
```bash
cd server && node src/manage-users.js list    # SEED_KEY 自動讀 .env（專案根目錄）
```
會列出每個人的工號、姓名、身分、是否已啟用、最後登入時間。

### 同事忘記密碼 → 重設
```bash
cd server && node src/manage-users.js reset 10001830
```

做了什麼：清除該工號的密碼，帳號回到「未啟用」狀態。
接著請該同事到網站點「**首次使用？啟用帳號**」，用同一組工號設定新密碼即可。

設計說明與注意事項：
- **不會產生臨時密碼**：刻意如此，避免用訊息或口頭傳遞密碼。
- **工號不可變更**：工號是身分識別，只有密碼可以重設。
- **已登入的裝置不會被登出**：JWT 是無狀態的，他手機上的登入狀態最多還有效 30 天。
  若需要強制所有人重新登入，只能更換 `JWT_SECRET`（全體同事都要重登，且 `SEED_KEY` 要同步更新）。
- 若他曾勾選「記住密碼」，請提醒取消勾選或清除瀏覽器資料，否則會自動填入舊密碼而登入失敗。

### 也可以直接在 Atlas 手動操作
Database → Browse Collections → `pouchen_eats` → `users` → 用 `{ empNo: "10001830" }` 篩選
→ 編輯該筆 → 刪掉 `passwordHash` 欄位 → Update。效果與上面的指令相同。

---

## 3.5 刷新餐飲類價位／評分（Google Places）

```bash
# 金鑰放在專案根目錄 .env（PLACES_KEY），腳本會自動讀取
node scraper/places-enrich.js              # 增量（只補沒處理過的店）
node scraper/places-enrich.js --refresh    # 全部刷新（含營業狀態；走 placeId 不會配錯）
node scraper/places-verify.js              # 離線驗證配對品質
cd server && node src/seed-remote.js && cd ..   # 上傳（SEED_KEY 自動讀 .env（專案根目錄））
```

- 只處理「食品餐飲」類；Google 上沒填價位的店抓不到（正常）。
- 低信心配對會列在 `scraper/places-lowconf.log`，抽查發現配錯就刪掉該店的 `placeId` 欄位重跑。
- 用量遠低於每月免費額度（$0）；金鑰只放環境變數，不要寫進檔案。
- 建議跟每月資料更新一起跑（Google 條款建議 Places 快取不超過 30 天）。

## 3.6 更新版本履歷

編輯 `src/app/core/changelog.ts`，在陣列最前面加一筆（version/date/items），
然後 `npm run build && firebase deploy --only hosting`。

## 4. 新增使用者

編輯**專案根目錄**的 `users.csv`（格式 `工號,姓名[,role]`，`role` 填 `admin` 才有管理身分）：

```
工號,姓名
10001830,田雅奇,admin
10002267,李仁傑
10009999,王小明
```

（第一行標題可留可不留，會自動略過。）

然後匯入——`--users-only` 表示只送名單、不重傳 817 家商店資料，快很多：

```bash
cd ~/Documents/03_Highly_Confidentail/pouchen_eats/server
node src/seed-remote.js --users-only    # SEED_KEY 自動讀 .env（專案根目錄）
```

匯入後確認：
```bash
node src/manage-users.js list
```

- 名單可以累加，重跑很安全：**已啟用的人密碼不會被重設**。
- 新同事第一次進網站要點「首次使用？啟用帳號」自行設定密碼。
- 不在名單內的工號會看到「此工號不在名單內」。

---

## 5. 常見狀況排查

| 症狀 | 最可能原因 | 處理 |
|---|---|---|
| 全站顯示「資料庫暫時連線不上」（503） | Atlas 白名單過期或被移除 | Atlas → Network Access 補上**永久** 0.0.0.0/0 |
| 登入很久才回應（首次） | Cloud Run 冷啟動（1–3 秒）或 Atlas 首次連線 | 正常，前端會顯示「喚醒服務中」 |
| 登入回 502 且反覆 | 後端崩潰 | 看 Cloud Run 日誌；程式已有防護，若仍發生請把日誌貼給 Claude |
| 顯示「嘗試次數過多」 | 15 分鐘內失敗登入超過 30 次（同辦公室共用 IP） | 等 15 分鐘；密碼忘記的話請該同事確認工號與密碼規則 |
| 爬蟲回 429「安全檢測控制中心」 | 原站 WAF 限流 | 停 3–5 分鐘再跑，腳本會自動冷卻重試 |
| 爬蟲每筆都「回應異常」 | Cookie 過期 | 重新登入原站取新的 PHPSESSID |
| 同事看到的是舊版網站 | PWA 快取舊版本 | 現在會出現「有新版本可用」提示，點「立即更新」即可 |

### 健康檢查端點
```bash
curl https://pouchen-eats-api-742235866384.asia-east1.run.app/api/health   # 服務活著（不碰 DB）
curl https://pouchen-eats-api-742235866384.asia-east1.run.app/api/ready    # 連 DB 也通才回 ok
```

---

## 6. 定期自動化（選配）

目前資料更新**刻意保持手動**，因為需要原站登入 Cookie（會過期，無法自動取得）。
若想降低遺忘風險，建議兩種做法：

1. **行事曆提醒**：每月設一個提醒，照第 2 節跑一次（最實際）。
2. **半自動化**：把步驟 2–4 寫成一個 shell script，只需貼 Cookie 就能一鍵跑完：
   ```bash
   # scripts/update.sh（可自行建立）
   set -e
   : "${PE_COOKIE:?請先設定 PE_COOKIE（或寫在根目錄 .env）}"
   node scraper/fetch-text.js
   (cd scraper && node convert.js)
   (cd server && node src/seed-remote.js)
   npm run build && firebase deploy --only hosting
   ```

不建議把 Cookie 存檔做全自動排程：Cookie 短效、且原站有 WAF，自動化失敗時無人察覺反而更糟。

---

## 7. 重要注意事項

- **Atlas 白名單不要設效期**：這是唯一會讓整站掛掉的設定。
- **JWT_SECRET 不要隨意更換**：換了所有人要重新登入，且 `SEED_KEY` 也要同步更新。
- **`data/`、`files/`、`.env` 不要提交到 git**（`.env` 已在 .gitignore；`data/*.json` 目前有被追蹤，repo 為 private 所以風險可控，想清乾淨可執行 `git rm --cached data/*.json`）。
- **max-instances=1 不要調高**：這是防止費用失控的主要防線。
- 圖片與資料的唯一完整副本在**你的電腦**（`files/`、`data/`）。建議定期複製到公司雲端硬碟或外接備份。
