import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

const API = environment.apiBase;

/**
 * 收藏（喜愛清單）。
 *
 * 防連點策略：星號點擊「立即」改本地狀態（畫面零延遲），
 * 但 API 同步走 trailing debounce——每家店各自計時，連點 N 下
 * 只會在最後一下的 400ms 後送出「最終狀態」一次。
 * 後端用 $addToSet/$pull（冪等），就算重送也不會壞資料。
 */
@Injectable({ providedIn: 'root' })
export class FavoritesService {
  private http = inject(HttpClient);

  /** 已收藏的店家 id 集合 */
  readonly ids = signal<ReadonlySet<string>>(new Set());
  readonly loading = signal(false);

  private loaded = false;
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  /** 進入列表/清單頁時呼叫；只會向後端載一次 */
  load(): void {
    if (this.loaded) return;
    this.loaded = true;
    this.loading.set(true);
    this.http.get<{ storeIds: string[] }>(`${API}/api/favorites`).subscribe({
      next: r => { this.ids.set(new Set(r.storeIds)); this.loading.set(false); },
      error: () => { this.loaded = false; this.loading.set(false); }, // 失敗下次再試
    });
  }

  isFav(id: string): boolean {
    return this.ids().has(id);
  }

  toggle(id: string): void {
    const next = new Set(this.ids());
    const nowFav = !next.has(id);
    nowFav ? next.add(id) : next.delete(id);
    this.ids.set(next); // 樂觀更新：畫面立即反應

    clearTimeout(this.timers.get(id));
    this.timers.set(id, setTimeout(() => {
      this.timers.delete(id);
      this.sync(id, this.ids().has(id)); // 送出 400ms 靜默後的「最終狀態」
    }, 400));
  }

  private sync(id: string, fav: boolean): void {
    this.http.put(`${API}/api/favorites/${id}`, { fav }).subscribe({
      error: () => {
        // 同步失敗（斷線等）→ 回滾本地狀態，讓使用者知道沒存成功
        const next = new Set(this.ids());
        fav ? next.delete(id) : next.add(id);
        this.ids.set(next);
      },
    });
  }

  /** 登出時呼叫：清空並允許下一位使用者重新載入 */
  clear(): void {
    this.timers.forEach(t => clearTimeout(t));
    this.timers.clear();
    this.ids.set(new Set());
    this.loaded = false;
  }
}
