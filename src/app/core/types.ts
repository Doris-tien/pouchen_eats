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
  rating?: number | null;
  ratingCount?: number | null;
  geo?: { lat: number; lng: number } | null;
  /** 營業狀態（Google）：OPERATIONAL / CLOSED_TEMPORARILY / CLOSED_PERMANENTLY */
  businessStatus?: string | null;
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
