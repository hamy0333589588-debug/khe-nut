import { describe, expect, it } from 'vitest';
import {
  CooldownTracker,
  canActivateAbility,
  computeHeroDamage,
  findTargetsInArc,
  selectChainLightningTargets
} from '../src/combat/combat-math';
import { ENEMIES_DATA, FIRST_RIFT_QUEST, LOI_VU_DATA, SKILLS_DATA } from '../src/data/game-data';
import { MAX_ACTIVE_ENEMIES } from '../src/enemies/enemy-manager';
import {
  computeLevelFromXp,
  createDefaultSaveData,
  exportSaveJson,
  loadSaveData,
  parseAndValidateSaveJson,
  resetProgressKeepingSettings,
  writeSaveData
} from '../src/save/save-system';

describe('Kiểm tra Giai đoạn 3: Sát thương, Hồi chiêu, Nhiệm vụ & Lưu game', () => {
  it('tính sát thương theo cấp độ, tìm mục tiêu theo hình quạt và chọn chuỗi Xích Sét', () => {
    expect(computeHeroDamage(20, 1)).toBe(20);
    expect(computeHeroDamage(20, 2)).toBe(22);

    const targets = [
      { id: 'e1', x: 0, y: 0, z: 2, alive: true },
      { id: 'e2', x: 2.5, y: 0, z: 3, alive: true },
      { id: 'e3', x: 0, y: 0, z: -3, alive: true }, // Sau lưng (facingYaw = 0 là hướng +Z)
      { id: 'e4', x: 4, y: 0, z: 5, alive: false }
    ];

    const arcHits = findTargetsInArc(0, 0, 0, 4.5, 120, targets);
    expect(arcHits.map((t) => t.id)).toEqual(['e1', 'e2']);

    const chain = selectChainLightningTargets(0, 0, 10, 5, 4, targets, 'e2');
    expect(chain.map((t) => t.id)).toEqual(['e2', 'e1', 'e3']);
  });

  it('quản lý hồi chiêu chính xác và kiểm tra đủ năng lượng', () => {
    const cd = new CooldownTracker();
    cd.start(SKILLS_DATA.tia_chop_luot.id, 4.5);
    expect(cd.isReady(SKILLS_DATA.tia_chop_luot.id)).toBe(false);
    expect(canActivateAbility(cd.getRemaining(SKILLS_DATA.tia_chop_luot.id), 100, 20)).toBe(false);

    cd.tick(2.5);
    expect(cd.getRemaining(SKILLS_DATA.tia_chop_luot.id)).toBeCloseTo(2.0, 4);

    cd.tick(2.1);
    expect(cd.isReady(SKILLS_DATA.tia_chop_luot.id)).toBe(true);
    expect(canActivateAbility(0, 15, 20)).toBe(false);
    expect(canActivateAbility(0, 25, 20)).toBe(true);
  });

  it('kiểm tra dữ liệu JSON của Lôi Vũ, 2 loại quái và 3 đợt nhiệm vụ không vượt quá 8 quái', () => {
    expect(LOI_VU_DATA.basicCombo.length).toBe(3);
    expect(ENEMIES_DATA.melee_rusher.kind).toBe('melee');
    expect(ENEMIES_DATA.ranged_caster.kind).toBe('ranged');
    expect(FIRST_RIFT_QUEST.waves.length).toBe(3);

    for (const wave of FIRST_RIFT_QUEST.waves) {
      const total = wave.spawns.reduce((sum, s) => sum + s.count, 0);
      expect(total).toBeLessThanOrEqual(MAX_ACTIVE_ENEMIES);
      expect(total).toBeGreaterThan(0);
    }
  });

  it('tự động lưu, xuất và nhập file lưu JSON hợp lệ, từ chối file lỗi', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      }
    };

    const initial = createDefaultSaveData('low');
    const updated = {
      ...initial,
      settings: { ...initial.settings, cameraShakeEnabled: false },
      player: {
        ...initial.player,
        upgradeShards: 3,
        heroes: {
          ...initial.player.heroes,
          loi_vu: {
            ...initial.player.heroes.loi_vu,
            xp: 160,
            level: computeLevelFromXp(160).level
          }
        }
      },
      quest: { ...initial.quest, phase: 'combat_waves' as const, currentWave: 2 }
    };

    expect(writeSaveData(updated, mockStorage)).toBe(true);
    const reloaded = loadSaveData(mockStorage, 'low');
    expect(reloaded.quest.phase).toBe('combat_waves');
    expect(reloaded.quest.currentWave).toBe(2);
    expect(reloaded.player.heroes.loi_vu.level).toBe(2);
    expect(reloaded.settings.cameraShakeEnabled).toBe(false);

    const exported = exportSaveJson(reloaded);
    const imported = parseAndValidateSaveJson(exported, 'low');
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.data.player.heroes.loi_vu.xp).toBe(160);
    }

    const badImport = parseAndValidateSaveJson('{not-json', 'low');
    expect(badImport.ok).toBe(false);

    const reset = resetProgressKeepingSettings(reloaded);
    expect(reset.quest.phase).toBe('talk_npc');
    expect(reset.settings.cameraShakeEnabled).toBe(false);
  });
});
