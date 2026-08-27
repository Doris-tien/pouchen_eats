export interface StoreListItem {
  id: string;
  name: string;
  category: string;
  district: string;
  address: string;
  phone: string;
  website: string;
  contractRaw: string;
  images: string[];
  attachments: { label: string; file: string }[];
  // Google Places 擴充（餐飲類才有；Google 未提供則為 null）
  placeId?: string | null;
  priceLevel?: number | null; // 1=$ … 4=$$$$
  /** 實際金額區間（TWD）；end 為 null 表示「以上」；Google 沒填則整個為 null */
  priceRange?: { start: number | null; end: number | null } | null;
  rating?: number | null;
  ratingCount?: number | null;
  geo?: { lat: number; lng: number } | null;
  /** 營業狀態（Google）：OPERATIONAL / CLOSED_TEMPORARILY / CLOSED_PERMANENTLY */
  businessStatus?: string | null;
}

/**
 * 價位顯示文字：優先用實際金額區間（$100–200 / $600+），
 * Google 沒提供區間、只有等級時退回文字標籤（平價/中等/偏高/高檔）。
 */
export function priceLabel(s: Pick<StoreListItem, 'priceRange' | 'priceLevel'>): string | null {
  const r = s.priceRange;
  if (r && r.start != null) return r.end != null ? `$${r.start}–${r.end}` : `$${r.start}+`;
  const levels = ['', '平價', '中等', '偏高', '高檔'];
  return s.priceLevel ? levels[s.priceLevel] ?? null : null;
}

export interface Store extends StoreListItem {
  discount: string;
  description: string;
}

export interface StoreListResponse {
  items: StoreListItem[];
  total: number;
  page: number;
  pages: number;
}

export interface Meta {
  categories: { name: string; count: number }[];
  districts: { name: string; count: number }[];
}
