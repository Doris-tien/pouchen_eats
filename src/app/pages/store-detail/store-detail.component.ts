import { Component, HostListener, inject, input, signal } from '@angular/core';
import { Location } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { StoresService } from '../../core/stores.service';
import { Store } from '../../core/types';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-store-detail',
  standalone: true,
  template: `
    <button class="back" (click)="back()">‹ 返回列表</button>

    @if (store(); as s) {
      <article>
        <div class="headrow">
          <span class="cat">{{ s.category }}</span>
          @if (s.priceLevel) {
            <span class="price mono" title="Google 地圖上的價位等級">{{ priceText(s.priceLevel) }}</span>
          }
          @if (s.rating) {
            <span class="rating mono" title="Google 地圖評分">★ {{ s.rating }}<span class="rc">({{ s.ratingCount }})</span></span>
          }
          @if (s.businessStatus === 'CLOSED_PERMANENTLY') { <span class="closed">永久歇業</span> }
          @else if (s.businessStatus === 'CLOSED_TEMPORARILY') { <span class="paused">暫停營業</span> }
        </div>
        @if (s.businessStatus === 'CLOSED_PERMANENTLY') {
          <p class="closednote">此店家已永久歇業（依 Google 地圖資訊），特約優惠可能已無法使用。</p>
        }
        <h1>{{ s.name }}</h1>

        <div class="info">
          <a class="line" [href]="mapUrl(s.address)" target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="1.8"
                 stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" />
            </svg>
            <span>{{ s.address }}</span>
          </a>

          <a class="line" [href]="'tel:' + s.phone">
            <svg viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="1.8"
                 stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.4 2.1L8.1 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.6 2z" />
            </svg>
            <span class="mono">{{ s.phone }}</span>
          </a>

          @if (s.website) {
            <a class="line" [href]="s.website" target="_blank" rel="noopener">
              <svg viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round">
                <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
              </svg>
              <span class="link">{{ s.website }}</span>
            </a>
          }

          @if (s.contractRaw) {
            <div class="line">
              <svg viewBox="0 0 24 24" fill="none" stroke="var(--amber)" stroke-width="1.8" stroke-linecap="round">
                <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
              </svg>
              <span>合約期間：<span class="mono">{{ s.contractRaw }}</span></span>
            </div>
          }
        </div>

        @if (s.discount) {
          <div class="tag">折扣內容 / DISCOUNT</div>
          <div class="panel"><pre>{{ s.discount }}</pre></div>
        }

        @if (fullImages(s).length) {
          <div class="tag">優惠內容 / 附件</div>
          <div class="atts">
            @for (img of fullImages(s); track img; let i = $index) {
              <button class="thumb" (click)="open(i)" [attr.aria-label]="'放大檢視第 ' + (i + 1) + ' 張附件'">
                <img [src]="thumbOf(img)" loading="lazy" alt="優惠內容附件"
                     (error)="imgFallback($event, img)" />
              </button>
            }
            <span class="zoomhint">點擊放大檢視</span>
          </div>
        }

        @if (s.description) {
          <div class="tag">商店說明 / ABOUT</div>
          <div class="panel"><pre>{{ s.description }}</pre></div>
        }

        @if (mapUrlSafe()) {
          <div class="tag">店家位置 / LOCATION</div>
          <div class="mapbox">
            <iframe [src]="mapUrlSafe()" loading="lazy" allowfullscreen
                    referrerpolicy="no-referrer-when-downgrade" title="店家位置地圖"></iframe>
          </div>
        }
      </article>
    } @else if (notFound()) {
      <p class="empty">找不到這家商店，可能已下架</p>
    } @else {
      <p class="empty">載入中…</p>
    }

    <!-- 附件放大：dialog（不另開分頁） -->
    @if (lightbox() >= 0 && store()) {
      <div class="overlay" (click)="close()">
        <div class="doc" (click)="$event.stopPropagation()">
          <button class="close" (click)="close()" aria-label="關閉">✕</button>
          <div class="doctitle">{{ store()!.name }}｜優惠內容附件</div>

          <img class="docimg" [src]="fullImages(store()!)[lightbox()]" alt="優惠內容附件" />

          @if (fullImages(store()!).length > 1) {
            <div class="pager">
              <button (click)="prev()" [disabled]="lightbox() === 0" aria-label="上一張">‹</button>
              <span class="mono">{{ lightbox() + 1 }} / {{ fullImages(store()!).length }}</span>
              <button (click)="next()" [disabled]="lightbox() === fullImages(store()!).length - 1"
                      aria-label="下一張">›</button>
            </div>
          }
          <div class="docnote">實際優惠內容以商店提供之檔案為準</div>
        </div>
      </div>
    }
  `,
  styles: `
    :host { display: block; max-width: 880px; margin: 0 auto; padding: 26px 28px 80px; }
    @media (max-width: 640px) { :host { padding: 20px 16px 80px; } }

    .back { background: transparent; border: none; color: var(--accent); font-size: 14px;
      cursor: pointer; padding: 0; }
    .back:hover { color: var(--accent-hover); }

    .headrow { margin-top: 20px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .cat { display: inline-block; font-size: 12px; padding: 4px 13px;
      border-radius: var(--radius-pill); border: 1px solid var(--accent-line);
      color: var(--accent-hover); background: rgba(77,159,255,.08); }
    .price { font-size: 12.5px; color: var(--amber); letter-spacing: 1px; }
    .rating { font-size: 12.5px; color: var(--text-3); }
    .rating .rc { margin-left: 3px; font-size: 11px; color: var(--muted); }
    .closed, .paused { display: inline-block; font-size: 11.5px; padding: 3px 11px;
      border-radius: var(--radius-pill); }
    .closed { border: 1px solid rgba(255,107,107,.5); color: #FF8787; background: rgba(255,107,107,.1); }
    .paused { border: 1px solid rgba(255,178,36,.5); color: var(--amber); background: rgba(255,178,36,.1); }
    .closednote { margin: 10px 0 0; font-size: 13px; color: #FF8787; }
    h1 { margin: 12px 0 0; font-size: 28px; font-weight: 900; letter-spacing: .3px; line-height: 1.3; }
    @media (max-width: 640px) { h1 { font-size: 23px; } }

    .info { margin-top: 22px; background: var(--panel); border: 1px solid var(--border);
      border-radius: var(--radius-card); overflow: hidden; }
    .line { display: flex; align-items: center; gap: 14px; padding: 16px 20px;
      border-bottom: 1px solid var(--hairline); text-decoration: none; color: var(--text-2);
      font-size: 14.5px; word-break: break-all; }
    .info > :last-child { border-bottom: 0; }
    .line svg { flex: 0 0 auto; width: 16px; height: 16px; }
    .line .link { color: var(--accent); font-size: 14px; }
    .line .mono { font-size: 14px; }

    .tag { margin-top: 30px; font-family: var(--font-mono); font-size: 12px; letter-spacing: 2px;
      color: var(--amber); }
    .panel { margin-top: 10px; background: var(--panel); border: 1px solid var(--border);
      border-radius: var(--radius-card); padding: 20px; }
    .panel pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-family: inherit;
      font-size: 14.5px; line-height: 1.8; color: var(--text-2); }

    /* 附件縮圖 */
    .atts { margin-top: 12px; display: flex; align-items: flex-end; gap: 14px; flex-wrap: wrap; }
    .thumb { width: 220px; height: 150px; padding: 0; border-radius: 8px; overflow: hidden;
      border: 1px solid var(--border-strong); background: #F4F5F7; cursor: zoom-in;
      transition: box-shadow .15s; }
    .thumb:hover { box-shadow: 0 0 0 2px rgba(77,159,255,.6), 0 10px 30px rgb(0 0 0 / 50%); }
    .thumb img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block; }
    .zoomhint { font-size: 12px; color: var(--muted); }

    .empty { text-align: center; color: var(--muted); padding: 48px 0; }

    /* 嵌入地圖 */
    .mapbox { margin-top: 10px; border: 1px solid var(--border); border-radius: var(--radius-card);
      overflow: hidden; background: var(--panel); }
    .mapbox iframe { display: block; width: 100%; height: 320px; border: 0; }
    @media (max-width: 640px) { .mapbox iframe { height: 260px; } }

    /* dialog */
    .overlay { position: fixed; inset: 0; z-index: 100; background: rgba(4,6,10,.82);
      backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center;
      padding: 32px; }
    @media (max-width: 640px) { .overlay { padding: 16px; } }
    .doc { position: relative; width: min(760px, 92vw); max-height: 88vh; overflow: auto;
      background: #F4F5F7; border-radius: var(--radius-card); padding: 32px;
      box-shadow: 0 30px 80px rgb(0 0 0 / 60%); }
    @media (max-width: 640px) { .doc { padding: 20px; } }
    .close { position: absolute; top: -14px; right: -14px; width: 34px; height: 34px;
      border-radius: var(--radius-pill); border: 1px solid rgba(148,163,184,.3);
      background: #11151D; color: var(--text); font-size: 15px; cursor: pointer; line-height: 1; }
    .close:hover { border-color: var(--accent); color: var(--accent); }
    @media (max-width: 640px) { .close { top: 8px; right: 8px; } }
    .doctitle { font-size: 13px; color: #3A4150; font-weight: 700; margin-bottom: 16px; }
    .docimg { display: block; width: 100%; height: auto; border-radius: 6px; background: #fff; }
    .pager { margin-top: 16px; display: flex; align-items: center; justify-content: center; gap: 16px;
      font-size: 13px; color: #3A4150; }
    .pager button { width: 32px; height: 32px; border-radius: 8px; border: 1px solid #C4CAD4;
      background: #fff; color: #3A4150; font-size: 18px; line-height: 1; cursor: pointer; }
    .pager button:disabled { opacity: .35; cursor: default; }
    .docnote { margin-top: 16px; font-size: 11.5px; color: #8A94A6; }
  `,
})
export class StoreDetailComponent {
  id = input.required<string>();
  private stores = inject(StoresService);
  private location = inject(Location);

