import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { StoresService } from '../../core/stores.service';
import { ListStateService } from '../../core/list-state.service';
import { FavoritesService } from '../../core/favorites.service';
import { Meta, StoreListItem, priceLabel } from '../../core/types';

const VIEW_KEY = 'pe_view_mode';

@Component({
  selector: 'app-store-list',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="filters">
      <input class="search" type="search" placeholder="搜尋店名、地址…"
             [ngModel]="keyword()" (ngModelChange)="onKeyword($event)" />

      @if (meta(); as m) {
        <div class="chips" role="group" aria-label="特約類別">
          <button class="chip" [class.on]="!category()" (click)="setCategory('')">全部</button>
          @for (c of m.categories; track c.name) {
            @if (c.count > 0 || category() === c.name) {
              <button class="chip" [class.on]="category() === c.name" (click)="setCategory(c.name)">
                <span>{{ c.name }}</span><span class="n">{{ c.count }}</span>
              </button>
            }
          }
        </div>

        <div class="row2">
          <select [ngModel]="district()" (ngModelChange)="setDistrict($event)">
            <option value="">全部行政區</option>
            @for (d of m.districts; track d.name) {
              <option [value]="d.name">{{ d.name }}（{{ d.count }}）</option>
            }
          </select>

          <div class="count">
            共 <span class="total">{{ total() }}</span> 家
            @if (items().length < total()) { （已顯示 <span class="shown">{{ items().length }}</span>） }
          </div>

          <div class="views">
            <button [class.on]="view() === 'card'" (click)="setView('card')" title="卡片檢視" aria-label="卡片檢視">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
                <rect x="1" y="1" width="6" height="6" rx="1" /><rect x="9" y="1" width="6" height="6" rx="1" />
                <rect x="1" y="9" width="6" height="6" rx="1" /><rect x="9" y="9" width="6" height="6" rx="1" />
              </svg>
            </button>
            <button [class.on]="view() === 'list'" (click)="setView('list')" title="列表檢視" aria-label="列表檢視">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
                <line x1="1" y1="3" x2="15" y2="3" /><line x1="1" y1="8" x2="15" y2="8" /><line x1="1" y1="13" x2="15" y2="13" />
              </svg>
            </button>
          </div>
        </div>
      }
    </div>

    @if (view() === 'card') {
      <div class="grid">
        @for (s of items(); track s.id) {
          <a class="card" [routerLink]="['/stores', s.id]">
            <div class="badges">
              <span class="cat">{{ s.category }}</span>
              @if (priceOf(s); as p) { <span class="price mono">{{ p }}</span> }
              @if (s.businessStatus === 'CLOSED_PERMANENTLY') { <span class="closed">永久歇業</span> }
              @else if (s.businessStatus === 'CLOSED_TEMPORARILY') { <span class="paused">暫停營業</span> }
            </div>
            <button class="star" [class.on]="favs.isFav(s.id)" (click)="onStar($event, s.id)"
                    [attr.aria-label]="favs.isFav(s.id) ? '取消收藏' : '加入收藏'"
                    [title]="favs.isFav(s.id) ? '取消收藏' : '加入收藏'">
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
    } @else {
      <div class="rows">
        @for (s of items(); track s.id) {
          <a class="row" [routerLink]="['/stores', s.id]">
            <span class="cat">{{ s.category }}</span>
            <div class="mid">
              <div class="name">{{ s.name }}
                @if (priceOf(s); as p) { <span class="price mono">{{ p }}</span> }
                @if (s.businessStatus === 'CLOSED_PERMANENTLY') { <span class="closed">永久歇業</span> }
                @else if (s.businessStatus === 'CLOSED_TEMPORARILY') { <span class="paused">暫停營業</span> }
              </div>
              <div class="addr">{{ s.district }}｜{{ s.address }}</div>
            </div>
            <div class="tel mono">{{ s.phone }}</div>
            <button class="star inrow" [class.on]="favs.isFav(s.id)" (click)="onStar($event, s.id)"
                    [attr.aria-label]="favs.isFav(s.id) ? '取消收藏' : '加入收藏'"
                    [title]="favs.isFav(s.id) ? '取消收藏' : '加入收藏'">
              <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6"
                   stroke-linejoin="round" [attr.fill]="favs.isFav(s.id) ? 'currentColor' : 'none'">
                <path d="M12 2.6l2.9 6 6.6.9-4.8 4.5 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z" />
              </svg>
            </button>
          </a>
        }
      </div>
    }

    @if (!loading() && items().length === 0) {
      <p class="empty">沒有符合條件的商店，試試其他關鍵字或分類。</p>
    }
    @if (loading()) { <p class="loading">載入中…</p> }
    @if (!loading() && items().length < total()) {
      <button class="more" (click)="loadMore()">載入更多（剩 {{ total() - items().length }} 家）</button>
    }
    <div #sentinel class="sentinel"></div>
  `,
  styles: `
    :host { display: block; max-width: 1280px; margin: 0 auto; padding: 0 28px 60px; }
    @media (max-width: 640px) { :host { padding: 0 16px 60px; } }

    /* 篩選列固定在 navbar 下方；top 必須是 --nav-h，否則會被 navbar 蓋住 */
    .filters { position: sticky; top: var(--nav-h); z-index: 5; background: var(--bg);
      padding: 22px 0 14px; margin-bottom: 4px; }
    .filters::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 14px;
      background: linear-gradient(var(--bg), transparent); pointer-events: none; }

    .search { width: 100%; background: var(--panel); border: 1px solid rgba(148,163,184,.16);
      border-radius: 10px; padding: 14px 18px; font-size: 15px; color: var(--text); outline: none; }
    .search:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(77,159,255,.12); }

    .chips { margin-top: 16px; display: flex; gap: 9px; overflow-x: auto; padding-bottom: 2px;
      scrollbar-width: none; }
    .chips::-webkit-scrollbar { display: none; }
    .chip { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 7px;
      padding: 7px 15px; border-radius: var(--radius-pill); border: 1px solid rgba(148,163,184,.18);
      background: transparent; color: var(--text-3); font-size: 13px; cursor: pointer;
      white-space: nowrap; transition: all .15s; }
    .chip:hover { color: var(--text-2); border-color: var(--border-strong); }
    .chip.on { border-color: rgba(77,159,255,.7); color: #DFEAFB; background: var(--accent-tint);
      box-shadow: 0 0 14px var(--accent-glow); }
    .chip .n { font-family: var(--font-mono); font-size: 11px; opacity: .75; }

    .row2 { margin-top: 18px; display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
    select { background: var(--panel); border: 1px solid rgba(148,163,184,.16); border-radius: 8px;
      padding: 9px 12px; font-size: 13.5px; color: var(--text); outline: none; cursor: pointer; }
    .count { font-size: 13.5px; color: var(--text-3); }
    .count .total { font-family: var(--font-mono); color: var(--amber); }
    .count .shown { font-family: var(--font-mono); color: #DFEAFB; }

    .views { margin-left: auto; display: flex; gap: 6px; }
    .views button { width: 34px; height: 30px; display: grid; place-items: center; border-radius: 7px;
      cursor: pointer; border: 1px solid rgba(148,163,184,.18); background: transparent; color: #67718A; }
    .views button.on { border-color: rgba(77,159,255,.7); background: var(--accent-tint); color: var(--accent); }

    /* 卡片檢視 */
    .grid { margin-top: 22px; display: grid; gap: 16px;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); }
    @media (max-width: 560px) { .grid { grid-template-columns: 1fr; } }
    .card { position: relative; display: block; background: var(--panel); border: 1px solid var(--border);
      border-radius: var(--radius-card); padding: 20px; text-decoration: none; color: inherit;
      transition: border-color .15s, box-shadow .15s, transform .15s; }
    .card:hover { border-color: rgba(77,159,255,.6);
      box-shadow: 0 0 0 1px rgba(77,159,255,.25), 0 10px 34px rgb(0 0 0 / 45%); transform: translateY(-2px); }
    .card .name { margin-top: 11px; font-size: 16.5px; font-weight: 700; line-height: 1.4;
      padding-right: 34px; /* 避開右上角星號 */ }
    .card .badges { padding-right: 34px; }
    .card .addr { margin-top: 7px; font-size: 13px; color: var(--text-3); line-height: 1.6; }
    .card .tel { margin-top: 7px; font-size: 12.5px; color: #67718A; }

    /* 列表檢視 */
    .rows { margin-top: 22px; border: 1px solid var(--border); border-radius: var(--radius-card);
      overflow: hidden; }
    .row { display: flex; align-items: center; gap: 18px; padding: 15px 20px; background: var(--panel);
      border-bottom: 1px solid var(--hairline); text-decoration: none; color: inherit; }
    .rows .row:last-child { border-bottom: 0; }
    .row:hover { background: var(--panel-hover); }
    .row .mid { flex: 1; min-width: 0; }
    .row .name { font-size: 15px; font-weight: 700; }
    .row .addr { margin-top: 3px; font-size: 12.5px; color: var(--text-3);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .row .tel { flex: 0 0 auto; font-size: 12.5px; color: #67718A; }
    @media (max-width: 560px) { .row .tel { display: none; } }

    /* 類別標籤（兩種檢視共用） */
    .cat { display: inline-block; flex: 0 0 auto; font-size: 11.5px; padding: 3px 11px;
      border-radius: var(--radius-pill); border: 1px solid var(--accent-line);
      color: var(--accent-hover); background: rgba(77,159,255,.08); white-space: nowrap; }
    .badges { display: flex; align-items: center; gap: 8px; }
    .price { font-size: 11.5px; color: var(--amber); letter-spacing: 1px; }
    /* 營業狀態徽章 */
    .closed, .paused { display: inline-block; font-size: 11px; padding: 2px 9px;
      border-radius: var(--radius-pill); white-space: nowrap; }
    .closed { border: 1px solid rgba(255,107,107,.5); color: #FF8787; background: rgba(255,107,107,.1); }
    .paused { border: 1px solid rgba(255,178,36,.5); color: var(--amber); background: rgba(255,178,36,.1); }

    /* 收藏星號 */
    .star { display: grid; place-items: center; width: 34px; height: 34px; padding: 0;
      border: none; background: transparent; color: #67718A; cursor: pointer;
      border-radius: var(--radius-pill); transition: color .15s, transform .1s; }
    .star:hover { color: var(--amber); }
    .star:active { transform: scale(.85); }
    .star.on { color: var(--amber); }
    .card .star { position: absolute; top: 14px; right: 12px; }
    .star.inrow { flex: 0 0 auto; margin-left: 2px; }

    .empty { margin-top: 60px; text-align: center; color: var(--muted); font-size: 14px; }
    .loading { text-align: center; color: var(--text-3); padding: 32px 0; font-size: 13.5px; }
    .more { display: block; margin: 24px auto 0; padding: 11px 26px; border-radius: 9px;
      border: 1px solid var(--border-strong); background: var(--panel); color: var(--accent);
      font-size: 14px; cursor: pointer; transition: border-color .15s; }
    .more:hover { border-color: var(--accent-line); }
    .sentinel { height: 1px; }
  `,
})
export class StoreListComponent implements AfterViewInit, OnDestroy {
  readonly stores = inject(StoresService);
  readonly favs = inject(FavoritesService);
  private listState = inject(ListStateService);

  items = signal<StoreListItem[]>([]);
  meta = signal<Meta | null>(null);
  total = signal(0);
  loading = signal(false);
  category = signal('');
  district = signal('');
  keyword = signal('');
  view = signal<'card' | 'list'>((localStorage.getItem(VIEW_KEY) as 'card' | 'list') || 'card');

  private page = 1;
  private pages = 1;
  private kw$ = new Subject<string>();
  private io?: IntersectionObserver;
  private restoreScrollTo: number | null = null;
  /** 持續追蹤的捲動位置。不能在 ngOnDestroy 才讀 window.scrollY——
   *  那時位置可能已被導覽流程歸零，會存到 0。 */
  private lastScrollY = 0;
  private onScroll = () => { this.lastScrollY = window.scrollY; };
  @ViewChild('sentinel') sentinel?: ElementRef<HTMLElement>;

  constructor() {
    this.favs.load(); // 載入收藏清單（只會向後端拿一次）
    this.kw$.pipe(debounceTime(300)).subscribe(() => { this.reload(); this.loadMeta(); });

    // 從明細頁返回時，還原上次的卡片、篩選與捲動位置
    const snap = this.listState.peek();
    if (snap && snap.items.length) {
      this.items.set(snap.items);
      this.meta.set(snap.meta);
      this.total.set(snap.total);
      this.category.set(snap.category);
      this.district.set(snap.district);
      this.keyword.set(snap.keyword);
      this.page = snap.page;
      this.pages = snap.pages;
      this.restoreScrollTo = snap.scrollY;
    } else {
      this.reload();
      this.loadMeta();
    }
  }

  private loadMeta(): void {
    this.stores.meta({ category: this.category(), district: this.district(), keyword: this.keyword().trim() })
      .subscribe({ next: m => this.meta.set(m), error: () => {} });
  }

  ngAfterViewInit(): void {
    window.addEventListener('scroll', this.onScroll, { passive: true });

    // 先還原捲動位置，再啟動無限捲動偵測（順序很重要：否則會在頂端誤觸發載入）
    if (this.restoreScrollTo != null) {
      const y = this.restoreScrollTo;
      this.restoreScrollTo = null;
      this.restoreScroll(y, () => this.observeSentinel());
    } else {
      this.observeSentinel();
    }
  }

  /**
   * 還原捲動位置。必須重試：卡片是逐步排版的，一開始文件高度不足，
   * 瀏覽器會把 scrollTo 夾到目前的最大值（看起來就是停在最上面）。
   * 每一影格重試，直到到位或超過約 1 秒才放棄。
   */
  private restoreScroll(y: number, done: () => void): void {
    let tries = 0;
    const attempt = () => {
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({ top: Math.min(y, Math.max(maxY, 0)), behavior: 'auto' });
      tries++;
      const arrived = Math.abs(window.scrollY - y) < 4 || maxY < y; // 到位，或文件本來就沒那麼長
      if (arrived || tries > 60) {
        // 診斷用（Chrome DevTools 需開 Verbose 才看得到）：目標 / 實際 / 嘗試次數
        console.debug('[pe] 還原捲動位置', { 目標: y, 實際: window.scrollY, 嘗試: tries, 文件最大: maxY });
        this.lastScrollY = window.scrollY;
        done();
        return;
      }
      requestAnimationFrame(attempt);
    };
    requestAnimationFrame(attempt);
  }

  private observeSentinel(): void {
    // 捲到接近底部才載下一批（一次 30 筆），不自動連續補載
    this.io = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting) this.loadMore();
    }, { rootMargin: '200px' });
    if (this.sentinel) this.io.observe(this.sentinel.nativeElement);
  }

  ngOnDestroy(): void {
    this.io?.disconnect();
    window.removeEventListener('scroll', this.onScroll);
    // 離開列表（例如點進明細）時存下快照。scrollY 用持續追蹤的值，不是現在的 window.scrollY
    this.listState.save({
      items: this.items(), meta: this.meta(), total: this.total(),
      page: this.page, pages: this.pages,
      category: this.category(), district: this.district(), keyword: this.keyword(),
      scrollY: this.lastScrollY,
    });
  }

  /** 價位顯示：實際金額區間優先，否則文字標籤 */
  priceOf = priceLabel;

  /** 星號在 <a> 內：擋掉導覽與冒泡，只切收藏狀態 */
  onStar(e: Event, id: string): void {
    e.preventDefault();
    e.stopPropagation();
    this.favs.toggle(id);
  }

  onKeyword(v: string): void { this.keyword.set(v); this.kw$.next(v); }
  setCategory(c: string): void { this.category.set(c); this.reload(); this.loadMeta(); }
  setDistrict(d: string): void { this.district.set(d); this.reload(); this.loadMeta(); }

  setView(v: 'card' | 'list'): void {
    this.view.set(v);
    localStorage.setItem(VIEW_KEY, v); // 記住偏好，下次進來維持同一種檢視
  }

  private reload(): void {
    this.page = 1; this.pages = 1;
    this.items.set([]);
    // 換篩選條件視為新的一輪瀏覽 → 回到頂端
    window.scrollTo({ top: 0, behavior: 'auto' });
    this.lastScrollY = 0;
    this.loadMore(true);
  }

  loadMore(reset = false): void {
    if (this.loading() || (!reset && this.page > this.pages)) return;
    this.loading.set(true);
    this.stores.list({
      category: this.category(), district: this.district(),
      keyword: this.keyword().trim(), page: this.page, limit: 30,
    }).subscribe({
      next: res => {
        this.items.update(cur => [...cur, ...res.items]);
        this.total.set(res.total);
        this.pages = res.pages;
        this.page++;
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
