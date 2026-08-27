import { Component, HostListener, inject, signal } from '@angular/core';
import { RouterOutlet, RouterLink } from '@angular/router';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';
import { AuthService } from './core/auth.service';
import { WakeService } from './core/wake.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink],
  template: `
    @if (auth.isLoggedIn) {
      <header>
        <div class="inner">
          <a routerLink="/stores" class="brand">
            <span class="name">Pouchen Eats</span>
            <span class="sub">TAICHUNG</span>
          </a>
          <div class="actions">
            <div class="menu-wrap">
              <button class="fn" [class.open]="menuOpen()" (click)="toggleMenu($event)"
                      aria-haspopup="menu" [attr.aria-expanded]="menuOpen()">
                功能
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6" /></svg>
              </button>
              @if (menuOpen()) {
                <div class="menu" role="menu" (click)="$event.stopPropagation()">
                  <a class="item" role="menuitem" routerLink="/favorites" (click)="closeMenu()">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2.6l2.9 6 6.6.9-4.8 4.5 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z" />
                    </svg>
                    喜愛清單
                  </a>
                  <button class="item soon" role="menuitem" disabled>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                      <path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" />
                    </svg>
                    收藏地圖 <span class="badge">即將推出</span>
                  </button>
                  <a class="item" role="menuitem" routerLink="/roulette" (click)="closeMenu()">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                      <rect x="3" y="3" width="18" height="18" rx="4" />
                      <circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
                      <circle cx="15.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
                      <circle cx="15.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
                      <circle cx="8.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
                    </svg>
                    餐廳抽籤
                  </a>
                </div>
              }
            </div>
            <button class="logout" (click)="auth.logout()">登出</button>
          </div>
        </div>
      </header>
    }

    @if (wake.waking()) {
      <div class="banner wake">正在喚醒服務，請稍候…</div>
    }
    @if (updateReady()) {
      <div class="banner update">
        有新版本可用
        <button (click)="reload()">立即更新</button>
      </div>
    }

    <main><router-outlet /></main>

    @if (showTop()) {
      <button class="to-top" (click)="scrollTop()" aria-label="回到頂部" title="回到頂部">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
      </button>
    }
  `,
  styles: `
    /* navbar：半透明 + 毛玻璃，固定在最上方。高度須等於 --nav-h（篩選列靠它定位） */
    header { position: sticky; top: 0; z-index: 50; height: var(--nav-h); box-sizing: border-box;
      padding-top: env(safe-area-inset-top, 0px);
      background: rgba(11, 14, 19, .85); backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border); }
    header .inner { height: 52px; max-width: 1280px; margin: 0 auto; padding: 0 28px;
      display: flex; align-items: center; justify-content: space-between; gap: 16px; }
    @media (max-width: 640px) { header .inner { padding: 0 16px; } }

    .brand { display: flex; align-items: baseline; gap: 9px; text-decoration: none; color: inherit; }
    .brand .name { font-size: 17px; font-weight: 900; letter-spacing: .5px; }
    .brand .sub { font-family: var(--font-mono); font-size: 10px; letter-spacing: 2.5px; color: var(--amber); }

    .actions { display: flex; align-items: center; gap: 10px; }

    /* 功能下拉選單 */
    .menu-wrap { position: relative; }
    .fn { display: inline-flex; align-items: center; gap: 7px; padding: 8px 16px;
      border-radius: 8px; border: 1px solid var(--border-strong); background: transparent;
      color: #B8C1D0; font-size: 13.5px; cursor: pointer; transition: border-color .15s, color .15s; }
    .fn:hover, .fn.open { border-color: var(--accent); color: var(--accent); }
    .fn svg { transition: transform .15s; }
    .fn.open svg { transform: rotate(180deg); }
    .menu { position: absolute; top: calc(100% + 8px); right: 0; min-width: 190px; z-index: 60;
      background: var(--panel); border: 1px solid var(--border-strong); border-radius: 12px;
      padding: 6px; box-shadow: 0 18px 50px rgb(0 0 0 / 55%); }
    .menu .item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 12px;
      border: none; border-radius: 8px; background: transparent; text-align: left;
      color: var(--text-2); font-size: 13.5px; cursor: pointer; text-decoration: none; }
    .menu .item svg { flex: 0 0 auto; color: var(--amber); }
    .menu .item:hover:not(:disabled) { background: var(--accent-tint); color: #DFEAFB; }
    .menu .item.soon { color: #5B6478; cursor: default; }
    .menu .item.soon svg { color: #5B6478; }
    .menu .badge { margin-left: auto; font-size: 10.5px; padding: 2px 8px;
      border-radius: var(--radius-pill); border: 1px solid rgba(148,163,184,.25); color: #67718A; }

    .logout { padding: 8px 18px; border-radius: 8px; border: 1px solid var(--border-strong);
      background: transparent; color: #B8C1D0; font-size: 13.5px; cursor: pointer;
      transition: border-color .15s, color .15s; }
    .logout:hover { border-color: var(--accent); color: var(--accent); }

    /* 提示橫幅：出現在 navbar 下方，不遮住 navbar 的操作 */
    .banner { position: fixed; top: var(--nav-h); left: 0; right: 0; z-index: 40;
      text-align: center; padding: 7px; font-size: 13px; color: #06101F; font-weight: 500; }
    .wake { background: linear-gradient(180deg, var(--accent), var(--accent-deep)); }
    .update { background: linear-gradient(180deg, #46C98A, #2FA96D);
      display: flex; gap: 10px; justify-content: center; align-items: center; }
    .update button { background: #06101F; color: #E6EBF2; border: 0; border-radius: 6px;
      padding: 4px 12px; font-size: 12px; cursor: pointer; }

    main { max-width: 1280px; margin: 0 auto; }

    /* 回到頂部：右下角浮動按鈕 */
    .to-top { position: fixed; z-index: 45;
      right: max(20px, env(safe-area-inset-right, 0px));
      bottom: calc(22px + env(safe-area-inset-bottom, 0px));
      width: 44px; height: 44px; border-radius: var(--radius-pill);
      border: 1px solid var(--border-strong); background: rgba(16, 20, 28, .9);
      backdrop-filter: blur(8px); color: var(--accent); cursor: pointer;
      display: grid; place-items: center;
      box-shadow: 0 8px 26px rgb(0 0 0 / 45%); transition: border-color .15s, transform .1s; }
    .to-top:hover { border-color: var(--accent-line); }
    .to-top:active { transform: scale(.93); }
  `,
})
export class AppComponent {
  readonly auth = inject(AuthService);
  readonly wake = inject(WakeService);
  private swUpdate = inject(SwUpdate, { optional: true });

