import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { retry, throwError, timeout, timer, finalize, catchError } from 'rxjs';
import { AuthService } from './auth.service';
import { WakeService } from './wake.service';

/**
 * API 攔截器：
 * 1. 自動附加 JWT
 * 2. 冷啟動對策：timeout 15s + 指數退避重試 3 次（1s→2s→4s），期間顯示喚醒提示
 * 3. 401 自動登出
 */
export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const wake = inject(WakeService);

  const isApi = req.url.includes('/api/'); // 相對(dev)或絕對(prod Render)都涵蓋
  let r = req;
  if (isApi && auth.token) {
    r = req.clone({ setHeaders: { Authorization: `Bearer ${auth.token}` } });
  }

  const retriable = (err: unknown) =>
    err instanceof HttpErrorResponse
      ? err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504
      : (err as Error)?.name === 'TimeoutError';

  // 免費方案冷啟動要 50 秒以上，且 502/504 是「秒回」的，
  // 所以退避間隔必須夠長，總等待時間才能覆蓋冷啟動（約 75 秒）。
  const BACKOFF_MS = [3000, 6000, 10000, 15000, 20000, 20000];

  return next(r).pipe(
    timeout(30000),
    retry({
      count: BACKOFF_MS.length,
      delay: (err, retryCount) => {
        if (!retriable(err)) return throwError(() => err);
        wake.show();
        return timer(BACKOFF_MS[retryCount - 1] ?? 20000);
      },
    }),
    finalize(() => wake.hide()),
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && !req.url.includes('/auth/')) {
        auth.logout();
      }
      return throwError(() => err);
    })
  );
};
