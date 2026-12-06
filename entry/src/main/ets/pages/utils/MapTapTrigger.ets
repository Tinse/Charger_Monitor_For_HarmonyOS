// A session-only gesture: ten real map-tab taps, not programmatic navigation.
export class MapTapTrigger {
  private count: number = 0;
  private firstAt: number = 0;
  private lastAt: number = 0;

  reset(): void {
    this.count = 0;
    this.firstAt = 0;
    this.lastAt = 0;
  }

  tap(now: number): boolean {
    if (!Number.isFinite(now)) { this.reset(); return false; }
    if (this.count === 0 || now < this.lastAt || now - this.lastAt > 700 || now - this.firstAt > 5000) {
      this.count = 1;
      this.firstAt = now;
    } else {
      this.count++;
    }
    this.lastAt = now;
    if (this.count < 10) return false;
    this.reset();
    return true;
  }
}