  readonly updateReady = signal(false);
  readonly showTop = signal(false);
  readonly menuOpen = signal(false);

  constructor() {
    // 關掉瀏覽器自己的捲動還原，避免它在返回時搶著捲動、蓋掉我們的還原結果
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

    // 捲超過一個螢幕高度才顯示「回到頂部」
    window.addEventListener('scroll', () => {
      this.showTop.set(window.scrollY > window.innerHeight);
    }, { passive: true });

    this.wake.warmUp(); // 一開站就叫醒後端，縮短使用者感受到的冷啟動

    // PWA 已安裝的使用者若不關掉 app，會一直停在舊版 → 偵測到新版就提示重新載入
    if (this.swUpdate?.isEnabled) {
      this.swUpdate.versionUpdates
        .pipe(filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY'))
        .subscribe(() => this.updateReady.set(true));
    }
  }

  toggleMenu(e: Event): void {
    e.stopPropagation(); // 不讓這次點擊觸發 document 的關閉監聽
    this.menuOpen.update(v => !v);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }

  /** 點選單以外任何地方，或按 Esc，都關閉選單 */
  @HostListener('document:click')
  onDocClick(): void { if (this.menuOpen()) this.menuOpen.set(false); }

  @HostListener('document:keydown.escape')
  onEsc(): void { if (this.menuOpen()) this.menuOpen.set(false); }

  reload(): void {
    location.reload();
  }

  scrollTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
