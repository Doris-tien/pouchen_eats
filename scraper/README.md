# Scraper 使用說明

## 檔案
- `scrape.js`：附件下載 + 明細補爬（Node 18+，零相依）。
- 輸入資料 `../data/stores.raw.json`：由 Claude 透過瀏覽器爬取匯出（480 家台中市商店）。

## 執行方式
```bash
# 1. 登入 pouchen.benefit.com.tw 後，從 DevTools 複製 Cookie
# 2. 執行（Cookie 只放在你自己終端機的環境變數，不要提交進 git）
PE_COOKIE='PHPSESSID=你的session' node scraper/scrape.js
```

## 來源網站防護（實測心得，重要）
1. **列表頁不能用 GET 帶參數直接打**——會觸發強制登出（整個 session 作廢）。列表只能走正常 UI 流程。
2. **明細頁可以 GET**：`benefit_authorized_store_content.php?store=<id>&...`（帶完整參數組）。
3. **WAF 限流**：連續快速請求約 300+ 次後回 **HTTP 429「安全檢測控制中心」**。腳本已內建 2.5s 節流 + 429 冷卻 90s 重試。
4. **附件是簽章連結**（`mgr.benefit.com.tw/store/redirect.php?file=..&expires=..&token=..`），會過期，必須從明細頁取得後立即下載。

## 後續（PDF 轉 WebP）
附件下載完後，另行執行轉檔（需 poppler、sharp）：
```bash
brew install poppler
npm i sharp
# TODO: convert.js — PDF 逐頁轉 PNG（pdftoppm）→ sharp 轉 WebP 400w/1200w 兩種尺寸
```
