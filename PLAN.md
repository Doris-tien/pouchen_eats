# Pouchen Eats — 台中特約商店查詢網站 計劃書

> 目標：取代現有難用的特約商店查詢網站，自建一個快速、行動優先、可安裝（PWA）的台中市特約商店查詢站。
> 撰寫日期：2026-08-18

---

## 1. 資料來源分析（已完成現場勘查）

來源：`https://pouchen.benefit.com.tw/benefit_authorized_store.php`（需登入，Session Cookie 驗證）

### 1.1 列表頁
- 「全部特約商店」`?location=2` 提供縣市篩選，選「台中市」後共 **20 頁 × 每頁 16 筆 ≈ 320 家**。
- 列表欄位：特約類別、行政區（如台中市西屯區）、店名、電話。
- 每筆透過 `store_go('<store_id>')` 進入明細，store_id 為純數字（如 107183、151218）。
- 特約類別固定 10 種：食品餐飲、衣著配件、住屋居家、行車運輸、育才學術、樂在休閒、醫療保健、百貨購物、資訊通信、其他（對應 kind=1~10）。

### 1.2 明細頁
- **GET 網址即可存取**：`benefit_authorized_store_content.php?store=<id>`（其餘參數可省略），爬蟲實作簡單。
- 欄位：
  | 欄位 | 說明 | 備註 |
  |---|---|---|
  | 店名 | 頁面標題 | 必有 |
  | 店家地址 | 文字 | 必有，可推行政區 |
  | 店家電話 | 文字 | 必有 |
  | 店家網址 | 外部連結 | 可能為空 |
  | 合約期間 | 起迄日期 | 格式不一致（`2026-03-02 ~ 2026-12-31`、`2025-12-18 ~ 2026/12/31`），需正規化 |
  | 折扣內容 | 純文字多行，部分店家為內嵌圖（700px 寬 PNG，約 12–40 KB） | 核心資料 |
  | 優惠附件 | PDF 或 JPG（抽樣：PDF 64 KB、JPG 1398×1156 379 KB） | 0~N 個，經 `mgr.benefit.com.tw/store/redirect.php` 簽章網址（帶 expires+token）下載，**須在爬取當下下載**，網址無法保存重用 |
  | 商店說明 | 純文字 | 可能為空 |
  | 分享文 | 外部部落格連結 | 不採用 |
  | Google 地圖 | 內嵌地圖 | 自行以地址重建即可 |

### 1.3 爬取注意事項
- 需帶登入後的 Cookie；建議由瀏覽器複製 session cookie 給爬蟲腳本使用。
- 禮貌性節流（每請求間隔 1–2 秒），320 家 + 附件約 30–60 分鐘可完成。
- 合約有到期日 → 資料會過期，爬蟲要做成**可重跑**（upsert by store_id），之後可定期更新。

---

## 2. 系統架構（零成本 GCP 方案）

```
使用者(手機/PC)
  Browser/PWA
      │
      ▼
┌─ Firebase Hosting（Spark 免費方案，自帶 HTTPS + *.web.app 網域）─┐
│   ├─ /              → Angular 靜態檔（PWA, lazy loading）        │
│   ├─ /assets/img/** → 店家圖片（WebP，隨前端一起部署）           │
│   └─ /api/**  ──rewrite──▶ Cloud Run（同網域轉發，免 CORS）      │
└──────────────────────────┬───────────────────────────────────────┘
                           ▼
                Cloud Run：Node.js + Express 容器
                （min-instances=0，冷啟動、閒置歸零、免費額度內）
                           │
                           ▼
                MongoDB Atlas M0（免費叢集 512MB，只存文字資料）
```

- **前端**：Angular（standalone components）+ Angular Service Worker（PWA）。路由層級 lazy loading。部署 Firebase Hosting，免費方案自帶 HTTPS 與 `*.web.app` 網域 → **PWA 的 HTTPS 需求直接解決，不用買網域**。
- **圖片**：總量僅約 15–30 MB（WebP），直接放進 Angular build 的 `assets/`，隨 Hosting 部署。Hosting 免費額度：儲存 10 GB、流量 360 MB/天，內部使用綽綽有餘；Hosting CDN 自動快取，另設 `Cache-Control: max-age=31536000, immutable`。
- **後端**：Node.js + Express 打包成容器跑 Cloud Run，`min-instances=0`（scale to zero），沒人用就不計費；冷啟動延遲由前端 retry 機制吸收（見 §7.1）。
- **API 路徑**：用 Firebase Hosting rewrites 把 `/api/**` 轉發到 Cloud Run，前後端同網域 → 免 CORS 設定、JWT 照常運作。
- **資料庫**：MongoDB Atlas M0 免費叢集（512 MB，共享資源）。全部資料為純文字（約 320 筆商店 + 使用者帳號），用量 < 5 MB，遠低於上限。圖片不進資料庫、不放 Atlas。

