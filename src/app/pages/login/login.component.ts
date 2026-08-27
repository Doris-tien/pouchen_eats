import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/auth.service';
import { CHANGELOG, CURRENT_VERSION } from '../../core/changelog';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="wrap">
      <div class="card">
        <div class="topline"></div>

        <div class="title">
          <span class="name">Pouchen Eats</span>
          <span class="sub">TAICHUNG</span>
        </div>
        <p class="lead">{{ mode() === 'login' ? '請使用員工工號登入' : '首次使用，請設定密碼' }}</p>
        <p class="note">本站顯示寶成特約商店資訊，商店資料不定期更新。</p>

        <form (ngSubmit)="submit()">
          <label class="field">
            <span class="tag">工號 / EMPLOYEE ID</span>
            <input name="empNo" [(ngModel)]="empNo" autocomplete="username" class="mono"
                   inputmode="text" placeholder="員工工號" required />
          </label>

          <label class="field">
            <span class="tag">密碼 / PASSWORD</span>
            <input name="password" [(ngModel)]="password" type="password"
                   [autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'"
                   placeholder="{{ mode() === 'login' ? '密碼' : '8-16 字元，含英文與數字' }}" required />
          </label>

          @if (mode() === 'activate') {
            <label class="field">
              <span class="tag">確認密碼 / CONFIRM</span>
              <input name="password2" [(ngModel)]="password2" type="password"
                     autocomplete="new-password" placeholder="再輸入一次" required />
            </label>
          }

          @if (mode() === 'login') {
            <div class="checks">
              <label class="check">
                <input type="checkbox" name="remember" [(ngModel)]="remember" />記住工號
              </label>
              <label class="check">
                <input type="checkbox" name="rememberPwd" [(ngModel)]="rememberPwd" />記住密碼（下次自動填入）
              </label>
            </div>
          }

          @if (error()) { <p class="error">{{ error() }}</p> }

          <button class="submit" type="submit" [disabled]="busy()">
            {{ busy() ? '請稍候…' : mode() === 'login' ? '登入' : '設定密碼並啟用' }}
          </button>

          @if (mode() === 'login') {
            <p class="hint">
              @if (rememberPwd) { 密碼會存在這台裝置的瀏覽器中，公用電腦請勿勾選 }
              @else { 也可交由瀏覽器的密碼管理員儲存（登入後會出現詢問） }
            </p>
          }
        </form>

        <p class="switch">
          <a href="javascript:;" (click)="toggleMode()">
            {{ mode() === 'login' ? '首次使用？啟用帳號' : '返回登入' }}
          </a>
        </p>

        @if (mode() === 'login') {
          <!-- 忘記密碼由管理者用 server/src/manage-users.js reset <工號> 處理。
               想改成顯示你的姓名或分機，直接改下面這行文字即可。 -->
          <p class="forgot">忘記密碼？請聯繫管理者協助重設</p>
        }
      </div>

      <!-- 版本履歷：更新內容維護於 src/app/core/changelog.ts -->
      <div class="changelog">
        <div class="cl-head">
          <span class="cl-tag">版本履歷 / CHANGELOG</span>
          <span class="cl-cur mono">{{ currentVersion }}</span>
        </div>
        @for (e of changelog; track e.version) {
          <div class="cl-entry">
            <div class="cl-ver">
              <span class="mono v">{{ e.version }}</span>
              <span class="mono d">{{ e.date }}</span>
            </div>
            <ul>
              @for (it of e.items; track it) { <li>{{ it }}</li> }
            </ul>
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    /* 網格 + 頂部藍光的深色背景。桌機：登入卡＋版本履歷左右並排；窄螢幕（手機/平板直向）改直排 */
    .wrap { min-height: 100dvh; display: flex; flex-direction: row; align-items: center;
      justify-content: center; gap: 36px; padding: 24px;
      background-image:
        radial-gradient(ellipse 900px 500px at 50% -10%, rgba(77,159,255,.07), transparent),
        linear-gradient(rgba(77,159,255,.035) 1px, transparent 1px),
        linear-gradient(90deg, rgba(77,159,255,.035) 1px, transparent 1px);
      background-size: auto, 48px 48px, 48px 48px; }
    @media (max-width: 900px) { .wrap { flex-direction: column; gap: 22px; } }

    .card { position: relative; width: 100%; max-width: 420px;
      background: rgba(17,21,29,.92); border: 1px solid rgba(148,163,184,.14);
      border-radius: 14px; padding: 36px 34px 30px; box-shadow: 0 24px 60px rgb(0 0 0 / 50%); }
    .topline { position: absolute; top: 0; left: 34px; right: 34px; height: 1px;
      background: linear-gradient(90deg, transparent, rgba(77,159,255,.9), transparent); }

    .title { display: flex; align-items: baseline; gap: 10px; }
    .title .name { font-size: 26px; font-weight: 900; letter-spacing: .5px; }
    .title .sub { font-family: var(--font-mono); font-size: 11px; letter-spacing: 2.5px; color: var(--amber); }
    .lead { margin: 8px 0 0; font-size: 14px; color: #9AA4B5; }
    .note { margin: 6px 0 0; font-size: 12px; color: var(--muted); }

    form { margin-top: 26px; display: flex; flex-direction: column; gap: 16px; }
    .field { display: flex; flex-direction: column; gap: 7px; }
    .tag { font-family: var(--font-mono); font-size: 11px; letter-spacing: 1.5px; color: var(--text-3); }
    input[type=text], input[type=password], input:not([type]) {
      background: var(--bg); border: 1px solid var(--border-strong); border-radius: var(--radius-input);
      padding: 12px 14px; font-size: 15px; color: var(--text); outline: none; width: 100%; }
    input:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(77,159,255,.15); }

    .checks { display: flex; flex-direction: column; gap: 9px; }
    .check { display: flex; align-items: center; gap: 9px; font-size: 13.5px; color: #B8C1D0; cursor: pointer; }
    .check input { accent-color: var(--accent); width: 15px; height: 15px; }

    .submit { margin-top: 8px; width: 100%; padding: 13px; border: none; border-radius: 9px;
      background: linear-gradient(180deg, var(--accent), var(--accent-deep));
      color: #06101F; font-size: 16px; font-weight: 700; letter-spacing: 4px; cursor: pointer;
      box-shadow: 0 6px 20px rgba(77,159,255,.28); transition: filter .15s, box-shadow .15s; }
    .submit:hover:not(:disabled) { filter: brightness(1.1); box-shadow: 0 8px 26px rgba(77,159,255,.4); }
    .submit:disabled { opacity: .6; cursor: default; }

    .error { color: #FF6B6B; font-size: 13px; margin: 0; }
    .hint { margin: 0; font-size: 12px; color: var(--muted); text-align: center; line-height: 1.6; }
    .switch { margin: 16px 0 0; text-align: center; font-size: 13.5px; }
    .forgot { margin: 10px 0 0; text-align: center; font-size: 12px; color: var(--muted); }

    /* 版本履歷：桌機在右側、與登入卡等高並限制高度（內容多時自己捲）；窄螢幕移到卡片下方 */
    .changelog { width: 100%; max-width: 460px; background: rgba(17,21,29,.6);
      border: 1px solid var(--border); border-radius: 12px; padding: 18px 22px 8px;
      max-height: min(560px, 78dvh); overflow-y: auto; }
    @media (max-width: 900px) { .changelog { max-width: 420px; max-height: none; overflow: visible; } }
    .cl-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
    .cl-tag { font-family: var(--font-mono); font-size: 11px; letter-spacing: 2px; color: var(--amber); }
    .cl-cur { font-size: 11px; color: var(--text-3); }
    .cl-entry { padding: 10px 0; border-top: 1px solid var(--hairline); }
    .cl-ver { display: flex; align-items: baseline; gap: 10px; }
    .cl-ver .v { font-size: 12.5px; color: var(--accent); font-weight: 600; }
    .cl-ver .d { font-size: 11px; color: var(--muted); }
    .cl-entry ul { margin: 7px 0 4px; padding-left: 18px; }
    .cl-entry li { font-size: 12.5px; color: var(--text-3); line-height: 1.8; }
  `,
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly changelog = CHANGELOG;
  readonly currentVersion = CURRENT_VERSION;

  empNo = '';
  password = '';
  password2 = '';
  remember = true;
  rememberPwd = false;
  mode = signal<'login' | 'activate'>('login');
  error = signal('');
  busy = signal(false);

  constructor() {
    // 帶入上次登入的工號；若使用者曾勾選「記住密碼」，也一併帶入
    const last = this.auth.lastEmpNo;
    if (last) this.empNo = last;
    const pwd = this.auth.savedPassword;
    if (pwd) { this.password = pwd; this.rememberPwd = true; }
  }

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
        await this.auth.login(this.empNo.trim(), this.password, this.remember, this.rememberPwd);
        this.router.navigateByUrl('/stores');
      } else {
        if (this.password !== this.password2) throw new Error('兩次密碼不一致');
        await this.auth.activate(this.empNo.trim(), this.password);
        await this.auth.login(this.empNo.trim(), this.password, this.remember, this.rememberPwd);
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
