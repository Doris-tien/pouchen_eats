import { Injectable } from '@angular/core';
import { Meta, StoreListItem } from './types';

export interface ListSnapshot {
  items: StoreListItem[];
  meta: Meta | null;
  total: number;
  page: number;      // 下一次要載入的頁碼
  pages: number;
  category: string;
  district: string;
  keyword: string;
  scrollY: number;
}

/**
 * 列表狀態快照：使用者點進店家明細再返回時，
 * 還原「已載入的卡片 + 篩選條件 + 捲動位置」，不用從頭重滑。
 * 存在記憶體（服務是 singleton），重新整理頁面就重置，符合預期。
 */
@Injectable({ providedIn: 'root' })
export class ListStateService {
  private snapshot: ListSnapshot | null = null;

  save(s: ListSnapshot): void {
    this.snapshot = s;
  }

  /** 取出快照（取用後保留，可重複返回） */
  peek(): ListSnapshot | null {
    return this.snapshot;
  }

  clear(): void {
    this.snapshot = null;
  }
}
