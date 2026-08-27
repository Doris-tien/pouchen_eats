/**
 * 版本履歷 — 顯示在登入頁下方。
 * 發布重大更新時在陣列「最前面」加一筆即可（不進資料庫）。
 */
export interface ChangelogEntry {
  version: string;
  date: string;   // YYYY-MM-DD
  items: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: 'v1.1',
    date: '2026-08-21',
    items: [
      '店家頁面新增 Google 地圖位置',
      '餐飲類店家顯示 Google 價位等級（$–$$$$）與評分',
      '餐飲類店家標示營業狀態（暫停營業／永久歇業）',
      '新增版本履歷區塊',
    ],
  },
  {
    version: 'v1.0',
    date: '2026-08-20',
    items: [
      '正式上線：台中特約商店 817 家查詢',
      '分類／行政區／關鍵字搜尋、卡片與列表檢視',
      '優惠附件檢視、可安裝為手機 App（PWA）',
    ],
  },
];

export const CURRENT_VERSION = CHANGELOG[0].version;