  private sanitizer = inject(DomSanitizer);

  store = signal<Store | null>(null);
  notFound = signal(false);
  /** 目前放大的附件索引；-1 表示 dialog 關閉 */
  lightbox = signal(-1);
  /** 嵌入地圖網址（iframe src 需經 sanitizer 標記信任）；無金鑰時為 null 不顯示 */
  mapUrlSafe = signal<SafeResourceUrl | null>(null);

  ngOnInit(): void {
    // 路由的自動捲動已關閉（列表要自己還原位置），所以明細頁自行捲到頂端
    window.scrollTo({ top: 0, behavior: 'auto' });
    this.stores.get(this.id()).subscribe({
      next: s => {
        this.store.set(s);
        this.buildMapUrl(s);
      },
      error: () => this.notFound.set(true),
    });
  }

  /** Maps Embed API（免費不限次數）。有 placeId 用 placeId 最準，否則用地址查詢 */
  private buildMapUrl(s: Store): void {
    const key = environment.mapsEmbedKey;
    if (!key) return; // 金鑰未設定就不顯示地圖區塊
    const q = s.placeId
      ? `place_id:${s.placeId}`
      : '台中市' + s.address.replace(/^台中市/, '');
    const url = `https://www.google.com/maps/embed/v1/place?key=${key}&q=${encodeURIComponent(q)}&language=zh-TW&zoom=16`;
    this.mapUrlSafe.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
  }

