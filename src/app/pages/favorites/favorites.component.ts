import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StoresService } from '../../core/stores.service';
import { FavoritesService } from '../../core/favorites.service';
import { StoreListItem, priceLabel } from '../../core/types';

/**
 * 喜愛清單頁。
 * 取消收藏時卡片「不會」立刻消失（避免誤點就找不回來）——
 * 星號熄滅、卡片變淡，重新點亮即可救回；下次進頁面才真正過濾掉。
 */
@Component({
  selector: 'app-favorites',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="head">
      <h1>喜愛清單</h1>
      @if (items().length) {
        <span class="count mono">{{ favCount() }} 家</span>
      }
    </div>

    @if (loading()) {
      <p class="empty">載入中…</p>
    } @else if (!items().length) {
      <p class="empty">
        還沒有收藏的店家。<br />
        到 <a routerLink="/stores">商店列表</a> 點卡片右上角的星號，就會出現在這裡。
      </p>
    } @else {
      <div class="grid">
        @for (s of items(); track s.id) {
          <a class="card" [class.dim]="!favs.isFav(s.id)" [routerLink]="['/stores', s.id]">
            <div class="badges">
              <span class="cat">{{ s.category }}</span>
              @if (priceOf(s); as p) { <span class="price mono">{{ p }}</span> }
              @if (s.businessStatus === 'CLOSED_PERMANENTLY') { <span class="closed">永久歇業</span> }
              @else if (s.businessStatus === 'CLOSED_TEMPORARILY') { <span class="paused">暫停營業</span> }
            </div>
            <button class="star" [class.on]="favs.isFav(s.id)" (click)="onStar($event, s.id)"
                    [attr.aria-label]="favs.isFav(s.id) ? '取消收藏' : '加入收藏'">
              <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6"
                   stroke-linejoin="round" [attr.fill]="favs.isFav(s.id) ? 'currentColor' : 'none'">
                <path d="M12 2.6l2.9 6 6.6.9-4.8 4.5 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z" />
              </svg>
            </button>
            <div class="name">{{ s.name }}</div>
            <div class="addr">{{ s.district }}｜{{ s.address }}</div>
            <div class="tel mono">{{ s.phone }}</div>
          </a>
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; max-width: 1280px; margin: 0 auto; padding: 26px 28px 60px; }
    @media (max-width: 640px) { :host { padding: 20px 16px 60px; } }

    .head { display: flex; align-items: baseline; gap: 14px; }
    h1 { margin: 0; font-size: 24px; font-weight: 900; letter-spacing: .3px; }
    .count { font-size: 13.5px; color: var(--amber); }

    .grid { margin-top: 22px; display: grid; gap: 16px;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); }
    @media (max-width: 560px) { .grid { grid-template-columns: 1fr; } }
    .card { position: relative; display: block; background: var(--panel); border: 1px solid var(--border);
      border-radius: var(--radius-card); padding: 20px; text-decoration: none; color: inherit;
      transition: border-color .15s, box-shadow .15s, transform .15s, opacity .2s; }
    .card:hover { border-color: rgba(77,159,255,.6);
      box-shadow: 0 0 0 1px rgba(77,159,255,.25), 0 10px 34px rgb(0 0 0 / 45%); transform: translateY(-2px); }
    .card.dim { opacity: .45; }
    .card .name { margin-top: 11px; font-size: 16.5px; font-weight: 700; line-height: 1.4; padding-right: 34px; }
    .card .addr { margin-top: 7px; font-size: 13px; color: var(--text-3); line-height: 1.6; }
    .card .tel { margin-top: 7px; font-size: 12.5px; color: #67718A; }
    .badges { display: flex; align-items: center; gap: 8px; padding-right: 34px; }
    .cat { display: inline-block; flex: 0 0 auto; font-size: 11.5px; padding: 3px 11px;
      border-radius: var(--radius-pill); border: 1px solid var(--accent-line);
      color: var(--accent-hover); background: rgba(77,159,255,.08); white-space: nowrap; }
    .price { font-size: 11.5px; color: var(--amber); letter-spacing: 1px; }
    .closed, .paused { display: inline-block; font-size: 11px; padding: 2px 9px;
      border-radius: var(--radius-pill); white-space: nowrap; }
    .closed { border: 1px solid rgba(255,107,107,.5); color: #FF8787; background: rgba(255,107,107,.1); }
    .paused { border: 1px solid rgba(255,178,36,.5); color: var(--amber); background: rgba(255,178,36,.1); }

    .star { position: absolute; top: 14px; right: 12px; display: grid; place-items: center;
      width: 34px; height: 34px; padding: 0; border: none; background: transparent;
      color: #67718A; cursor: pointer; border-radius: var(--radius-pill);
      transition: color .15s, transform .1s; }
    .star:hover { color: var(--amber); }
    .star:active { transform: scale(.85); }
    .star.on { color: var(--amber); }

    .empty { margin-top: 70px; text-align: center; color: var(--muted); font-size: 14px; line-height: 2; }
    .empty a { color: var(--accent); }
  `,
})
export class FavoritesComponent {
  readonly favs = inject(FavoritesService);
  private stores = inject(StoresService);

  items = signal<StoreListItem[]>([]);
  loading = signal(true);
  private fetched = false;

  priceOf = priceLabel;

  constructor() {
    this.favs.load();
    // 收藏 id 就緒後抓一次店家資料（effect 會在 ids 更新時觸發；只抓第一次）
    effect(() => {
      const ids = [...this.favs.ids()];
      if (this.fetched || this.favs.loading()) return;
      this.fetched = true;
      if (!ids.length) { this.loading.set(false); return; }
      this.stores.byIds(ids).subscribe({
        next: r => { this.items.set(r.items); this.loading.set(false); },
        error: () => this.loading.set(false),
      });
    });
  }

  favCount(): number {
    return this.items().filter(s => this.favs.isFav(s.id)).length;
  }

  onStar(e: Event, id: string): void {
    e.preventDefault();
    e.stopPropagation();
    this.favs.toggle(id);
  }
}
