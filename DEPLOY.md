# 部署步驟（Cloud Run 後端 + Firebase Hosting 前端）

**架構**
- 前端：Firebase Hosting，專案 `pouchen-eats` → https://pouchen-eats.web.app
- 後端：Cloud Run，**同一個專案** `pouchen-eats`（專案編號 311379965756，帳單綁在這個），服務名稱 `pouchen-eats-api`
- 資料庫：MongoDB Atlas M0

> 2026-12-13 已把後端從舊的 `pouchen-eats-api` 專案合併到 `pouchen-eats`（舊專案已解除帳單、不再使用）。
> 前端目前仍直接打 Cloud Run 網址，跨網域由 server 的 CORS（放行 `*.web.app` / `*.firebaseapp.com`）處理。
> Maps Embed 與 Places 的 API 金鑰也改建在 `pouchen-eats` 專案。

---

## A. 一次性設定

### A1. Atlas 白名單（沒設好整站會 503）
Atlas → Security → **Network Access** → **+ ADD IP ADDRESS** → **ALLOW ACCESS FROM ANYWHERE (0.0.0.0/0)**
⚠️ **不要設效期**（2026-08-20 就是因為用了一天效期的臨時白名單，到期後整站掛掉）。

### A2. 指向正確專案 + 啟用 API
```bash
gcloud auth login
gcloud config set project pouchen-eats            # ← 前後端都在這個專案
gcloud services enable run.googleapis.com artifactregistry.googleapis.com cloudbuild.googleapis.com
```

### A3. 建立密鑰（Secret Manager）
```bash
gcloud services enable secretmanager.googleapis.com

printf '%s' '<Atlas 連線字串，含新密碼>' | gcloud secrets create pe-mongodb-uri --data-file=-
printf '%s' '<與 .env（專案根目錄） 相同的 JWT_SECRET>' | gcloud secrets create pe-jwt-secret --data-file=-

# 讓 Cloud Run 的服務帳戶能讀密鑰
for S in pe-mongodb-uri pe-jwt-secret; do
  gcloud secrets add-iam-policy-binding $S \
    --member="serviceAccount:311379965756-compute@developer.gserviceaccount.com" \
    --role=roles/secretmanager.secretAccessor
done
```

### A4. 費用防線
`max-instances=1` 已寫在部署指令；另外到 GCP Console → 帳單 → 預算與快訊 → 建立預算 **1 USD**、通知 100%。
（用量遠低於 Cloud Run 永久免費額度，實際應為 $0。預算警示只會通知不會斷電，真正的防線是 max-instances。）

---

## B. 部署後端（Cloud Run）
```bash
cd ~/Documents/03_Highly_Confidentail/pouchen_eats
gcloud run deploy pouchen-eats-api \
  --source server \
  --project pouchen-eats \
  --region asia-east1 \
  --allow-unauthenticated \
  --min-instances 0 --max-instances 1 \
  --memory 512Mi --cpu 1 --concurrency 80 --timeout 60 \
  --set-env-vars MONGODB_DB=pouchen_eats \
  --set-secrets MONGODB_URI=pe-mongodb-uri:latest,JWT_SECRET=pe-jwt-secret:latest
```

**部署完成後**，指令會印出 Service URL。核對它是否等於
`https://pouchen-eats-api-311379965756.asia-east1.run.app`
- 一樣 → 什麼都不用改。
- 不一樣 → 把實際網址填進這三個檔案：
  - `src/environments/environment.prod.ts` 的 `apiBase`
  - `proxy.cloud.conf.json` 的 `target`
  - `server/src/seed-remote.js` 的預設 API（或改用 `SEED_API` 環境變數）

驗證：`curl <Service URL>/api/health` → `{"ok":true}`

## C. 部署前端（Firebase Hosting）
```bash
npm run build
firebase deploy --only hosting          # 若問專案，選 pouchen-eats
```
開 https://pouchen-eats.web.app 登入測試。

## D. 收尾
- Render 服務先 **Suspend**（Render → Settings → Suspend），觀察幾天穩定後再刪。
- 用不到的空專案可刪：`analytical-yen-470501-u1`、`gen-lang-client-0405294955`、`gen-lang-client-0637032882`、`arucount-a6da9`。
  ⚠️ **不要刪** `arupakakunweb`（網站還活著）。刪除後會有約 30 天「待刪除」期，期間仍占用配額。

---

## 日常維護

### 更新資料
```bash
PE_COOKIE='PHPSESSID=...' node scraper/fetch-text.js   # 明細+文字+附件（台中 817 家）
cd scraper && node convert.js && cd ..                  # 附件轉 WebP
cd server && SEED_KEY='<JWT_SECRET>' node src/seed-remote.js && cd ..
npm run build && firebase deploy --only hosting          # 圖片有更新才需要
```

### 新增使用者
`users.csv`（`工號,姓名[,role]`）加人 → 重跑 `seed-remote.js`。已啟用者密碼不受影響。

### 本機開發
```bash
npm run start:cloud     # 前端 :4200，/api 轉發到 Cloud Run（公司網路擋 27017，不要本機直連 Atlas）
```
