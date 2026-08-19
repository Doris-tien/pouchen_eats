import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { Meta, Store, StoreListResponse } from './types';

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
  readonly meta$: Observable<Meta> = this.http.get<Meta>('/api/stores/meta').pipe(shareReplay(1));

  list(q: StoreQuery): Observable<StoreListResponse> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(q)) {
      if (v !== undefined && v !== null && v !== '') params = params.set(k, String(v));
    }
    return this.http.get<StoreListResponse>('/api/stores', { params });
  }

  get(id: string): Observable<Store> {
    return this.http.get<Store>(`/api/stores/${id}`);
  }
}