## 3. 資料模型（MongoDB）

```js
// stores
{
  _id: ObjectId,
  storeId: 151218,                 // 原站 ID，唯一索引
  name: "這一小鍋-台中麗寶店",
  category: "食品餐飲",             // enum 10 類
  district: "后里區",               // 由地址解析，供篩選
  address: "台中市后里區福容路201號1樓",
  phone: "04-25581818",
  website: "https://www.orissic.com/",
  contract: { from: ISODate, to: ISODate },   // 正規化後
  discount: "1.店內用餐享85折優惠…",           // 折扣內容全文
  description: "…",                            // 商店說明
  images: ["/assets/img/151218/att1-p1.webp", …], // PDF 轉出的圖
  location: { type: "Point", coordinates: [lng, lat] },  // 可選：geocode 後支援「附近商店」
  scrapedAt: ISODate,
  active: true                     // 合約過期/歇業可下架
}

// users（預建帳號名單）
{
  _id: ObjectId,
  empNo: "A123456",                // 工號，唯一索引
  name: "…",
  passwordHash: "bcrypt…",         // 首次登入強制設定密碼
  role: "user" | "admin",
  createdAt, lastLoginAt
}
```

索引：`storeId`(unique)、`category`、`district`、`text index(name, discount)` 供關鍵字搜尋、`location`(2dsphere，若做附近功能)。

## 4. API 設計（Express）

| Method | Path | 說明 | 授權 |
|---|---|---|---|
| POST | /api/auth/login | 工號+密碼 → JWT | 公開 |
| POST | /api/auth/activate | 首次登入設定密碼 | 公開 |
| GET | /api/stores | 分頁查詢，query: `category, district, keyword, page, limit` | JWT |
| GET | /api/stores/:storeId | 單店明細 | JWT |
| GET | /api/meta | 類別清單、行政區清單（含各自數量） | JWT |
| GET | /api/stores/nearby | `lat,lng` 附近商店（選配） | JWT |
| POST | /api/admin/import | 觸發/匯入爬蟲資料（選配） | admin |

- JWT 放 `Authorization: Bearer`，有效期 7 天；密碼 bcrypt(cost 10+)。
- Rate limit（express-rate-limit）防止暴力嘗試登入。

## 5. 前端規劃（Angular PWA）

### 頁面（皆 lazy load）
1. **登入頁** `/login` — 工號密碼、首次啟用流程。
2. **商店列表** `/stores` — 預設全部；上方類別 chips + 行政區下拉 + 關鍵字搜尋；無限捲動（IntersectionObserver）取代分頁；卡片顯示店名/類別/區/電話。
3. **商店明細** `/stores/:id` — 店家資訊、一鍵撥號（`tel:`）、外部網址、折扣內容、優惠圖片（lazy loading + lightbox 放大）、內嵌地圖或「用 Google Maps 開啟」連結。
4. **關於/離線頁**（選配）。

### 響應式 / PWA
- Mobile-first；斷點：手機單欄卡片、平板 2 欄、桌面 3 欄。
- `@angular/pwa`：manifest（名稱、icon、standalone 顯示）+ Service Worker。
- 快取策略：App shell 為 prefetch；`/api/meta`、`/api/stores` 用 freshness（timeout 後 fallback 快取）；圖片 performance 策略 + LRU 上限，離線也能看過的店。
- 圖片一律 `loading="lazy"` + `NgOptimizedImage`，WebP、多尺寸 srcset（縮圖/原圖）。

## 6. 資料擷取管線（一次性 + 可重跑）

1. **爬列表**：以登入 cookie 走 `?location=2&city=台中市`，翻 20 頁收集全部 store_id（Node.js + axios + cheerio）。
2. **爬明細**：逐一 GET `benefit_authorized_store_content.php?store=<id>`，解析欄位。
3. **下載附件**（PDF/JPG 混雜，另含內嵌折扣圖）→ **轉圖**：PDF 用 `pdftoppm`（poppler）逐頁轉 PNG，連同 JPG/PNG 一律經 `sharp` 轉 WebP，輸出縮圖(400w)與大圖(1200w)兩種尺寸，存 `assets/img/<storeId>/`。附件網址為簽章連結（expires+token），需即抓即存。
   估算總量：320 家 × 平均 1 檔 × 平均約 100–150 KB ≈ **原始 30–50 MB**，轉 WebP 後約 **15–30 MB**，EC2 本機存放毫無壓力。
4. **正規化**：日期格式統一、由地址切出行政區、（選配）geocoding 取得座標。
5. **寫入 MongoDB**：以 storeId upsert。
6. 產出報告：成功/失敗/無附件清單，人工抽查。

## 7. 部署（GCP 零成本）

