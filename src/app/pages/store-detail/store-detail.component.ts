import { Component, inject, input, signal } from '@angular/core';
import { Location } from '@angular/common';
import { StoresService } from '../../core/stores.service';
import { Store } from '../../core/types';

@Component({
  selector: 'app-store-detail',
  standalone: true,
  template: `
    <button class="back" (click)="back()">‹ 返回</button>

    @if (store(); as s) {
      <article>
        <div class="cat">{{ s.category }}</div>
        <h1>{{ s.name }}</h1>

        <div class="info">
          <a class="row" [href]="mapUrl(s.address)" target="_blank" rel="noopener">
            <span class="ico">📍</span>{{ s.address }}
          </a>
          <a class="row" [href]="'tel:' + s.phone"><span class="ico">📞</span>{{ s.phone }}</a>
          @if (s.website) {
            <a class="row" [href]="s.website" target="_blank" rel="noopener">
              <span class="ico">🌐</span>{{ s.website }}
            </a>
          }
          @if (s.contractRaw) {
            <p class="row muted"><span class="ico">📅</span>合約期間：{{ s.contractRaw }}</p>
          }
        </div>

        @if (s.discount) {
          <section>
            <h2>折扣內容</h2>
            <pre>{{ s.discount }}</pre>
          </section>
        }

        @if (s.images.length) {
          <section>
            <h2>優惠內容{{ s.discount ? '（附件）' : '' }}</h2>
            <div class="imgs">
              @for (img of fullImages(s); track img) {
                <a [href]="img" target="_blank" rel="noopener">
                  <img [src]="thumbOf(img)" loading="lazy" alt="優惠內容圖片" (error)="imgFallback($event, img)" />
                </a>
              }
            </div>
          </section>
        }

        @if (s.description) {
          <section>
            <h2>商店說明</h2>
            <pre>{{ s.description }}</pre>
          </section>
        }
      </article>
    } @else if (notFound()) {
      <p class="empty">找不到這家商店，可能已下架</p>
    } @else {
      <p class="empty">載入中…</p>
    }
  `,
  styles: `
    .back { background: none; border: 0; color: var(--accent); font-size: 1rem; padding: 12px 0; cursor: pointer; }
    .cat { display: inline-block; font-size: .75rem; color: var(--accent); border: 1px solid currentColor;
      padding: 2px 10px; border-radius: 999px; }
    h1 { margin: 8px 0 16px; font-size: 1.4rem; }
    .info { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 6px 16px; }
    .row { display: flex; gap: 10px; align-items: baseline; padding: 10px 0; text-decoration: none;
      color: inherit; border-bottom: 1px solid var(--border); font-size: .95rem; word-break: break-all; }
    .info > :last-child { border-bottom: 0; }
    .ico { flex: 0 0 auto; }
    .muted { color: var(--muted); margin: 0; }
    h2 { font-size: 1rem; color: var(--accent); margin: 24px 0 8px; }
    pre { white-space: pre-wrap; word-break: break-word; font-family: inherit; background: var(--card);
      border: 1px solid var(--border); border-radius: 14px; padding: 14px 16px; margin: 0; font-size: .95rem;
      line-height: 1.7; }
    .imgs { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); }
    .imgs img { width: 100%; border-radius: 10px; border: 1px solid var(--border); display: block; }
    .empty { text-align: center; color: var(--muted); padding: 48px 0; }
  `,
})
export class StoreDetailComponent {
  id = input.required<string>();
  private stores = inject(StoresService);
  private location = inject(Location);

  store = signal<Store | null>(null);
  notFound = signal(false);

  constructor() {
    // input() 在建構後才有值，改用 effect 較繁瑣；直接在 ngOnInit 讀取
  }

  ngOnInit(): void {
    this.stores.get(this.id()).subscribe({
      next: s => this.store.set(s),
      error: () => this.notFound.set(true),
    });
  }

  back(): void { this.location.back(); }

  mapUrl(address: string): string {
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('台中市' + address.replace(/^台中市/, ''));
  }

  /** 大圖清單（去掉 -thumb 的檔案） */
  fullImages(s: Store): string[] {
    return s.images.filter(i => !i.includes('-thumb.'));
  }

  /** 對應縮圖路徑；載入失敗時 fallback 回大圖 */
  thumbOf(img: string): string {
    return img.replace(/\.webp$/, '-thumb.webp');
  }

  imgFallback(ev: Event, full: string): void {
    const el = ev.target as HTMLImageElement;
    if (el.src !== location.origin + full) el.src = full;
  }
}
