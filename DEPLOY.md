# 上線步驟（Render 後端 + Firebase Hosting 前端）

架構：Firebase Hosting（前端，自帶 HTTPS + web.app 網域）→ Render（API）→ MongoDB Atlas。
前端正式版直接打 Render 網址（`environment.prod.ts`），後端 CORS 已放行 `*.web.app` / `*.firebaseapp.com`。

依序執行，每步做完再進下一步。

## 1. 換掉 Atlas 密碼（上線前資安）
1. Atlas → Database Access → 對 `doristien1208_db_user` 按 Edit → Edit Password → 產生新密碼 → Update。
2. Render → pouchen_eats → Environment → 把 `MONGODB_URI` 裡的密碼改成新的 → Save（Render 會自動重新部署）。
3. 本機 `server/.env` 的 `MONGODB_URI` 也同步改新密碼（本機開發才連得到）。

## 2. 推程式碼 → Render 重新部署（讓新 CORS 生效）
```bash
cd ~/Documents/03_Highly_Confidentail/pouchen_eats
git add -A
git commit -m "上線設定：前端環境切換、後端 CORS 放行 Firebase、資料清洗"
git push
```
> 重要：前端部署後靠新版 CORS 才能跨網域呼叫 API，這步一定要先推。
> 等 Render Dashboard 顯示 Live 再往下。用 `https://pouchen-eats.onrender.com/api/health` 確認回 `{"ok":true}`。

## 3. 部署前端到 Firebase Hosting
```bash
npm install -g firebase-tools   # 裝過就跳過
firebase login                  # 用有權限的 Google 帳號

# 初始化（只需一次）：
firebase init hosting
#  - Use an existing project 或 Create a new project（例如 pouchen-eats）
#  - Public directory 輸入： dist/pouchen_eats/browser
#  - Configure as SPA： No（我們已自訂 firebase.json，選 No 不要覆蓋）
#  - 若問要不要覆蓋 firebase.json / index.html：一律 No

npm run build                   # 產生正式版（已內含 Render 網址）
firebase deploy --only hosting
```
完成後會給你一個 `https://<專案>.web.app` 網址，那就是正式站。

## 4. 驗收
- 開 `https://<專案>.web.app` → 用工號登入（首次「啟用帳號」設密碼）。
- 檢查：列表篩選/搜尋、明細折扣文字與圖片、手機版排版。
- 手機用 Chrome/Safari 開 → 「加入主畫面」測 PWA 安裝。
- 首次載入若卡幾十秒是 Render 免費方案在喚醒（會顯示「喚醒服務中」），屬正常。

## 日後更新資料
```bash
PE_COOKIE='PHPSESSID=...' node scraper/fetch-text.js   # 更新文字
PE_COOKIE='PHPSESSID=...' node scraper/scrape.js        # 更新附件
node scraper/convert.js                                 # 轉圖
cd server && SEED_KEY='<Render的JWT_SECRET>' node src/seed-remote.js   # 上傳
npm run build && firebase deploy --only hosting         # 圖片更新才需要重部署前端
```

## 備註
- 圖片（`public/assets/img/`）跟著前端一起部署到 Hosting，Render 不存圖、Atlas 不存圖。
- 若之後要升級體驗：Render 付費方案免休眠，或改回計劃書的 Cloud Run。
- 帳號名單：`users.csv`（`工號,姓名,role`）＋ `seed-remote.js` 會一併匯入；role 填 `admin` 的可日後擴充管理功能。