  /** 價位等級 → $ 符號 */
  priceText(level: number): string {
    return '$'.repeat(Math.min(Math.max(level, 1), 4));
  }

  ngOnDestroy(): void {
    document.body.style.overflow = ''; // 保險：離開頁面時確保捲動解鎖
  }

  back(): void { this.location.back(); }

  open(i: number): void {
    this.lightbox.set(i);
    document.body.style.overflow = 'hidden'; // dialog 開啟時鎖住背景捲動
  }

  close(): void {
    this.lightbox.set(-1);
    document.body.style.overflow = '';
  }

  prev(): void { if (this.lightbox() > 0) this.lightbox.update(v => v - 1); }

  next(): void {
    const max = this.fullImages(this.store()!).length - 1;
    if (this.lightbox() < max) this.lightbox.update(v => v + 1);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (this.lightbox() < 0) return;
    if (e.key === 'Escape') this.close();
    else if (e.key === 'ArrowLeft') this.prev();
    else if (e.key === 'ArrowRight') this.next();
  }

  mapUrl(address: string): string {
    return 'https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent('台中市' + address.replace(/^台中市/, ''));
  }

  /** 大圖清單（排除 -thumb 檔） */
  fullImages(s: Store): string[] {
    return (s.images || []).filter(i => !i.includes('-thumb.'));
  }

  /** 對應縮圖路徑；載入失敗時 fallback 回大圖 */
  thumbOf(img: string): string {
    return img.replace(/\.webp$/, '-thumb.webp');
  }

  imgFallback(ev: Event, full: string): void {
    const el = ev.target as HTMLImageElement;
    if (!el.src.endsWith(full)) el.src = full;
  }
}
