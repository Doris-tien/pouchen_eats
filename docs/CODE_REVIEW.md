# Code Review — 2026-08-20

範圍：`server/src/**`、`scraper/**`、`src/app/**`、部署設定檔。
標註 ✅ 的項目本次已修好並通過編譯／實測；其餘為建議或已評估後決定不動。

---

## 必修（已全部修正 ✅）

| # | 位置 | 問題 | 處理 |
|---|---|---|---|
| 1 | `server/src/auth.js` rate limit | 每 IP 15 分鐘 20 次**含成功請求**。公司同事共用同一組對外 IP（NAT），大家同一天啟用帳號時全辦公室會一起被鎖。 | ✅ 改為 `max: 30` + `skipSuccessfulRequests: true`，只計失敗次數；正常使用者不會再被鎖，暴力破解仍受限。 |
| 2 | `server/src/*.js` async 路由 | Express 4 不接手 async handler 的錯誤 → DB 連線失敗變成 unhandledRejection，**整個進程崩潰**（前端看到 502，且 Render/Cloud Run 自動重啟後 health 又正常，極難診斷）。 | ✅ 新增 `util.js` 的 `ah()` 包裝全部 7 個 async 路由；`isDbDown()` 判斷後回 503 明確訊息；`index.js` 加 `unhandledRejection` / `uncaughtException` 防線。沙箱實測：DB 掛掉時回 503 且進程存活。 |
| 3 | `src/app/core/api.interceptor.ts` | 冷啟動退避太短（1/2/4 秒，4 次嘗試 7 秒內打完），完全等不到當時 Render 約 50 秒的冷啟動 → 使用者只看到 504 失敗。 | ✅ 退避改 `[3,6,10,15,20,20]` 秒、timeout 30 秒；並在 `AppComponent` 啟動時 `warmUp()` 預熱後端。（後續已遷移 Cloud Run，冷啟動降到 1–3 秒，此機制成為保險。） |
| 4 | `server/src/stores.js` 關鍵字查詢 | 使用者輸入 `(`、`*`、`[` 等 regex 特殊字元會讓 MongoDB 查詢出錯。 | ✅ 加入 `escRe()` 跳脫；並把 `description` 也納入搜尋欄位。 |
| 5 | `server/src/stores.js` `/meta` | 行政區／類別數量沒有跟著當前篩選連動（選「食品餐飲」時西屯區仍顯示全類別的 107 家，實際只有 19 家）。 | ✅ 改為 faceted 計數：類別數量套用行政區＋關鍵字、行政區數量套用類別＋關鍵字；前端 `meta()` 改為隨篩選重新查詢。 |
| 6 | `src/app/pages/store-list` 無限捲動 | IntersectionObserver 只在「進入視窗瞬間」觸發，載到 40 筆後哨兵仍在畫面內就不再觸發 → 卡住，使用者以為資料只有 40 筆。 | ✅ 改為捲到底才載下一批（一次 30 筆），並加「載入更多」按鈕作為後備、顯示「共 N 家（已顯示 M）」。 |
| 7 | `ngsw-config.json` | dataGroups 只寫相對路徑 `/api/**`，但 API 已改為跨網域絕對網址 → Service Worker 完全不會快取 API，離線功能失效。 | ✅ 補上 `https://**.run.app/api/**` 樣式。 |
| 8 | `server/src/importer.js:37` | 計數表達式 `upsertedCount + modifiedCount + matchedCount - modifiedCount` 冗餘難懂。 | ✅ 簡化為 `upsertedCount + matchedCount` 並加註解。 |

---

## 已補強（本次一併處理 ✅）

| 位置 | 內容 |
|---|---|
| `server/src/index.js` | ✅ 新增 `SIGTERM` 優雅關閉（Cloud Run 縮容前會送 SIGTERM，原本會直接砍斷進行中的請求）。 |
| `server/src/index.js` | ✅ 新增 `/api/ready`：實際 ping 資料庫。原本只有 `/api/health` 不碰 DB，會出現「服務健康但資料庫掛掉」的盲區。 |
| `src/app/app.component.ts` | ✅ 新增 PWA 更新提示：已安裝 PWA 的同事若不關閉 app 會一直停在舊版，現在偵測到新版會顯示「有新版本可用 / 立即更新」。 |
| `src/app/core/auth.service.ts` | ✅ 登出時清除列表快照，避免換人登入看到上一位的瀏覽狀態。 |
| `server/src/auth.js` | ✅ JWT 有效期 7 天 → 30 天（內部工具、低風險，減少重複登入）。 |
| `store-list.component.ts` | ✅ chips 容器的 `role="tablist"` 是錯誤的 ARIA（那些不是分頁），改為 `role="group"` + `aria-label`。 |

---

## 追加修正（2026-08-20 實測後）

**捲動位置還原無效**（實測返回列表仍停在最上面）。原因有三層，一併處理：

1. `app.config.ts` 的 `scrollPositionRestoration: 'enabled'` 會在導覽時搶著捲動，把我們的還原結果蓋掉
   → ✅ 改為 `'disabled'`，捲動完全自己管；明細頁改為自行 `scrollTo(0,0)`。
2. 在 `ngOnDestroy` 才讀 `window.scrollY`，該時點位置可能已被歸零 → 存到 0
   → ✅ 改為 scroll 事件持續追蹤 `lastScrollY`（passive listener），快照存追蹤值。
