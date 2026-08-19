import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { StoresService } from '../../core/stores.service';
import { Meta, StoreListItem } from '../../core/types';

@Component({
  selector: 'app-store-list',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="filters">
      <input class="search" type="search" placeholder="搜尋店名、地址、優惠…"
             [ngModel]="keyword()" (ngModelChange)="onKeyword($event)" />

      @if (meta(); as m) {
        <div class="chips" role="tablist">
          <button class="chip" [class.on]="!category()" (click)="setCategory('')">全部</button>
          @for (c of m.categories; track c.name) {
            @if (c.count > 0 || category() === c.name) {
              <button class="chip" [class.on]="category() === c.name" (click)="setCategory(c.name)">
                {{ c.name }}<span class="n">{{ c.count }}</span>
              </button>
            }
          }
        </div>
        <select [ngModel]="district()" (ngModelChange)="setDistrict($event)">
          <option value="">全部行政區</option>
          @for (d of m.districts; track d.name) {
            <option [value]="d.name">{{ d.name }}（{{ d.count }}）</option>
          }
        </select>
      }
    </div>

    <p class="count">共 {{ total() }} 家{{ items().length < total() ? '（已顯示 ' + items().length + '）' : '' }}</p>

    <div class="grid">
      @for (s of items(); track s.id) {
        <a class="card" [routerLink]="['/stores', s.id]">
          <div class="cat" [attr.data-cat]="s.category">{{ s.category }}</div>
          <h3>{{ s.name }}</h3>
          <p class="addr">{{ s.district }}｜{{ s.address }}</p>
          <p class="tel">{{ s.phone }}</p>
        </a>
      } @empty {
        @if (!loading()) { <p class="empty">沒有符合條件的商店</p> }
      }
    </div>

    @if (loading()) { <p class="loading">載入中…</p> }
    @if (!loading() && items().length < total()) {
      <button class="more" (click)="loadMore()">載入更多（剩 {{ total() - items().length }} 家）</button>
    }
    <div #sentinel class="sentinel"></div>
  `,
  styles: `
    .filters { position: sticky; top: 0; z-index: 5; background: var(--bg); padding: 12px 0 8px; }
    .search { width: 100%; box-sizing: border-box; padding: 10px 14px; font-size: 1rem;
      border: 1px solid var(--border); border-radius: 12px; background: var(--card); }
    .chips { display: flex; gap: 8px; overflow-x: auto; padding: 10px 0; scrollbar-width: none; }
    .chips::-webkit-scrollbar { display: none; }
    .chip { flex: 0 0 auto; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border);
      background: var(--card); font-size: .85rem; cursor: pointer; }
    .chip.on { background: var(--accent); color: #fff; border-color: var(--accent); }
    .chip .n { margin-left: 4px; opacity: .7; font-size: .75rem; }
    select { padding: 8px 10px; border-radius: 10px; border: 1px solid var(--border); background: var(--card); }
    .count { color: var(--muted); font-size: .8rem; margin: 8px 2px; }
    .grid { display: grid; gap: 12px; grid-template-columns: 1fr; }
    @media (min-width: 640px) { .grid { grid-template-columns: 1fr 1fr; } }
    @media (min-width: 1024px) { .grid { grid-template-columns: 1fr 1fr 1fr; } }
    .card { display: block; background: var(--card); border-radius: 14px; padding: 14px 16px;
      text-decoration: none; color: inherit; border: 1px solid var(--border); }
    .card:active { transform: scale(.98); }
    .cat { display: inline-block; font-size: .7rem; color: var(--accent); border: 1px solid currentColor;
      padding: 1px 8px; border-radius: 999px; margin-bottom: 6px; }
    h3 { margin: 0 0 4px; font-size: 1.05rem; }
    .addr, .tel { margin: 2px 0; color: var(--muted); font-size: .85rem; }
    .empty, .loading { text-align: center; color: var(--muted); padding: 32px 0; }
    .more { display: block; margin: 20px auto; padding: 10px 24px; border: 1px solid var(--border);
      border-radius: 10px; background: var(--card); color: var(--accent); font-size: .95rem; cursor: pointer; }
    .sentinel { height: 1px; }
  `,
})
export class StoreListComponent implements AfterViewInit, OnDestroy {
  readonly stores = inject(StoresService);

  items = signal<StoreListItem[]>([]);
  meta = signal<Meta | null>(null);
  total = signal(0);
  loading = signal(false);
  category = signal('');
  district = signal('');
  keyword = signal('');

  private page = 1;
  private pages = 1;
  private kw$ = new Subject<string>();
  private io?: IntersectionObserver;
  @ViewChild('sentinel') sentinel?: ElementRef<HTMLElement>;

  constructor() {
    this.kw$.pipe(debounceTime(300)).subscribe(() => { this.reload(); this.loadMeta(); });
    this.reload();
    this.loadMeta();
  }

  private loadMeta(): void {
    this.stores.meta({ category: this.category(), district: this.district(), keyword: this.keyword().trim() })
      .subscribe({ next: m => this.meta.set(m), error: () => {} });
  }

  ngAfterViewInit(): void {
    this.io = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting) this.loadMore();
    }, { rootMargin: '600px' });
    if (this.sentinel) this.io.observe(this.sentinel.nativeElement);
  }

  ngOnDestroy(): void { this.io?.disconnect(); }

  /** 載入後若哨兵仍在畫面內，繼續補載（IntersectionObserver 不會對「持續可見」重複觸發）*/
  private continueIfVisible(): void {
    setTimeout(() => {
      if (!this.sentinel || this.loading()) return;
      if (this.page > this.pages) return;
      const rect = this.sentinel.nativeElement.getBoundingClientRect();
      if (rect.top < window.innerHeight + 600) this.loadMore();
    }, 0);
  }

  onKeyword(v: string): void { this.keyword.set(v); this.kw$.next(v); }
  setCategory(c: string): void { this.category.set(c); this.reload(); this.loadMeta(); }
  setDistrict(d: string): void { this.district.set(d); this.reload(); this.loadMeta(); }

  private reload(): void {
    this.page = 1; this.pages = 1;
    this.items.set([]);
    this.loadMore(true);
  }

  loadMore(reset = false): void {
    if (this.loading() || (!reset && this.page > this.pages)) return;
    this.loading.set(true);
    this.stores.list({
      category: this.category(), district: this.district(),
      keyword: this.keyword().trim(), page: this.page, limit: 20,
    }).subscribe({
      next: res => {
        this.items.update(cur => [...cur, ...res.items]);
        this.total.set(res.total);
        this.pages = res.pages;
        this.page++;
        this.loading.set(false);
        this.continueIfVisible();
      },
      error: () => this.loading.set(false),
    });
  }
}
