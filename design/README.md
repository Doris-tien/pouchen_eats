# Pouchen Eats 重設計 — design 資料夾

- `Pouchen Eats.dc.html` — 三頁互動原型完整原始碼（登入 / 商店列表 / 詳細頁，含附件 dialog 放大）。所有樣式皆為 inline style，可直接對照取值。
- `tokens.css` — 抽出的色彩 / 字體 / 圓角 tokens，方便移植回 pouchen_eats 程式碼。

## 要點
- 字體：Noto Sans TC（內文）＋ IBM Plex Mono（工號、電話、數字、眉標）
- 藍色為主操作色與標籤；橙黃（#FFB224）只做跳色：TAICHUNG 副標、總數、眉標、合約圖示
- 附件縮圖點擊改用 dialog（overlay + 白色文件面板），不開新分頁
- 卡片 hover：邊框轉藍 + 微光 + 上移 2px