3. 還原瞬間卡片尚未排版完、文件高度不足，`scrollTo` 會被瀏覽器夾到當前最大值（看起來就是停在頂端）
   → ✅ 改為每一影格重試（最多 60 次 ≈ 1 秒），直到實際位置到位或文件本來就沒那麼長。
4. 另外設 `history.scrollRestoration = 'manual'`，避免瀏覽器原生還原機制介入。
5. 換篩選條件時明確回到頂端（視為新一輪瀏覽）。

還留了一行 `console.debug('[pe] 還原捲動位置', …)`，DevTools 開 Verbose 可看到「目標／實際／嘗試次數」，方便日後排查。

## 後續調整（依需求變更）

- **密碼規則放寬**：由「英文+數字+符號」改為「8–16 字元，至少含英文與數字」（符號可用但非必要）。
  regex 已用 8 組樣本驗證（`abcd1234` ✓、`abcdefgh` ✗、`12345678` ✗、超過 16 字 ✗）。
- **「記住密碼」改存 localStorage**（使用者決定，接受安全取捨）：
  - 預設**不勾選**，需使用者自行勾選；勾選時 UI 明確顯示「密碼會存在這台裝置的瀏覽器中，公用電腦請勿勾選」。
  - 以 base64 遮蔽存放——**這不是加密**，能操作該電腦或開 DevTools 的人皆可還原；已在程式碼註解中寫明取捨理由（站內為公司福利資訊、敏感度低）。
  - 主動登出時會清除已儲存的密碼（工號保留）。
  - 使用者若不想存在網站，仍可改用瀏覽器原生密碼管理員（表單 autocomplete 屬性維持正確）。

## 建議（未修，需你決定）

1. **`data/*.json` 已被 git 追蹤**（`data/taichung_817.json`、`stores.raw.backup.json`、`debug_107183.html`）。
   Repo 已確認是 **Private**，所以沒有對外洩漏；但這些是產生物，會讓 repo 逐漸變大。想清乾淨：
   ```bash
   git rm --cached data/taichung_817.json data/stores.raw.backup.json data/debug_107183.html
   echo 'data/' >> .gitignore   # 或逐一列出
   git commit -m "移除產生物追蹤"
   ```
   `public/assets/img/**`（優惠內容圖，約 2000 個檔案）同理；但若移出 git，換電腦時需重跑 `convert.js` 才能重建，取捨你決定。

2. **`uncaughtException` 只記錄不退出**：嚴格來說進程狀態可能已損壞，標準做法是記錄後重啟。這裡刻意選擇不退出，因為對這個內部工具而言「短暫異常但服務還在」優於「整站 502」。若之後發生難解的怪異行為，可以把它改成記錄後 `process.exit(1)` 讓 Cloud Run 重啟乾淨實例。

3. **`/api/stores` 沒有 rate limit**：拿到有效 token 就能無限查詢。因辦公室共用 IP，加 IP 層級限制反而容易誤傷全辦公室，故未加。若日後要加，建議以「使用者工號」為鍵而非 IP。

4. **`admin` 端點以 JWT_SECRET 當共享金鑰**：實作有用 `timingSafeEqual` 做等時比較，對內部工具足夠。若要更嚴謹，可改為獨立的 `SEED_KEY` 環境變數，與 JWT 簽章金鑰分離（換其中一個不影響另一個）。

5. **爬蟲缺少「原站改版偵測」**：若原站 HTML 結構變更，腳本會安靜地抓到空資料。建議在 `fetch-text.js` 收尾加一個檢查：若本輪成功率低於 80% 就明顯警告（目前只印統計數字）。

---

## 評估後認為不需修改的部分

- **`db.js` 連線快取**：`clientPromise` 快取在模組層，冷啟動只連一次；失敗時會把 promise 歸零讓下次重試，避免「一次失敗永久壞掉」。寫法正確。
- **`stores.js` 路由順序**：`/`、`/meta`、`/:id` 順序正確——若 `/:id` 在 `/meta` 之前，`meta` 會被當成 id 吃掉。
- **`convert.js` 用檔頭（magic bytes）判斷型別**而非副檔名：正確且必要，因為原站的折扣圖副檔名是 `.php` 但內容是 PNG。
- **`fetch-text.js` 的 base64 還原**：原站用 `text_to_image.php?data=<base64>` 把折扣文字轉成圖片防複製，從 `data` 參數解碼還原文字是正解，比 OCR 精準。
- **前端 `apiBase` 抽到 environment**：dev 走 proxy、prod 打絕對網址，切換乾淨。
- **JWT 存 localStorage**：對純內部工具、無 XSS 注入面（無 `innerHTML`、無第三方腳本）的情境可接受。若日後開放範圍變大，再考慮改 httpOnly cookie + CSRF token。
- **`Dockerfile`**：多階段建置、`--omit=dev`、非 root 使用者、精簡 `node:20-slim`——冷啟動與安全性都合理。

---

## 本次修改後的驗證

- `node --check` 全數通過（server/src 全部檔案）。
- `ng build` 正式版建置成功；確認 Cloud Run 網址已內嵌、`ngsw.json` dataGroups 共 6 條樣式。
- 沙箱實測 DB 中斷情境：回 503 `DB_UNAVAILABLE`、進程存活、後續請求正常。
- 線上實測：`/api/admin/stats` 回 `{stores:817, active:817, users:3}`，回應 576ms。
