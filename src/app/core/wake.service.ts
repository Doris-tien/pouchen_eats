import { Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';

/** 冷啟動提示 + 預熱：API 重試期間顯示「喚醒服務中」橫幅 */
@Injectable({ providedIn: 'root' })
export class WakeService {
  readonly waking = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;

  show(): void {
    this.waking.set(true);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.waking.set(false), 90000); // 安全網（覆蓋冷啟動）
  }

  hide(): void {
    if (this.timer) clearTimeout(this.timer);
    this.waking.set(false);
  }

  /**
   * 預熱：開站就先叫醒後端（不走 interceptor，避免干擾 retry 統計）。
   * 使用者還在輸入帳密時，容器已經在開機了。
   */
  warmUp(): void {
    fetch(`${environment.apiBase}/api/health`, { cache: 'no-store' }).catch(() => {});
  }
}
