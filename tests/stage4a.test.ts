import { describe, expect, it } from 'vitest';
import { computeHeroDamage } from '../src/combat/combat-math';
import { HEROES_DATA, SKILLS_DATA } from '../src/data/game-data';
import {
  SAVE_SCHEMA_VERSION,
  applyHeroUpgrade,
  computeEffectiveHeroStats,
  createDefaultSaveData,
  parseAndValidateSaveJson
} from '../src/save/save-system';

describe('Kiểm tra Giai đoạn 4A: Thạch Giáp, Cây nâng cấp & Lưu đa anh hùng', () => {
  it('Thạch Giáp có chỉ số đỡ đòn rõ rệt (máu cao hơn, chạy chậm hơn, đòn nặng hơn Lôi Vũ)', () => {
    const lv = HEROES_DATA.loi_vu;
    const tg = HEROES_DATA.thach_giap;

    expect(tg.maxHp).toBeGreaterThan(lv.maxHp);
    expect(tg.runSpeed).toBeLessThan(lv.runSpeed);
    expect(tg.basicCombo[2]!.damage).toBeGreaterThan(lv.basicCombo[2]!.damage);
    expect(tg.superJump).toBeDefined();

    expect(SKILLS_DATA.cu_dam_dia_chan.heroId).toBe('thach_giap');
    expect(SKILLS_DATA.tuong_da.heroId).toBe('thach_giap');
    expect(SKILLS_DATA.giap_nham.heroId).toBe('thach_giap');
    expect(SKILLS_DATA.nui_lo.heroId).toBe('thach_giap');
  });

  it('nâng cấp 3 nhánh cho từng anh hùng riêng biệt và tính đúng chỉ số hiệu lực', () => {
    let save = createDefaultSaveData('low');
    expect(save.player.upgradeShards).toBeGreaterThanOrEqual(2);

    const upg1 = applyHeroUpgrade(save, 'thach_giap', 'vitality');
    expect(upg1.ok).toBe(true);
    if (!upg1.ok) return;
    save = upg1.data;

    const upg2 = applyHeroUpgrade(save, 'thach_giap', 'power');
    expect(upg2.ok).toBe(true);
    if (!upg2.ok) return;
    save = upg2.data;

    // Lôi Vũ vẫn ở bậc 0, chỉ Thạch Giáp tăng bậc 1 ở Thể Phách & Uy Lực
    expect(save.player.heroes.loi_vu.upgrades.vitality).toBe(0);
    expect(save.player.heroes.thach_giap.upgrades.vitality).toBe(1);
    expect(save.player.heroes.thach_giap.upgrades.power).toBe(1);

    const tgStats = computeEffectiveHeroStats(
      HEROES_DATA.thach_giap,
      save.player.heroes.thach_giap
    );
    expect(tgStats.maxHp).toBe(Math.round(HEROES_DATA.thach_giap.maxHp * 1.12));
    expect(computeHeroDamage(50, 1, save.player.heroes.thach_giap.upgrades.power)).toBe(55);
  });

  it('tự động chuyển đổi file lưu v1 (Giai đoạn 3) sang v2 mà không mất tiến trình Lôi Vũ', () => {
    const v1SaveJson = JSON.stringify({
      version: 1,
      updatedAt: '2026-12-26T00:00:00.000Z',
      settings: { qualityTier: 'low', cameraShakeEnabled: true, soundEnabled: true },
      player: { heroId: 'loi_vu', xp: 150, level: 2, upgradeShards: 3, x: 0, y: 0.2, z: 10 },
      quest: { questId: 'khe_nut_dau_tien', phase: 'completed', currentWave: 3 }
    });

    const parsed = parseAndValidateSaveJson(v1SaveJson, 'low');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.data.version).toBe(SAVE_SCHEMA_VERSION);
    expect(parsed.data.player.heroes.loi_vu.xp).toBe(150);
    expect(parsed.data.player.heroes.loi_vu.level).toBe(2);
    expect(parsed.data.player.heroes.thach_giap.level).toBe(1);
    expect(parsed.data.quest.phase).toBe('completed');
  });
});
