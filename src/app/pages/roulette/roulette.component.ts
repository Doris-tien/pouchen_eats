import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { StoresService } from '../../core/stores.service';
import { FavoritesService } from '../../core/favorites.service';
import { Meta, StoreListItem } from '../../core/types';

/** 籤桶項目：特約店家或自訂選項 */
interface PoolItem {
  id: string;       // 店家 id 或 'c<時間戳>'（自訂）
  name: string;
  district?: string;
  custom: boolean;
}

/** 一次加權：玩家、目標籤、隱藏的加權量（絕對機率 0.01~0.05） */
interface Boost {
  player: number;   // 0-based
  slotId: string;
  amount: number;
}

const POOL_KEY = 'pe_roulette_pool';
const MAX_POOL = 12;
const BOOSTS_PER_PLAYER = 2;

/** 轉盤扇區配色（依序取用） */
const SLICE_COLORS = [
  '#4D9FFF', '#FFB224', '#FF6B6B', '#46C98A', '#B78CFF', '#5AD8E6',
  '#FF9F5A', '#9BE564', '#FF8FD2', '#7FA8FF', '#FFD166', '#E08E79',
];
/** 玩家配色（P1~P6） */
const PLAYER_COLORS = ['#4D9FFF', '#FFB224', '#FF6B6B', '#46C98A', '#B78CFF', '#5AD8E6'];