### 7.1 Retry 機制（冷啟動對策）
- **前端 Angular HTTP Interceptor**：對 timeout / 網路錯誤 / 502·503·504 自動重試，指數退避 3 次（1s → 2s → 4s），首次請求 timeout 放寬到 15s 以容忍冷啟動；重試期間 UI 顯示「喚醒服務中…」提示而非錯誤。
- **後端 → Atlas 連線**：MongoClient 快取於容器全域（冷啟動只連一次），開 `retryWrites`/`retryReads`，連線失敗以退避重連（最多 3 次）；`serverSelectionTimeoutMS` 設 5s 快速失敗讓前端 retry 接手。
- **縮短冷啟動本身**：容器用 `node:slim` 多階段建置、依賴精簡（Express + mongoose/driver + jsonwebtoken + bcryptjs 即可），啟動時間目標 < 2s；Cloud Run CPU/記憶體用最小規格（512Mi）。

### 7.2 各服務設定
- **Firebase Hosting（Spark 免費）**：`firebase deploy` 部署 Angular build + 圖片；`firebase.json` 設定 `/api/**` rewrite 到 Cloud Run、SPA fallback 到 `index.html`、圖片長快取。
- **Cloud Run**：region 選 `asia-east1`（台灣，離使用者最近）；`min-instances=0`、`max-instances=1`（防失控計費）、concurrency 80；環境變數存 Atlas 連線字串與 JWT secret（用 Secret Manager 或先用 env var）。
- **MongoDB Atlas M0**：region 同樣選 GCP asia-east1；Network Access 需允許 `0.0.0.0/0`（Cloud Run 無固定 IP），靠強密碼 + SCRAM 驗證；資料庫使用者最小權限（readWrite 單一 db）。
- **費用控管**：Cloud Run/Hosting 皆在永久免費額度內（Cloud Run 每月 200 萬請求、Hosting 360 MB/天）；仍需綁定 GCP 帳單帳戶 → **設定預算警示 $1 USD** + max-instances=1 雙保險。
- **備份**：Atlas M0 無自動備份 → 每次爬蟲更新後順手 `mongodump` 存本機；圖片源檔保留在 repo/本機。
- **CI/CD（選配）**：GitHub Actions push 後自動 build Angular → firebase deploy、build image → deploy Cloud Run。

## 8. 開發階段與時程

| 階段 | 內容 | 預估 |
|---|---|---|
| P1 爬蟲 | 列表+明細爬取、PDF轉圖、入庫，拿到完整 320 家資料 | 2–3 天 |
| P2 後端 | Express API、JWT 登入、預建帳號匯入 | 2–3 天 |
| P3 前端 | 列表/明細/登入三頁 + 響應式 | 4–5 天 |
| P4 PWA | Service Worker、manifest、離線快取、安裝測試 | 1–2 天 |
| P5 部署 | Firebase Hosting + Cloud Run + Atlas M0 串接、rewrite、預算警示 | 1 天 |
| P6 驗收 | 手機實測（iOS/Android 安裝 PWA）、資料抽查、修正 | 1–2 天 |

## 9. 風險與注意事項

- **資料時效**：合約到期店家需下架 → 爬蟲設計成可重跑，建議每月手動跑一次更新。
- **來源網站改版**：爬蟲選擇器集中管理，改版時只改 parser。
- **內部資料屬性**：本站資料屬公司福利資訊，建議登入牆 + robots.txt 全擋 + 不對外宣傳網址，降低曝險。
- **PDF 品質**：部分附件可能是掃描檔，轉圖後檔案較大 → WebP 品質 75 + 上限寬 1200px 控制大小。
- **無附件/無折扣文字的店家**：明細頁欄位缺漏是常態，前端所有欄位都要做空值容錯。
- **冷啟動延遲**：scale to zero 代表閒置後首個請求慢 2–5 秒 → 前端 retry + 「喚醒中」提示（§7.1）；若之後覺得體驗差，再評估 min-instances=1（會開始產生少量費用）。
- **免費額度限制**：Hosting 流量 360 MB/天 → 圖片務必 WebP 壓縮 + SW 快取降低重複下載；Atlas M0 共享叢集偶有慢查詢，資料量小影響有限。
- **帳單風險**：Cloud Run 需綁帳單帳戶 → max-instances=1 + 預算警示 $1 雙保險，理論上維持 $0。

## 10. 專案結構（monorepo）

```
pouchen_eats/
├── PLAN.md
├── scraper/          # P1 爬蟲 + PDF 轉圖管線
├── server/           # Express API（含 Dockerfile → Cloud Run）
├── client/           # Angular PWA（build 產物含 assets/img → Firebase Hosting）
└── firebase.json     # Hosting 設定：rewrites(/api→Cloud Run)、快取標頭
```
