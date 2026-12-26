export const MAX_GAME_PIXEL_RATIO = 1.5;
export const LOW_PRESET_PIXEL_RATIO = 1.0;

export interface DeviceCapabilities {
  readonly webgl2: boolean;
  readonly wasm: boolean;
  readonly maxTouchPoints: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly rawPixelRatio: number;
  readonly clampedPixelRatio: number;
  readonly isLandscape: boolean;
  readonly isStandalonePwa: boolean;
}

/**
 * Khóa tỉ lệ điểm ảnh (DPR) tối đa 1.5 theo ngân sách hiệu năng iPhone X.
 */
export function clampPixelRatio(
  rawPixelRatio: number,
  maxAllowed: number = MAX_GAME_PIXEL_RATIO
): number {
  if (!Number.isFinite(rawPixelRatio) || rawPixelRatio <= 0) {
    return 1;
  }
  const safeMax = Number.isFinite(maxAllowed) && maxAllowed >= 1 ? maxAllowed : MAX_GAME_PIXEL_RATIO;
  const clamped = Math.min(Math.max(rawPixelRatio, 1), safeMax);
  return Math.round(clamped * 100) / 100;
}

/**
 * Kiểm tra màn hình đang ở chế độ xoay ngang (Landscape).
 */
export function isLandscapeViewport(width: number, height: number): boolean {
  if (width <= 0 || height <= 0) {
    return true;
  }
  return width >= height;
}

/**
 * Kiểm tra WebAssembly có hoạt động hay bị chặn (ví dụ do Lockdown Mode trên iOS 16+).
 */
export function checkWebAssemblySupport(): boolean {
  try {
    if (typeof WebAssembly !== 'object' || typeof WebAssembly.instantiate !== 'function') {
      return false;
    }
    // Module WASM hợp lệ nhỏ nhất (8 byte header)
    const minimalWasm = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    return WebAssembly.validate(minimalWasm);
  } catch {
    return false;
  }
}

/**
 * Kiểm tra trình duyệt có tạo được ngữ cảnh WebGL2 hay không.
 */
export function checkWebGL2Support(doc: Document): boolean {
  try {
    const canvas = doc.createElement('canvas');
    const gl = canvas.getContext('webgl2', {
      powerPreference: 'high-performance',
      antialias: false
    });
    return gl !== null;
  } catch {
    return false;
  }
}

/**
 * Tổng hợp trạng thái thiết bị để hiển thị trên trang thử Giai đoạn 1.
 */
export function detectDeviceCapabilities(win: Window, doc: Document): DeviceCapabilities {
  const nav = win.navigator as Navigator & { standalone?: boolean };
  const rawDpr = win.devicePixelRatio || 1;
  const width = Math.round(win.innerWidth);
  const height = Math.round(win.innerHeight);
  const standaloneMatch =
    typeof win.matchMedia === 'function' &&
    win.matchMedia('(display-mode: standalone)').matches;

  return {
    webgl2: checkWebGL2Support(doc),
    wasm: checkWebAssemblySupport(),
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    viewportWidth: width,
    viewportHeight: height,
    rawPixelRatio: Math.round(rawDpr * 100) / 100,
    clampedPixelRatio: clampPixelRatio(rawDpr, MAX_GAME_PIXEL_RATIO),
    isLandscape: isLandscapeViewport(width, height),
    isStandalonePwa: Boolean(nav.standalone) || standaloneMatch
  };
}

/**
 * Đánh giá thiết bị đã sẵn sàng cho Giai đoạn 2 (Three.js WebGL2 + Rapier WASM) chưa.
 */
export function evaluateStage1Readiness(caps: Pick<DeviceCapabilities, 'webgl2' | 'wasm'>): {
  readonly ready: boolean;
  readonly message: string;
} {
  if (!caps.webgl2 && !caps.wasm) {
    return {
      ready: false,
      message: 'Thiếu cả WebGL2 và WebAssembly. Hãy mở bằng Safari iOS 16+ và tắt Chế độ Phong tỏa (Lockdown Mode).'
    };
  }
  if (!caps.webgl2) {
    return {
      ready: false,
      message: 'Trình duyệt chưa bật WebGL2. Vui lòng cập nhật iOS 16+ hoặc khởi động lại Safari.'
    };
  }
  if (!caps.wasm) {
    return {
      ready: false,
      message: 'WebAssembly đang bị chặn (thường do bật Lockdown Mode trên iPhone). Hãy tắt Lockdown Mode cho trang này.'
    };
  }
  return {
    ready: true,
    message: 'Thiết bị đạt chuẩn WebGL2 + WebAssembly, sẵn sàng cho Giai đoạn 2!'
  };
}
