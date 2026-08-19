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
