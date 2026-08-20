import { Component, inject, signal } from '@angular/core';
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
          <button class="logout" (click)="auth.logout()">登出</button>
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

  reload(): void {
    location.reload();
  }

  scrollTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
