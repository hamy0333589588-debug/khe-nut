import { clampPixelRatio } from './device';

export type QualityTier = 'low' | 'medium' | 'high';

export interface QualityPreset {
  readonly tier: QualityTier;
  readonly label: string;
  readonly maxPixelRatio: number;
  readonly shadows: boolean;
  readonly shadowMapSize: number;
  readonly fogNear: number;
  readonly fogFar: number;
}

export const QUALITY_PRESETS: Readonly<Record<QualityTier, QualityPreset>> = {
  low: {
    tier: 'low',
    label: 'Thấp',
    maxPixelRatio: 1.0,
    shadows: false,
    shadowMapSize: 512,
    fogNear: 75,
    fogFar: 175
  },
  medium: {
    tier: 'medium',
    label: 'Trung',
    maxPixelRatio: 1.35,
    shadows: true,
    shadowMapSize: 512,
    fogNear: 95,
    fogFar: 215
  },
  high: {
    tier: 'high',
    label: 'Cao',
    maxPixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    fogNear: 115,
    fogFar: 255
  }
};

const TIER_ORDER: readonly QualityTier[] = ['low', 'medium', 'high'];

export function resolvePresetPixelRatio(rawDevicePixelRatio: number, tier: QualityTier): number {
  const preset = QUALITY_PRESETS[tier];
  return clampPixelRatio(rawDevicePixelRatio, preset.maxPixelRatio);
}

export function nextQualityTier(current: QualityTier): QualityTier {
  const idx = TIER_ORDER.indexOf(current);
  const nextIdx = (idx + 1) % TIER_ORDER.length;
  return TIER_ORDER[nextIdx] ?? 'low';
}

export function lowerQualityTier(current: QualityTier): QualityTier | null {
  const idx = TIER_ORDER.indexOf(current);
  if (idx <= 0) {
    return null;
  }
  return TIER_ORDER[idx - 1] ?? null;
}

/**
 * Chọn mức đồ họa mặc định hợp lý cho iPhone X / thiết bị di động.
 * Màn hình nhỏ hơn 900px CSS chiều ngang (như iPhone X 812x375) khởi đầu ở mức Thấp
 * để đảm bảo ổn định FPS và mát máy ngay khi vào game; người chơi có thể đổi bất cứ lúc nào.
 */
export function pickInitialQualityTier(
  viewportWidth: number,
  viewportHeight: number,
  maxTouchPoints: number
): QualityTier {
  const longEdge = Math.max(viewportWidth, viewportHeight);
  if (maxTouchPoints > 0 && longEdge <= 860) {
    return 'low';
  }
  if (maxTouchPoints > 0) {
    return 'medium';
  }
  return 'high';
}

/**
 * Bộ theo dõi tự động hạ mức đồ họa nếu FPS duy trì dưới ngưỡng cho phép.
 */
export class AdaptiveQualityMonitor {
  private lowFpsAccumSeconds = 0;
  private warmupRemainingSeconds = 2.5;
  private autoEnabled = true;

  public setAutoEnabled(enabled: boolean): void {
    this.autoEnabled = enabled;
    this.lowFpsAccumSeconds = 0;
  }

  public isAutoEnabled(): boolean {
    return this.autoEnabled;
  }

  public resetWarmup(seconds = 2.0): void {
    this.warmupRemainingSeconds = seconds;
    this.lowFpsAccumSeconds = 0;
  }

  /**
   * Trả về mức đồ họa thấp hơn nếu FPS trung bình dưới 27 trong 3.5 giây liên tiếp.
   */
  public evaluate(dtSeconds: number, currentFps: number, currentTier: QualityTier): QualityTier | null {
    if (!this.autoEnabled || currentTier === 'low') {
      this.lowFpsAccumSeconds = 0;
      return null;
    }

    if (this.warmupRemainingSeconds > 0) {
      this.warmupRemainingSeconds = Math.max(0, this.warmupRemainingSeconds - dtSeconds);
      return null;
    }

    if (currentFps > 0 && currentFps < 27) {
      this.lowFpsAccumSeconds += dtSeconds;
      if (this.lowFpsAccumSeconds >= 3.5) {
        this.lowFpsAccumSeconds = 0;
        this.warmupRemainingSeconds = 3.0;
        return lowerQualityTier(currentTier);
      }
    } else {
      this.lowFpsAccumSeconds = Math.max(0, this.lowFpsAccumSeconds - dtSeconds * 0.5);
    }

    return null;
  }
}
