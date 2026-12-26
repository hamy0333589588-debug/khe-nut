import { describe, expect, it } from 'vitest';
import { ENEMIES_DATA, THACH_GIAP_STORY_QUESTS } from '../src/data/game-data';
import { StoryQuestManager } from '../src/quests/story-quest-manager';
import { createDefaultSaveData, parseAndValidateSaveJson } from '../src/save/save-system';

describe('Kiểm tra Giai đoạn 6B: Chuỗi 5 nhiệm vụ Thạch Giáp & Trùm Cự Thú Băng Nham', () => {
  it('đọc đủ 5 nhiệm vụ Thạch Giáp từ JSON gồm Phòng thủ, Hộ tống, Giải cứu, Giải đố và Trùm', () => {
    expect(THACH_GIAP_STORY_QUESTS.length).toBe(5);
    expect(THACH_GIAP_STORY_QUESTS.map((q) => q.type)).toEqual([
      'defense',
      'escort',
      'rescue',
      'puzzle',
      'boss'
    ]);
    expect(ENEMIES_DATA.boss_cu_thu.kind).toBe('boss');
    expect(ENEMIES_DATA.boss_cu_thu.maxHp).toBeGreaterThan(ENEMIES_DATA.boss_loi_quai.maxHp);
  });

  it('xử lý đúng nhiệm vụ Phòng thủ (đếm ngược & sát thương mục tiêu) và Hộ tống (xe chạy khi anh hùng đi cạnh)', () => {
    const mgr = new StoryQuestManager('thach_giap', 0); // NV 1: Bức Tường Sống
    mgr.startCurrentStoryQuest();
    expect(mgr.getObjectiveTarget()).not.toBeNull();

    // Giữ sống 45 giây -> hoàn thành
    const mid = mgr.tickDefenseOrEscort(20, 0, -9);
    expect(mid.completed).toBe(false);
    const done = mgr.tickDefenseOrEscort(26, 0, -9);
    expect(done.completed).toBe(true);

    // Kiểm tra NV 2: Hộ tống (xe chỉ tiến khi Thạch Giáp đứng gần)
    mgr.setHeroAndIndex('thach_giap', 1);
    mgr.startCurrentStoryQuest();
    const posStart = mgr.getObjectiveTarget()!;
    mgr.tickDefenseOrEscort(2, 50, 50); // Đứng xa -> xe đứng yên
    expect(mgr.getObjectiveTarget()!.z).toBe(posStart.z);

    mgr.tickDefenseOrEscort(2, posStart.x, posStart.z); // Đứng cạnh -> xe tiến về -245
    expect(mgr.getObjectiveTarget()!.z).toBeLessThan(posStart.z);
  });

  it('lưu riêng tiến độ cốt truyện cho Lôi Vũ và Thạch Giáp', () => {
    const base = createDefaultSaveData('low');
    const savedJson = JSON.stringify({
      ...base,
      quest: {
        ...base.quest,
        storyProgress: { loi_vu: 5, thach_giap: 3 }
      }
    });
    const parsed = parseAndValidateSaveJson(savedJson, 'low');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.quest.storyProgress.loi_vu).toBe(5);
    expect(parsed.data.quest.storyProgress.thach_giap).toBe(3);
  });
});
