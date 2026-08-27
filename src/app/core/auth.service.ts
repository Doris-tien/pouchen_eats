import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { ListStateService } from './list-state.service';
import { FavoritesService } from './favorites.service';

const TOKEN_KEY = 'pe_token';
const NAME_KEY = 'pe_name';
const EMPNO_KEY = 'pe_last_empno';
const PWD_KEY = 'pe_saved_pwd';
const API = environment.apiBase;

// 密碼以 base64 存放。這只是「避免被隨手看見」的遮蔽，**不是加密**——
// 任何能操作這台電腦或開 DevTools 的人都能還原。經評估：站內資料為公司福利資訊、
// 敏感度低，且此功能為使用者自行勾選（預設關閉），故接受這個取捨。
const enc = (s: string) => btoa(encodeURIComponent(s));
const dec = (s: string) => { try { return decodeURIComponent(atob(s)); } catch { return ''; } };

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private listState = inject(ListStateService);
  private favorites = inject(FavoritesService);

  readonly userName = signal<string>(localStorage.getItem(NAME_KEY) || '');

  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  get isLoggedIn(): boolean {
    return !!this.token;
  }

  /** 上次登入的工號（記住工號功能） */
  get lastEmpNo(): string {
    return localStorage.getItem(EMPNO_KEY) || '';
  }

  /** 已儲存的密碼（記住密碼功能，使用者自行勾選才會有值） */
  get savedPassword(): string {
    const v = localStorage.getItem(PWD_KEY);
    return v ? dec(v) : '';
  }

  async login(empNo: string, password: string, rememberEmpNo = true, rememberPwd = false): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{ token: string; name: string }>(`${API}/api/auth/login`, { empNo, password })
    );
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(NAME_KEY, res.name || empNo);

    if (rememberEmpNo || rememberPwd) localStorage.setItem(EMPNO_KEY, empNo);
    else localStorage.removeItem(EMPNO_KEY);

    if (rememberPwd) localStorage.setItem(PWD_KEY, enc(password));
    else localStorage.removeItem(PWD_KEY);

    this.userName.set(res.name || empNo);
  }

  async activate(empNo: string, password: string): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/api/auth/activate`, { empNo, password }));
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(NAME_KEY);
    localStorage.removeItem(PWD_KEY); // 主動登出時清掉記住的密碼（工號保留，方便下次輸入）
    this.userName.set('');
    this.listState.clear(); // 清掉列表快照，避免換人登入看到上一位的狀態
    this.favorites.clear(); // 清掉收藏快取，避免換人登入看到上一位的收藏
    this.router.navigateByUrl('/login');
  }
}
