import { Component, inject } from '@angular/core';
import { RouterOutlet, RouterLink } from '@angular/router';
import { AuthService } from './core/auth.service';
import { WakeService } from './core/wake.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink],
  template: `
    @if (wake.waking()) {
      <div class="wake">正在喚醒服務，請稍候…</div>
    }
    @if (auth.isLoggedIn) {
      <header>
        <a routerLink="/stores" class="brand">寶成特約商店 <span>台中</span></a>
        <button class="logout" (click)="auth.logout()">登出</button>
      </header>
    }
    <main><router-outlet /></main>
  `,
  styles: `
    .wake { position: fixed; top: 0; left: 0; right: 0; z-index: 99; text-align: center;
      background: var(--accent); color: #fff; padding: 6px; font-size: .85rem; }
    header { display: flex; justify-content: space-between; align-items: center;
      padding: 12px 16px; background: var(--card); border-bottom: 1px solid var(--border); }
    .brand { font-weight: 700; text-decoration: none; color: inherit; }
    .brand span { color: var(--accent); font-size: .8rem; }
    .logout { background: none; border: 1px solid var(--border); border-radius: 8px;
      padding: 6px 12px; cursor: pointer; color: var(--muted); }
    main { max-width: 1080px; margin: 0 auto; padding: 0 16px 48px; }
  `,
})
export class AppComponent {
  readonly auth = inject(AuthService);
  readonly wake = inject(WakeService);
}
