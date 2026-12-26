import { describe, expect, it } from 'vitest';
import {
  LOW_PRESET_PIXEL_RATIO,
  MAX_GAME_PIXEL_RATIO,
  checkWebAssemblySupport,
  clampPixelRatio,
  evaluateStage1Readiness,
  isLandscapeViewport
} from '../src/core/device';

describe('Kiểm tra cấu hình thiết bị Giai đoạn 1 (iPhone X / iOS 16+)', () => {
  it('khóa tỉ lệ điểm ảnh DPR=3 của iPhone X xuống tối đa 1.5', () => {
    expect(clampPixelRatio(3)).toBe(MAX_GAME_PIXEL_RATIO);
    expect(clampPixelRatio(2)).toBe(1.5);
    expect(clampPixelRatio(1.25)).toBe(1.25);
  });

  it('hỗ trợ khóa DPR xuống 1.0 cho mức đồ họa Thấp và xử lý giá trị lỗi an toàn', () => {
    expect(clampPixelRatio(3, LOW_PRESET_PIXEL_RATIO)).toBe(1.0);
    expect(clampPixelRatio(0)).toBe(1);
    expect(clampPixelRatio(Number.NaN)).toBe(1);
  });

  it('nhận diện đúng chiều dọc và chiều ngang màn hình iPhone X (375x812 vs 812x375)', () => {
    expect(isLandscapeViewport(375, 812)).toBe(false);
    expect(isLandscapeViewport(812, 375)).toBe(true);
  });

  it('kiểm tra môi trường hỗ trợ WebAssembly hợp lệ', () => {
    expect(checkWebAssemblySupport()).toBe(true);
  });

  it('báo lỗi rõ ràng bằng tiếng Việt khi thiếu WebGL2 hoặc bị Lockdown Mode chặn WASM', () => {
    expect(evaluateStage1Readiness({ webgl2: true, wasm: true }).ready).toBe(true);
    const lockdownCase = evaluateStage1Readiness({ webgl2: true, wasm: false });
    expect(lockdownCase.ready).toBe(false);
    expect(lockdownCase.message).toContain('Lockdown Mode');

    const noWebglCase = evaluateStage1Readiness({ webgl2: false, wasm: true });
    expect(noWebglCase.ready).toBe(false);
    expect(noWebglCase.message).toContain('WebGL2');
  });
});
