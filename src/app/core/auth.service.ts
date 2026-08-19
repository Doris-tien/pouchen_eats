import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

const TOKEN_KEY = 'pe_token';
const NAME_KEY = 'pe_name';
const API = environment.apiBase;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);

  readonly userName = signal<string>(localStorage.getItem(NAME_KEY) || '');

  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  get isLoggedIn(): boolean {
    return !!this.token;
  }

  async login(empNo: string, password: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{ token: string; name: string }>(`${API}/api/auth/login`, { empNo, password })
    );
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(NAME_KEY, res.name || empNo);
    this.userName.set(res.name || empNo);
  }

  async activate(empNo: string, password: string): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/api/auth/activate`, { empNo, password }));
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(NAME_KEY);
    this.userName.set('');
    this.router.navigateByUrl('/login');
  }
}
