# pouchen_eats — 台中特約商店查詢站

寶成台中特約商店查詢（817 家），內部使用、可安裝為 PWA。
正式站：https://pouchen-eats.web.app

## 文件索引

| 文件 | 用途 |
|---|---|
| [docs/architecture.png](docs/architecture.png) | 系統架構圖 |
| [DEPLOY.md](DEPLOY.md) | 初次設定與部署步驟 |
| [docs/MAINTENANCE.md](docs/MAINTENANCE.md) | **例行維護**：更新資料、新增使用者、故障排查 |
| [docs/CODE_REVIEW.md](docs/CODE_REVIEW.md) | Code review 紀錄與待辦建議 |
| [docs/GCP_CLEANUP.md](docs/GCP_CLEANUP.md) | GCP 專案盤點與清理清單 |
| [PLAN.md](PLAN.md) | 最初的規劃書（架構已有調整，以 DEPLOY.md 為準） |
| [scraper/README.md](scraper/README.md) | 爬蟲與原站防護心得 |

## 目錄
```
data/stores.raw.json   原始爬取資料（480 家，不進 git）
files/<id>/            附件原檔 PDF/JPG（scrape.js 下載，不進 git）
scraper/               scrape.js 附件下載、convert.js PDF→WebP
server/                Express API（Cloud Run）
src/ + public/         Angular 19 PWA（專案根目錄，Firebase Hosting）
firebase.json          Hosting 設定（/api rewrite → Cloud Run）
```

## 資料管線（更新資料時重跑）
```bash
# 1. 附件下載（帶登入 cookie，自動節流與續跑）
PE_COOKIE='PHPSESSID=...' node scraper/scrape.js
# 2. 轉圖（需 brew install poppler；scraper/ 內 npm i sharp）
node scraper/convert.js
# 3. 匯入 MongoDB（含使用者名單可加 --users users.csv）
cd server && MONGODB_URI='...' npm run seed
```

## 本機開發
```bash
cd server && npm i && cp ../.env.example ../.env  # 填入 Atlas 連線
npm run dev   # http://localhost:8080/api/health
```

## 部署
```bash
# API → Cloud Run（asia-east1，零成本設定）
gcloud run deploy pouchen-eats-api --source server \
  --region asia-east1 --allow-unauthenticated \
  --min-instances 0 --max-instances 1 --memory 512Mi \
  --set-env-vars MONGODB_DB=pouchen_eats \
  --set-secrets MONGODB_URI=pe-mongodb-uri:latest,JWT_SECRET=pe-jwt-secret:latest

# 前端 → Firebase Hosting
npm run build && firebase deploy --only hosting
```

## 待辦
- [ ] Angular PWA 頁面（列表/明細/登入 + `ng add @angular/pwa` + retry interceptor）
- [ ] scrape.js 補抓「內嵌折扣圖」（部分店家折扣內容是圖片不是文字）
- [ ] GCP 預算警示 $1 + Atlas M0 建立（GCP asia-east1）
