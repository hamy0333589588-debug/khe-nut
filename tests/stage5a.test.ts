import { describe, expect, it } from 'vitest';
import { ENEMIES_DATA, WORLD_DATA } from '../src/data/game-data';
import {
  CHUNK_SIZE_METERS,
  getDesiredChunkCoords,
  getRegionNameAt,
  worldToChunkCoord
} from '../src/world/chunk-manager';
import { formatDayNightClock } from '../src/world/day-night';
import {
  FOREST_MAX_X,
  FOREST_MAX_Z,
  FOREST_MIN_X,
  FOREST_MIN_Z
} from '../src/world/forest-region';

describe('Kiểm tra Giai đoạn 5A: Chunk Streaming, Rừng Ngọc Bích 300x300m, Ngày/Đêm', () => {
  it('tính đúng tọa độ chunk 64x64m và vùng 3x3 quanh người chơi', () => {
    expect(CHUNK_SIZE_METERS).toBe(64);
    expect(worldToChunkCoord(10, -10)).toEqual({ cx: 0, cz: -1 });
    expect(worldToChunkCoord(0, -150)).toEqual({ cx: 0, cz: -3 });

    const ring = getDesiredChunkCoords(0, -3, 1);
    expect(ring.length).toBe(9);
  });

  it('Rừng Ngọc Bích rộng đúng 300x300m nối liền Thành phố tại z = -100', () => {
    expect(FOREST_MAX_X - FOREST_MIN_X).toBe(300);
    expect(FOREST_MAX_Z - FOREST_MIN_Z).toBe(300);
    expect(FOREST_MAX_Z).toBe(-100);

    expect(getRegionNameAt(0, 0)).toBe('Thành phố Tân Cảng');
    expect(getRegionNameAt(0, -220)).toBe('Rừng Ngọc Bích');
  });

  it('Rừng có đủ 3 địa danh, 5 vật phẩm ẩn, 2 sự kiện ngẫu nhiên, 1 điểm dịch chuyển và quái phục kích', () => {
    const forestLandmarks = WORLD_DATA.landmarks.filter((l) => l.regionId === 'forest');
    const forestItems = WORLD_DATA.hiddenItems.filter((i) => i.regionId === 'forest');
    const forestFt = WORLD_DATA.fastTravelPoints.filter((f) => f.regionId === 'forest');

    expect(forestLandmarks.length).toBe(3);
    expect(forestItems.length).toBe(5);
    expect(WORLD_DATA.forestEvents.length).toBe(2);
    expect(forestFt.length).toBe(1);
    expect(ENEMIES_DATA.forest_ambusher.kind).toBe('ambush');
  });

  it('định dạng đúng chu kỳ Ngày / Đêm 24 giờ', () => {
    const noon = formatDayNightClock(0.5);
    expect(noon.isNight).toBe(false);
    expect(noon.clockLabel).toContain('Ngày');

    const midnight = formatDayNightClock(0.0);
    expect(midnight.isNight).toBe(true);
    expect(midnight.clockLabel).toContain('Đêm');
  });
});
