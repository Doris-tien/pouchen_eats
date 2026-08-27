import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Meta, Store, StoreListResponse } from './types';
import { environment } from '../../environments/environment';

const API = environment.apiBase;

export interface StoreQuery {
  category?: string;
  district?: string;
  keyword?: string;
  page?: number;
  limit?: number;
}

@Injectable({ providedIn: 'root' })
export class StoresService {
  private http = inject(HttpClient);

  meta(q: { category?: string; district?: string; keyword?: string } = {}): Observable<Meta> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(q)) {
      if (v) params = params.set(k, String(v));
    }
    return this.http.get<Meta>(`${API}/api/stores/meta`, { params });
  }

  list(q: StoreQuery): Observable<StoreListResponse> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(q)) {
      if (v !== undefined && v !== null && v !== '') params = params.set(k, String(v));
    }
    return this.http.get<StoreListResponse>(`${API}/api/stores`, { params });
  }

  /** 依 id 清單抓店家（喜愛清單頁用；後端一次最多 300 筆、不分頁） */
  byIds(ids: string[]): Observable<StoreListResponse> {
    const params = new HttpParams().set('ids', ids.join(','));
    return this.http.get<StoreListResponse>(`${API}/api/stores`, { params });
  }

  get(id: string): Observable<Store> {
    return this.http.get<Store>(`${API}/api/stores/${id}`);
  }
}