@Component({
  selector: 'app-roulette',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    @if (phase() === 'setup') {
      <!-- ============ 第一階段：籤桶設定 ============ -->
      <div class="head">
        <h1>餐廳抽籤</h1>
        <span class="sub mono">LUCKY DRAW</span>
      </div>

      <div class="setup">
        <section class="left">
          <div class="modes">
            <button class="mode" [class.on]="mode() === 'fav'" (click)="setMode('fav')">喜好清單</button>
            <button class="mode" [class.on]="mode() === 'all'" (click)="setMode('all')">依區域</button>
          </div>

          @if (mode() === 'all') {
            <div class="filterrow">
              <select [ngModel]="district()" (ngModelChange)="setDistrict($event)">
                <option value="">全部行政區</option>
                @for (d of districts(); track d.name) {
                  <option [value]="d.name">{{ d.name }}（{{ d.count }}）</option>
                }
              </select>
              <input class="kw" type="search" placeholder="搜尋店名…"
                     [ngModel]="keyword()" (ngModelChange)="onKeyword($event)" />
            </div>
          }

          <div class="cands">
            @for (s of candidates(); track s.id) {
              <button class="cand" [class.picked]="inPool(s.id)" (click)="togglePick(s)">
                <span class="cname">{{ s.name }}</span>
                <span class="cdist">{{ s.district }}</span>
                <span class="mark mono">{{ inPool(s.id) ? '✓' : '+' }}</span>
              </button>
            }
            @if (listLoading()) { <p class="note">載入中…</p> }
            @else if (!candidates().length) {
              <p class="note">
                @if (mode() === 'fav') { 喜好清單是空的——先去列表收藏幾家，或改用「依區域」挑選 }
                @else { 沒有符合條件的餐廳 }
              </p>
            }
            @if (mode() === 'all' && hasMore()) {
              <button class="loadmore" (click)="loadMore()">載入更多</button>
            }
          </div>
        </section>

        <section class="right">
          <div class="pool-head">
            <span>抽籤槽</span>
            <span class="mono cnt">{{ pool().length }}/{{ MAX_POOL }}</span>
          </div>

          <div class="customrow">
            <input maxlength="20" placeholder="自訂選項（例：對面小七隨便買）"
                   [ngModel]="customName()" (ngModelChange)="customName.set($event)"
                   (keydown.enter)="addCustom()" />
            <button (click)="addCustom()" [disabled]="!customName().trim() || pool().length >= MAX_POOL">加入</button>
          </div>

          @if (pool().length) {
            <ul class="poollist">
              @for (p of pool(); track p.id; let i = $index) {
                <li>
                  <span class="dot" [style.background]="sliceColor(i)"></span>
                  <span class="pname">{{ p.name }}</span>
                  @if (p.custom) { <span class="ctag">自訂</span> }
                  <button class="rm" (click)="removeFromPool(p.id)" aria-label="移除">✕</button>
                </li>
              }
            </ul>
          } @else {
            <p class="note">從左側點選餐廳放入，或直接新增自訂選項（至少 2 籤才能開抽）</p>
          }

          <button class="go" [disabled]="pool().length < 2" (click)="toGame()">
            確認，前往抽籤 →
          </button>
        </section>
      </div>
    } @else {
      <!-- ============ 第二階段：輪盤遊戲 ============ -->
      <button class="back" (click)="backToSetup()" [disabled]="spinning()">‹ 返回調整籤桶</button>

      <div class="game">
        <section class="panel">
          <div class="ptag">玩家設定</div>
          <label class="pcount">
            人數
            <select [ngModel]="playerCount()" (ngModelChange)="setPlayerCount(+$event)" [disabled]="spinning()">
              @for (n of [1,2,3,4,5,6]; track n) { <option [value]="n">{{ n }} 人</option> }
            </select>
          </label>

          <div class="chips">
            @for (n of playerIdx(); track n) {
              <button class="pchip" [class.on]="currentPlayer() === n"
                      [style.--pc]="playerColor(n)" (click)="currentPlayer.set(n)" [disabled]="spinning()">
                P{{ n + 1 }}
                <span class="left mono">{{ remaining(n) }}/{{ BOOSTS_PER_PLAYER }}</span>
              </button>
            }
          </div>

          <p class="hint">
            選擇目前玩家後，<b>點擊轉盤區塊</b>即可加權該籤——
            每次隨機提高 1%~5% 中獎率（數值不公開）。加權可用可不用。
          </p>

          @if (boosts().length) {
            <div class="ptag">已下的加權</div>
            <ul class="blist">
              @for (b of boosts(); track $index) {
                <li>
                  <span class="bdot" [style.background]="playerColor(b.player)"></span>
                  P{{ b.player + 1 }} → {{ nameOf(b.slotId) }}
                  <button class="rm" (click)="removeBoost($index)" [disabled]="spinning()" aria-label="移除加權">✕</button>
                </li>
              }
            </ul>
          }

          <button class="go start" (click)="spin()" [disabled]="spinning()">
            {{ spinning() ? '抽籤中…' : (result() !== null ? '再抽一次' : '開始抽籤') }}
          </button>
        </section>

        <section class="wheelwrap">
          <div class="pointer"></div>
          <svg viewBox="0 0 340 340" class="wheel" [class.spinning]="spinning()"
               [style.transform]="'rotate(' + angle() + 'deg)'"
               [style.transition]="spinTransition()"
               (transitionend)="onSpinEnd()">
            <circle cx="170" cy="170" r="166" fill="#0B0E13" stroke="rgba(148,163,184,.3)" stroke-width="2" />
            @for (sl of slices(); track sl.id) {
              <path [attr.d]="sl.d" [attr.fill]="sl.color" fill-opacity="0.88"
                    stroke="#0B0E13" stroke-width="2" class="slice"
                    (click)="onSlice(sl.id)" />
              <text [attr.x]="sl.lx" [attr.y]="sl.ly" [attr.transform]="sl.trot"
                    text-anchor="middle" dominant-baseline="middle" class="slabel"
                    (click)="onSlice(sl.id)">{{ sl.label }}</text>
            }
            <!-- 加權標記：玩家色小圓點（不顯示數值） -->
            @for (m of boostMarks(); track $index) {
              <circle [attr.cx]="m.x" [attr.cy]="m.y" r="5" [attr.fill]="m.color"
                      stroke="#0B0E13" stroke-width="1.5" />
            }
            <circle cx="170" cy="170" r="26" fill="#10141C" stroke="rgba(148,163,184,.4)" stroke-width="2" />
            <text x="170" y="171" text-anchor="middle" dominant-baseline="middle" class="chub">吃</text>
          </svg>
        </section>
      </div>

      <!-- 結果 -->
      @if (result() !== null && !spinning()) {
        <div class="overlay" (click)="closeResult()">
          <div class="resbox" (click)="$event.stopPropagation()">
            <div class="rtag mono">RESULT</div>
            <div class="rname">{{ pool()[result()!].name }}</div>
            <div class="rsub">今天就吃這家！</div>
            <div class="ractions">
              @if (!pool()[result()!].custom) {
                <a class="rbtn primary" [routerLink]="['/stores', pool()[result()!].id]">查看店家優惠</a>
              }
              <button class="rbtn" (click)="spin()">再抽一次</button>
              <button class="rbtn" (click)="closeResult()">關閉</button>
            </div>
          </div>
        </div>
      }
    }
  `,
  styles: `
    :host { display: block; max-width: 1280px; margin: 0 auto; padding: 26px 28px 60px; }
    @media (max-width: 640px) { :host { padding: 20px 16px 60px; } }

    .head { display: flex; align-items: baseline; gap: 12px; }
    h1 { margin: 0; font-size: 24px; font-weight: 900; letter-spacing: .3px; }
    .sub { font-size: 11px; letter-spacing: 2.5px; color: var(--amber); }
    .note { color: var(--muted); font-size: 13px; line-height: 1.9; padding: 14px 4px; }
    .mono { font-family: var(--font-mono); }

    /* ---------- 設定頁 ---------- */
    .setup { margin-top: 20px; display: grid; grid-template-columns: 1fr 340px; gap: 18px; align-items: start; }
    @media (max-width: 860px) { .setup { grid-template-columns: 1fr; } }

    .left, .right { background: var(--panel); border: 1px solid var(--border);
      border-radius: var(--radius-card); padding: 18px; }

    .modes { display: flex; gap: 8px; }
    .mode { padding: 8px 18px; border-radius: var(--radius-pill); font-size: 13.5px; cursor: pointer;
      border: 1px solid rgba(148,163,184,.18); background: transparent; color: var(--text-3); }
    .mode.on { border-color: rgba(77,159,255,.7); color: #DFEAFB; background: var(--accent-tint); }

    .filterrow { margin-top: 12px; display: flex; gap: 8px; }
    .filterrow select, .filterrow .kw { background: var(--bg); border: 1px solid rgba(148,163,184,.16);
      border-radius: 8px; padding: 9px 12px; font-size: 13.5px; color: var(--text); outline: none; }
    .filterrow .kw { flex: 1; min-width: 0; }

    .cands { margin-top: 12px; max-height: 430px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
    .cand { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left;
      padding: 10px 12px; border-radius: 9px; border: 1px solid var(--hairline); background: transparent;
      color: var(--text-2); font-size: 13.5px; cursor: pointer; transition: border-color .12s, background .12s; }
    .cand:hover { border-color: var(--border-strong); background: var(--panel-hover); }
    .cand.picked { border-color: rgba(70,201,138,.55); background: rgba(70,201,138,.08); }
    .cname { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cdist { flex: 1; font-size: 11.5px; color: var(--muted); }
    .mark { flex: 0 0 auto; color: var(--accent); }
    .cand.picked .mark { color: #46C98A; }
    .loadmore { margin-top: 6px; padding: 9px; border-radius: 8px; border: 1px solid var(--border-strong);
      background: transparent; color: var(--accent); font-size: 13px; cursor: pointer; }

    .pool-head { display: flex; justify-content: space-between; align-items: baseline;
      font-size: 14.5px; font-weight: 700; }
    .pool-head .cnt { font-size: 12px; color: var(--amber); }
    .customrow { margin-top: 12px; display: flex; gap: 8px; }
    .customrow input { flex: 1; min-width: 0; background: var(--bg); border: 1px solid rgba(148,163,184,.16);
      border-radius: 8px; padding: 9px 12px; font-size: 13.5px; color: var(--text); outline: none; }
    .customrow input:focus { border-color: var(--accent); }
    .customrow button { padding: 9px 16px; border-radius: 8px; border: 1px solid var(--border-strong);
      background: transparent; color: var(--accent); font-size: 13px; cursor: pointer; }
    .customrow button:disabled { opacity: .4; cursor: default; }

    .poollist { list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .poollist li { display: flex; align-items: center; gap: 10px; padding: 9px 12px;
      border-radius: 9px; border: 1px solid var(--hairline); font-size: 13.5px; }
    .dot { width: 10px; height: 10px; border-radius: 50%; flex: 0 0 auto; }
    .pname { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ctag { font-size: 10.5px; padding: 1px 8px; border-radius: var(--radius-pill);
      border: 1px solid rgba(148,163,184,.3); color: var(--text-3); }
    .rm { flex: 0 0 auto; width: 24px; height: 24px; border: none; border-radius: 6px;
      background: transparent; color: var(--muted); cursor: pointer; font-size: 12px; }
    .rm:hover { color: #FF8787; background: rgba(255,107,107,.1); }

    .go { display: block; width: 100%; margin-top: 16px; padding: 13px; border-radius: 10px; border: none;
      background: linear-gradient(180deg, var(--accent), var(--accent-deep)); color: #06101F;
      font-size: 15px; font-weight: 700; cursor: pointer; transition: opacity .15s, transform .1s; }
    .go:hover:not(:disabled) { opacity: .92; }
    .go:active:not(:disabled) { transform: scale(.985); }
    .go:disabled { opacity: .35; cursor: default; }

    /* ---------- 遊戲頁 ---------- */
    .back { background: transparent; border: none; color: var(--accent); font-size: 14px; cursor: pointer; padding: 0; }
    .back:disabled { opacity: .4; cursor: default; }

    /* 桌機：左右對半，轉盤吃右半 50% */
    .game { margin-top: 18px; display: grid; grid-template-columns: 1fr 1fr; gap: 24px; align-items: start; }
    /* 平板直向／窄螢幕：改直排，轉盤置頂優先呈現，設定面板放下方 */
    @media (max-width: 900px) {
      .game { grid-template-columns: 1fr; gap: 16px; }
      .wheelwrap { order: -1; }
    }

    .panel { background: var(--panel); border: 1px solid var(--border);
      border-radius: var(--radius-card); padding: 18px; }
    .ptag { font-family: var(--font-mono); font-size: 11px; letter-spacing: 2px; color: var(--amber);
      margin-bottom: 10px; }
    .pcount { display: flex; align-items: center; gap: 10px; font-size: 13.5px; color: var(--text-3); }
    .pcount select { background: var(--bg); border: 1px solid rgba(148,163,184,.16); border-radius: 8px;
      padding: 8px 12px; font-size: 13.5px; color: var(--text); outline: none; }

    .chips { margin-top: 12px; display: flex; flex-wrap: wrap; gap: 8px; }
    .pchip { display: inline-flex; align-items: center; gap: 8px; padding: 7px 13px;
      border-radius: var(--radius-pill); font-size: 13px; cursor: pointer;
      border: 1px solid rgba(148,163,184,.22); background: transparent; color: var(--text-3); }
    .pchip .left { font-size: 10.5px; opacity: .8; }
    .pchip.on { border-color: var(--pc); color: var(--pc); background: rgba(255,255,255,.04);
      box-shadow: 0 0 10px color-mix(in srgb, var(--pc) 30%, transparent); }
    .pchip:disabled { opacity: .5; cursor: default; }

    .hint { margin: 14px 0 0; font-size: 12.5px; color: var(--text-3); line-height: 1.8; }
    .hint b { color: var(--text-2); }

    .blist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
    .blist li { display: flex; align-items: center; gap: 9px; padding: 7px 10px; font-size: 13px;
      border: 1px solid var(--hairline); border-radius: 8px; color: var(--text-2); }
    .bdot { width: 9px; height: 9px; border-radius: 50%; flex: 0 0 auto; }
    .blist .rm { margin-left: auto; }

    .start { margin-top: 18px; }

    /* sticky：桌機上面板較長時，捲動也看得到轉盤（sticky 同時是 pointer 的定位錨點） */
    .wheelwrap { position: sticky; top: calc(var(--nav-h) + 8px); display: flex;
      justify-content: center; padding: 20px 0; }
    @media (max-width: 900px) { .wheelwrap { position: relative; top: auto; padding: 8px 0 4px; } }
    .pointer { position: absolute; top: 6px; left: 50%; transform: translateX(-50%); z-index: 2;
      width: 0; height: 0; border-left: 12px solid transparent; border-right: 12px solid transparent;
      border-top: 20px solid var(--amber); filter: drop-shadow(0 3px 6px rgb(0 0 0 / 50%)); }
    .wheel { width: min(620px, 100%); height: auto; will-change: transform; }
    @media (max-width: 900px) { .wheel { width: min(520px, 94vw); } }
    .slice { cursor: pointer; transition: fill-opacity .12s; }
    .wheel:not(.spinning) .slice:hover { fill-opacity: 1; }
    .wheel.spinning .slice { cursor: default; }
    .slabel { font-size: 12px; font-weight: 700; fill: #0B0E13; cursor: pointer; user-select: none;
      pointer-events: none; }
    .chub { font-size: 18px; font-weight: 900; fill: var(--amber); }

    /* 結果 overlay */
    .overlay { position: fixed; inset: 0; z-index: 100; background: rgba(4,6,10,.82);
      backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: 24px; }
    .resbox { background: var(--panel); border: 1px solid var(--border-strong);
      border-radius: 16px; padding: 36px 40px; text-align: center; max-width: 420px; width: 100%;
      box-shadow: 0 30px 80px rgb(0 0 0 / 60%); }
    .rtag { font-size: 11px; letter-spacing: 3px; color: var(--amber); }
    .rname { margin-top: 14px; font-size: 26px; font-weight: 900; line-height: 1.35; }
    .rsub { margin-top: 8px; font-size: 13.5px; color: var(--text-3); }
    .ractions { margin-top: 24px; display: flex; flex-direction: column; gap: 9px; }
    .rbtn { display: block; padding: 11px; border-radius: 9px; font-size: 14px; cursor: pointer;
      border: 1px solid var(--border-strong); background: transparent; color: var(--text-2);
      text-decoration: none; }
    .rbtn:hover { border-color: var(--accent); color: var(--accent); }
    .rbtn.primary { border: none; background: linear-gradient(180deg, var(--accent), var(--accent-deep));
      color: #06101F; font-weight: 700; }
  `,
})
export class RouletteComponent {
  private stores = inject(StoresService);
  readonly favs = inject(FavoritesService);

  readonly MAX_POOL = MAX_POOL;
  readonly BOOSTS_PER_PLAYER = BOOSTS_PER_PLAYER;

  // ---- 階段 ----
  phase = signal<'setup' | 'game'>('setup');

  // ---- 設定頁狀態 ----
  mode = signal<'fav' | 'all'>('fav');
  district = signal('');
  keyword = signal('');
  candidates = signal<StoreListItem[]>([]);
  listLoading = signal(false);
  hasMore = signal(false);
  districts = signal<Meta['districts']>([]);
  customName = signal('');
  pool = signal<PoolItem[]>(loadPool());
  private page = 1;
  private kwTimer: ReturnType<typeof setTimeout> | null = null;

  // ---- 遊戲狀態 ----
  playerCount = signal(1);
  currentPlayer = signal(0);
  boosts = signal<Boost[]>([]);
  spinning = signal(false);
  result = signal<number | null>(null);
  angle = signal(0);
  spinTransition = signal('none');

  playerIdx = computed(() => Array.from({ length: this.playerCount() }, (_, i) => i));

  /** 轉盤扇區（等分呈現——加權量不反映在視覺上，保持「不公開」） */
  slices = computed(() => {
    const items = this.pool();
    const n = items.length;
    if (n < 2) return [];
    const C = 170, R = 160;
    const step = 360 / n;
    return items.map((item, i) => {
      const a0 = i * step - 90, a1 = (i + 1) * step - 90, mid = (a0 + a1) / 2;
      const p0 = polar(C, R, a0), p1 = polar(C, R, a1);
      const lp = polar(C, R * 0.62, mid);
      return {
        id: item.id,
        d: `M ${C} ${C} L ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} A ${R} ${R} 0 ${step > 180 ? 1 : 0} 1 ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Z`,
        color: SLICE_COLORS[i % SLICE_COLORS.length],
        label: item.name.length > 5 ? item.name.slice(0, 5) + '…' : item.name,
        lx: lp.x.toFixed(1), ly: lp.y.toFixed(1),
        trot: `rotate(${(mid + 90).toFixed(1)} ${lp.x.toFixed(1)} ${lp.y.toFixed(1)})`,
      };
    });
  });

  /** 加權標記位置（玩家色點，沿扇區外緣排開） */
  boostMarks = computed(() => {
    const items = this.pool();
    const n = items.length;
    if (n < 2) return [];
    const step = 360 / n;
    // 每籤的標記沿扇區外緣「置中」排開：先數總數，再算每顆的角度偏移
    const totals = new Map<string, number>();
    for (const b of this.boosts()) totals.set(b.slotId, (totals.get(b.slotId) || 0) + 1);
    const seen = new Map<string, number>();
    return this.boosts().map(b => {
      const i = items.findIndex(p => p.id === b.slotId);
      const k = seen.get(b.slotId) || 0;
      seen.set(b.slotId, k + 1);
      const m = totals.get(b.slotId) || 1;
      const mid = (i + 0.5) * step - 90;
      const pt = polar(170, 160 * 0.86, mid + (k - (m - 1) / 2) * 9);
      return { x: pt.x.toFixed(1), y: pt.y.toFixed(1), color: playerColorOf(b.player) };
    });
  });

  constructor() {
    this.favs.load();
    this.loadFavCandidates();
    this.stores.meta().subscribe({ next: m => this.districts.set(m.districts), error: () => {} });
    // 籤桶變動即保存（保留到下次進來；換人登出不清——籤桶屬裝置不含個資）
    effect(() => localStorage.setItem(POOL_KEY, JSON.stringify(this.pool())));
    // 喜好清單載回後刷新左側（僅 fav 模式）
    effect(() => {
      this.favs.ids();
      if (this.mode() === 'fav' && !this.favs.loading()) this.loadFavCandidates();
    });
  }

  // ================= 設定頁 =================
  setMode(m: 'fav' | 'all'): void {
    this.mode.set(m);
    this.candidates.set([]);
    if (m === 'fav') this.loadFavCandidates();
    else this.loadAllCandidates(true);
  }

  setDistrict(d: string): void { this.district.set(d); this.loadAllCandidates(true); }

  onKeyword(v: string): void {
    this.keyword.set(v);
    if (this.kwTimer) clearTimeout(this.kwTimer);
    this.kwTimer = setTimeout(() => this.loadAllCandidates(true), 300);
  }

  private loadFavCandidates(): void {
    const ids = [...this.favs.ids()];
    if (!ids.length) { this.candidates.set([]); this.hasMore.set(false); return; }
    this.listLoading.set(true);
    this.stores.byIds(ids).subscribe({
      next: r => { this.candidates.set(r.items); this.hasMore.set(false); this.listLoading.set(false); },
      error: () => this.listLoading.set(false),
    });
  }

  private loadAllCandidates(reset: boolean): void {
    if (reset) { this.page = 1; this.candidates.set([]); }
    this.listLoading.set(true);
    this.stores.list({
      category: '食品餐飲', district: this.district(), keyword: this.keyword().trim(),
      page: this.page, limit: 30,
    }).subscribe({
      next: r => {
        this.candidates.update(cur => [...cur, ...r.items]);
        this.hasMore.set(this.page < r.pages);
        this.page++;
        this.listLoading.set(false);
      },
      error: () => this.listLoading.set(false),
    });
  }

  loadMore(): void { this.loadAllCandidates(false); }

  inPool(id: string): boolean { return this.pool().some(p => p.id === id); }

  togglePick(s: StoreListItem): void {
    if (this.inPool(s.id)) { this.removeFromPool(s.id); return; }
    if (this.pool().length >= MAX_POOL) return;
    this.pool.update(cur => [...cur, { id: s.id, name: s.name, district: s.district, custom: false }]);
  }

  removeFromPool(id: string): void {
    this.pool.update(cur => cur.filter(p => p.id !== id));
    this.boosts.update(cur => cur.filter(b => b.slotId !== id)); // 籤被移除，其上的加權一併作廢
  }

  addCustom(): void {
    const name = this.customName().trim();
    if (!name || this.pool().length >= MAX_POOL) return;
    this.pool.update(cur => [...cur, { id: 'c' + Date.now(), name, custom: true }]);
    this.customName.set('');
  }

  toGame(): void {
    if (this.pool().length < 2) return;
    // 籤桶可能改過：清掉指向已移除籤的加權（removeFromPool 已處理，這裡保險再過濾一次）
    const ids = new Set(this.pool().map(p => p.id));
    this.boosts.update(cur => cur.filter(b => ids.has(b.slotId)));
    this.result.set(null);
    this.phase.set('game');
  }

  backToSetup(): void {
    if (this.spinning()) return;
    this.result.set(null);
    this.phase.set('setup');
  }

  // ================= 遊戲頁 =================
  playerColor(n: number): string { return playerColorOf(n); }
  sliceColor(i: number): string { return SLICE_COLORS[i % SLICE_COLORS.length]; }
  nameOf(slotId: string): string { return this.pool().find(p => p.id === slotId)?.name || '?'; }

  remaining(player: number): number {
    return BOOSTS_PER_PLAYER - this.boosts().filter(b => b.player === player).length;
  }

  setPlayerCount(n: number): void {
    this.playerCount.set(n);
    if (this.currentPlayer() >= n) this.currentPlayer.set(0);
    this.boosts.update(cur => cur.filter(b => b.player < n)); // 減少人數時，超出玩家的加權作廢
  }

  onSlice(slotId: string): void {
    if (this.spinning()) return;
    const player = this.currentPlayer();
    if (this.remaining(player) <= 0) return;
    // 隱藏加權量：絕對中獎率 +1% ~ +5%（不顯示給任何玩家）
    const amount = 0.01 + Math.random() * 0.04;
    this.boosts.update(cur => [...cur, { player, slotId, amount }]);
  }

  removeBoost(i: number): void {
    if (this.spinning()) return;
    this.boosts.update(cur => cur.filter((_, idx) => idx !== i));
  }

  /** 加權後的中獎機率：基礎均分 1/n，每次加權疊加其隱藏量，最後以總和正規化 */
  private weights(): number[] {
    const items = this.pool();
    const base = 1 / items.length;
    return items.map(it =>
      base + this.boosts().filter(b => b.slotId === it.id).reduce((s, b) => s + b.amount, 0));
  }

  spin(): void {
    if (this.spinning() || this.pool().length < 2) return;
    this.result.set(null);

    // 先抽出結果，再讓轉盤「演」到那個位置
    const w = this.weights();
    const total = w.reduce((s, x) => s + x, 0);
    let r = Math.random() * total, winner = 0;
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) { winner = i; break; } }

    // 目標角：指針在正上方；扇區自 12 點鐘順時針排列
    const step = 360 / this.pool().length;
    const p = (winner + 0.18 + Math.random() * 0.64) * step; // 落點避開扇區邊線
    const cur = ((this.angle() % 360) + 360) % 360;
    const delta = (7 + Math.floor(Math.random() * 3)) * 360 + ((360 - p) - cur + 720) % 360;

    this.pendingWinner = winner;
    this.spinning.set(true);
    // 先解除 transition 並歸一化目前角度，強制 reflow 後再套動畫，避免瞬間回捲
    this.spinTransition.set('none');
    this.angle.set(cur);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      // 前段快、尾段拖長慢慢停：8 秒 + 極平的收尾曲線，增加「到底停哪」的懸念
      this.spinTransition.set('transform 8s cubic-bezier(0.1, 0.72, 0.08, 1)');
      this.angle.set(cur + delta);
    }));
  }

  private pendingWinner = 0;

  onSpinEnd(): void {
    if (!this.spinning()) return;
    this.spinning.set(false);
    this.result.set(this.pendingWinner);
  }

  closeResult(): void { this.result.set(null); }
}

// ---------- 純函式 ----------
function polar(c: number, r: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: c + r * Math.cos(rad), y: c + r * Math.sin(rad) };
}

function playerColorOf(n: number): string {
  return PLAYER_COLORS[n % PLAYER_COLORS.length];
}

function loadPool(): PoolItem[] {
  try {
    const raw = localStorage.getItem(POOL_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(0, MAX_POOL) : [];
  } catch { return []; }
}
