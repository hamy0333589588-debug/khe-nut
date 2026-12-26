import { describe, expect, it } from 'vitest';
import { CITY_BUILDINGS, DISTRICT_SIZE_METERS } from '../src/world/city-district';
import { computeJoystickVector } from '../src/ui/touch-controls';
import { computeWorldMoveDirection, lerpAngleShortest } from '../src/player/character-controller';
import { clampCameraPitch, MAX_CAMERA_PITCH, MIN_CAMERA_PITCH } from '../src/player/third-person-camera';
import { AdaptiveQualityMonitor, pickInitialQualityTier, resolvePresetPixelRatio } from '../src/core/quality';

describe('Kiểm tra Giai đoạn 2: Khu phố 200x200m, Điều khiển, Camera và Chất lượng đồ họa', () => {
  it('quy hoạch khu phố rộng đúng 200m, có từ 15 đến 20 tòa nhà và không chồng lấn nhau', () => {
    expect(DISTRICT_SIZE_METERS).toBe(200);
    expect(CITY_BUILDINGS.length).toBeGreaterThanOrEqual(15);
    expect(CITY_BUILDINGS.length).toBeLessThanOrEqual(20);

    for (let i = 0; i < CITY_BUILDINGS.length; i += 1) {
      const a = CITY_BUILDINGS[i]!;
      expect(Math.abs(a.x) + a.width * 0.5).toBeLessThan(95);
      expect(Math.abs(a.z) + a.depth * 0.5).toBeLessThan(95);

      for (let j = i + 1; j < CITY_BUILDINGS.length; j += 1) {
        const b = CITY_BUILDINGS[j]!;
        const overlapX = Math.abs(a.x - b.x) < (a.width + b.width) * 0.5;
        const overlapZ = Math.abs(a.z - b.z) < (a.depth + b.depth) * 0.5;
        expect(overlapX && overlapZ).toBe(false);
      }
    }
  });

  it('xử lý vùng chết (deadzone) và chuẩn hóa biên độ joystick chính xác', () => {
    const idle = computeJoystickVector(1.5, 1.0, 50, 0.1);
    expect(idle.magnitude).toBe(0);

    const half = computeJoystickVector(0, -25, 50, 0);
    expect(half.magnitude).toBeCloseTo(0.5, 2);
    expect(half.moveZ).toBeCloseTo(-0.5, 2);

    const maxed = computeJoystickVector(120, 0, 50, 0.08);
    expect(maxed.magnitude).toBeCloseTo(1, 3);
    expect(maxed.clampedDx).toBeCloseTo(50, 3);
  });

  it('tính đúng hướng di chuyển theo góc camera và nội suy góc ngắn nhất qua mốc PI', () => {
    // Khi cameraYaw = 0 (camera nhìn về -Z), gạt joystick tiến lên (moveZ = -1) -> đi về hướng -Z
    const forwardDir = computeWorldMoveDirection(0, -1, 0);
    expect(forwardDir.dirX).toBeCloseTo(0, 4);
    expect(forwardDir.dirZ).toBeCloseTo(-1, 4);

    // Gạt sang phải (moveX = +1) -> đi về +X
    const rightDir = computeWorldMoveDirection(1, 0, 0);
    expect(rightDir.dirX).toBeCloseTo(1, 4);
    expect(rightDir.dirZ).toBeCloseTo(0, 4);

    // Nội suy góc qua biên -PI / +PI không bị xoay vòng ngược
    const nextAngle = lerpAngleShortest(3.05, -3.05, 0.5);
    expect(Math.abs(nextAngle)).toBeGreaterThan(3.0);
  });

  it('giới hạn góc ngẩng/cúi camera an toàn và tự hạ mức đồ họa khi FPS thấp kéo dài', () => {
    expect(clampCameraPitch(-2)).toBe(MIN_CAMERA_PITCH);
    expect(clampCameraPitch(3)).toBe(MAX_CAMERA_PITCH);

    // iPhone X (812x375, cảm ứng) khởi đầu ở mức Thấp với DPR = 1.0
    const initialTier = pickInitialQualityTier(812, 375, 5);
    expect(initialTier).toBe('low');
    expect(resolvePresetPixelRatio(3, initialTier)).toBe(1.0);
    expect(resolvePresetPixelRatio(3, 'high')).toBe(1.5);

    const monitor = new AdaptiveQualityMonitor();
    monitor.resetWarmup(0);
    expect(monitor.evaluate(2.0, 22, 'high')).toBeNull();
    expect(monitor.evaluate(2.0, 22, 'high')).toBe('medium');
  });
});
