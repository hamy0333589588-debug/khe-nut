export interface FrameMetricsSnapshot {
  readonly fps: number;
  readonly frameTimeMs: number;
  readonly drawCalls: number;
  readonly triangles: number;
}

/**
 * Bộ gom chỉ số hiệu năng không cấp phát bộ nhớ trong vòng lặp khung hình.
 */
export class PerfStatsTracker {
  private frameCount = 0;
  private elapsedSeconds = 0;
  private currentFps = 60;
  private currentFrameMs = 16.7;
  private lastDrawCalls = 0;
  private lastTriangles = 0;

  public recordFrame(dtSeconds: number, drawCalls: number, triangles: number): boolean {
    this.frameCount += 1;
    this.elapsedSeconds += dtSeconds;
    this.lastDrawCalls = drawCalls;
    this.lastTriangles = triangles;

    // Cập nhật chỉ số hiển thị mỗi 0.25 giây để số dễ đọc và không tốn DOM layout
    if (this.elapsedSeconds >= 0.25) {
      this.currentFps = Math.round(this.frameCount / this.elapsedSeconds);
      this.currentFrameMs = Math.round((this.elapsedSeconds / this.frameCount) * 10000) / 10;
      this.frameCount = 0;
      this.elapsedSeconds = 0;
      return true;
    }
    return false;
  }

  public getSnapshot(): FrameMetricsSnapshot {
    return {
      fps: this.currentFps,
      frameTimeMs: this.currentFrameMs,
      drawCalls: this.lastDrawCalls,
      triangles: this.lastTriangles
    };
  }
}
