import { describe, expect, it } from 'vitest';
import {
  DA_YEN_STORY_QUESTS,
  ENEMIES_DATA,
  HEROES_DATA,
  SKILLS_DATA
} from '../src/data/game-data';
import { CITY_GRAPPLE_ANCHORS, findBestGrappleAnchor } from '../src/world/city-district';
import { createDefaultSaveData, parseAndValidateSaveJson } from '../src/save/save-system';

describe('Kiểm tra Giai đoạn 6C: Dạ Yến, Phóng móc đu nhà & Chuỗi 5 nhiệm vụ', () => {
  it('Dạ Yến có đầy đủ chỉ số, 4 kỹ năng cáp từ tính và 5 nhiệm vụ từ JSON', () => {
    const dy = HEROES_DATA.da_yen;
    expect(dy.grapple).toBeDefined();
    expect(SKILLS_DATA.moc_giat.heroId).toBe('da_yen');
    expect(SKILLS_DATA.da_xoay.heroId).toBe('da_yen');
    expect(SKILLS_DATA.bay_cap.heroId).toBe('da_yen');
    expect(SKILLS_DATA.mang_cap_treo.heroId).toBe('da_yen');

    expect(DA_YEN_STORY_QUESTS.length).toBe(5);
    expect(DA_YEN_STORY_QUESTS.map((q) => q.type)).toEqual([
      'puzzle',
      'chase',
      'escort',
      'defense',
      'boss'
    ]);
    expect(ENEMIES_DATA.boss_ung_co_gioi.kind).toBe('boss');
  });

  it('tự ngắm hỗ trợ tìm đúng điểm neo sáng trên mái tòa nhà trong tầm', () => {
    expect(CITY_GRAPPLE_ANCHORS.length).toBeGreaterThanOrEqual(15);
    const firstAnchor = CITY_GRAPPLE_ANCHORS[0]!;
    const found = findBestGrappleAnchor(
      firstAnchor.x + 8,
      2,
      firstAnchor.z + 8,
      0,
      30
    );
    expect(found).not.toBeNull();

    // Quá xa (> 30m từ mọi tòa nhà) -> trả về null
    const none = findBestGrappleAnchor(0, 2, -300, 0, 30);
    expect(none).toBeNull();
  });

  it('lưu và khôi phục riêng hồ sơ + tiến độ nhiệm vụ của Dạ Yến', () => {
    const base = createDefaultSaveData('low');
    const savedJson = JSON.stringify({
      ...base,
      player: {
        ...base.player,
        heroId: 'da_yen',
        heroes: {
          ...base.player.heroes,
          da_yen: { xp: 240, level: 2, upgrades: { vitality: 1, power: 1, haste: 0 } }
        }
      },
      quest: {
        ...base.quest,
        storyProgress: { loi_vu: 5, thach_giap: 5, da_yen: 2 }
      }
    });
    const parsed = parseAndValidateSaveJson(savedJson, 'low');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.player.heroId).toBe('da_yen');
    expect(parsed.data.player.heroes.da_yen.level).toBe(2);
    expect(parsed.data.quest.storyProgress.da_yen).toBe(2);
  });
});
