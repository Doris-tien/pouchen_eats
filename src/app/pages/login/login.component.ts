import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="login-wrap">
      <div class="login-card">
        <h1>寶成特約商店<span>台中</span></h1>
        <p class="sub">{{ mode() === 'login' ? '請使用員工工號登入' : '首次使用，請設定密碼' }}</p>

        <form (ngSubmit)="submit()">
          <label>
            工號
            <input name="empNo" [(ngModel)]="empNo" autocomplete="username"
                   inputmode="text" placeholder="員工工號" required />
          </label>
          <label>
            密碼
            <input name="password" [(ngModel)]="password" type="password"
                   [autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'"
                   placeholder="{{ mode() === 'login' ? '密碼' : '8-16 字元，含英文+數字+符號' }}" required />
          </label>
          @if (mode() === 'activate') {
            <label>
              確認密碼
              <input name="password2" [(ngModel)]="password2" type="password"
                     autocomplete="new-password" placeholder="再輸入一次" required />
            </label>
          }
          @if (error()) { <p class="error">{{ error() }}</p> }
          <button type="submit" [disabled]="busy()">
            {{ busy() ? '請稍候…' : mode() === 'login' ? '登入' : '設定密碼並啟用' }}
          </button>
        </form>

        <button class="link" type="button" (click)="toggleMode()">
          {{ mode() === 'login' ? '首次使用？啟用帳號' : '返回登入' }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .login-wrap { min-height: 100dvh; display: grid; place-items: center; padding: 16px; }
    .login-card { width: 100%; max-width: 360px; background: var(--card); border-radius: 16px;
      padding: 28px 24px; box-shadow: 0 4px 24px rgb(0 0 0 / 8%); }
    h1 { margin: 0 0 4px; font-size: 1.4rem; }
    h1 span { font-size: .8rem; color: var(--accent); margin-left: 6px; vertical-align: middle; }
    .sub { color: var(--muted); margin: 0 0 20px; font-size: .9rem; }
    label { display: block; font-size: .85rem; color: var(--muted); margin-bottom: 12px; }
    input { display: block; width: 100%; box-sizing: border-box; margin-top: 4px; padding: 10px 12px;
      border: 1px solid var(--border); border-radius: 10px; font-size: 1rem; background: var(--bg); }
    input:focus { outline: 2px solid var(--accent); border-color: transparent; }
    button[type=submit] { width: 100%; margin-top: 8px; padding: 12px; border: 0; border-radius: 10px;
      background: var(--accent); color: #fff; font-size: 1rem; cursor: pointer; }
    button[type=submit]:disabled { opacity: .6; }
    .link { display: block; margin: 14px auto 0; background: none; border: 0; color: var(--accent);
      font-size: .85rem; cursor: pointer; }
    .error { color: #d33; font-size: .85rem; margin: 4px 0 8px; }
  `,
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  empNo = '';
  password = '';
  password2 = '';
  mode = signal<'login' | 'activate'>('login');
  error = signal('');
  busy = signal(false);

  toggleMode(): void {
    this.mode.set(this.mode() === 'login' ? 'activate' : 'login');
    this.error.set('');
  }

  async submit(): Promise<void> {
    this.error.set('');
    if (!this.empNo || !this.password) return;
    this.busy.set(true);
    try {
      if (this.mode() === 'login') {
        await this.auth.login(this.empNo.trim(), this.password);
        this.router.navigateByUrl('/stores');
      } else {
        if (this.password !== this.password2) throw new Error('兩次密碼不一致');
        await this.auth.activate(this.empNo.trim(), this.password);
        await this.auth.login(this.empNo.trim(), this.password);
        this.router.navigateByUrl('/stores');
      }
    } catch (e) {
      const he = e as HttpErrorResponse;
      if (he?.error?.needActivation) {
        this.mode.set('activate');
        this.error.set('此帳號尚未啟用，請設定密碼');
      } else {
        this.error.set(he?.error?.error || (e as Error).message || '發生錯誤，請稍後再試');
      }
    } finally {
      this.busy.set(false);
    }
  }
}
