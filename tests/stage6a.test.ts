import { describe, expect, it } from 'vitest';
import { ENEMIES_DATA, LOI_VU_STORY_QUESTS } from '../src/data/game-data';
import { StoryQuestManager } from '../src/quests/story-quest-manager';
import { createDefaultSaveData, parseAndValidateSaveJson } from '../src/save/save-system';

describe('Kiểm tra Giai đoạn 6A: Chuỗi 5 nhiệm vụ Lôi Vũ & Trùm Lôi Quái Hư Không', () => {
  it('đọc đủ 5 nhiệm vụ Lôi Vũ từ JSON với các loại khác nhau và Trùm ở NV 5', () => {
    expect(LOI_VU_STORY_QUESTS.length).toBe(5);
    expect(LOI_VU_STORY_QUESTS.map((q) => q.type)).toEqual([
      'kill_waves',
      'rescue',
      'chase',
      'puzzle',
      'boss'
    ]);
    expect(ENEMIES_DATA.boss_loi_quai.kind).toBe('boss');
    expect(ENEMIES_DATA.thief_runner.kind).toBe('runner');
  });

  it('xử lý đúng nhiệm vụ Giải cứu 3 kỹ sư và Giải đố 3 trụ sét theo thứ tự không bị kẹt', () => {
    const mgr = new StoryQuestManager('loi_vu', 1); // NV 2: Giải cứu
    mgr.startCurrentStoryQuest();
    const rescue1 = mgr.tryInteractNode(46, -16);
    expect(rescue1.kind).toBe('rescue');
    if (rescue1.kind === 'rescue') expect(rescue1.allDone).toBe(false);

    mgr.tryInteractNode(58, 10);
    const rescue3 = mgr.tryInteractNode(42, 22);
    expect(rescue3.kind).toBe('rescue');
    if (rescue3.kind === 'rescue') expect(rescue3.allDone).toBe(true);

    // Chuyển sang NV 4: Giải đố 1 -> 2 -> 3
    mgr.setQuestIndex(3);
    mgr.startCurrentStoryQuest();

    // Bấm sai Trụ 2 trước -> reset về Trụ 1
    const wrong = mgr.tryInteractNode(18, -258);
    expect(wrong.kind).toBe('puzzle_wrong');

    // Bấm đúng thứ tự 1 -> 2 -> 3
    expect(mgr.tryInteractNode(-18, -235).kind).toBe('puzzle_ok');
    expect(mgr.tryInteractNode(18, -258).kind).toBe('puzzle_ok');
    const finalStep = mgr.tryInteractNode(0, -280);
    expect(finalStep.kind).toBe('puzzle_ok');
    if (finalStep.kind === 'puzzle_ok') expect(finalStep.allDone).toBe(true);
  });

  it('lưu và khôi phục đúng tiến độ chuỗi nhiệm vụ + checkpoint giai đoạn 2 của Trùm', () => {
    const base = createDefaultSaveData('low');
    const savedJson = JSON.stringify({
      ...base,
      quest: {
        questId: base.quest.questId,
        phase: base.quest.phase,
        currentWave: base.quest.currentWave,
        storyQuestIndex: 4,
        bossPhaseCheckpoint: 2
      }
    });
    const parsed = parseAndValidateSaveJson(savedJson, 'low');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.quest.storyQuestIndex).toBe(4);
    expect(parsed.data.quest.bossPhaseCheckpoint).toBe(2);
  });
});
