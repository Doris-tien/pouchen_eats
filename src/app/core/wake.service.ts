import { Injectable, signal } from '@angular/core';

/** 冷啟動提示：API 重試期間顯示「喚醒服務中」橫幅 */
@Injectable({ providedIn: 'root' })
export class WakeService {
  readonly waking = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;

  show(): void {
    this.waking.set(true);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.waking.set(false), 20000); // 安全網
  }

  hide(): void {
    if (this.timer) clearTimeout(this.timer);
    this.waking.set(false);
  }
}
