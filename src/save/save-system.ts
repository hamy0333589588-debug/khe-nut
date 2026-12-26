import type { QualityTier } from '../core/quality';
import { HEROES_DATA, UPGRADES_DATA, type HeroData, type HeroId } from '../data/game-data';

export const SAVE_STORAGE_KEY = 'khe_nut_save_v1';
export const SAVE_SCHEMA_VERSION = 2;

export type FirstRiftQuestPhase =
  | 'talk_npc'
  | 'go_plaza'
  | 'combat_waves'
  | 'close_rift'
  | 'completed';

export type UpgradeBranchId = 'vitality' | 'power' | 'haste';

export interface HeroUpgradesSave {
  readonly vitality: number;
  readonly power: number;
  readonly haste: number;
}

export interface HeroProfileSave {
  readonly xp: number;
  readonly level: number;
  readonly upgrades: HeroUpgradesSave;
}

export interface GameSettingsSave {
  readonly qualityTier: QualityTier;
  readonly cameraShakeEnabled: boolean;
  readonly soundEnabled: boolean;
}

export interface PlayerProgressSave {
  readonly heroId: HeroId;
  readonly upgradeShards: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heroes: Readonly<Record<HeroId, HeroProfileSave>>;
}

export interface QuestProgressSave {
  readonly questId: 'khe_nut_dau_tien';
  readonly phase: FirstRiftQuestPhase;
  readonly currentWave: number;
  readonly storyQuestIndex: number; // Giữ tương thích ngược cho Lôi Vũ
  readonly storyProgress: Readonly<Record<HeroId, number>>;
  readonly bossPhaseCheckpoint: number; // 1 hoặc 2 cho trận trùm
}

export interface WorldProgressSave {
  readonly collectedItems: readonly string[];
  readonly unlockedFastTravel: readonly string[];
  readonly completedEvents: readonly string[];
  readonly timeOfDay: number; // 0..1 (0.25 = sáng, 0.5 = trưa, 0.75 = chiều tối, 0.0 = nửa đêm)
}

export interface KheNutSaveData {
  readonly version: number;
  readonly updatedAt: string;
  readonly settings: GameSettingsSave;
  readonly player: PlayerProgressSave;
  readonly quest: QuestProgressSave;
  readonly world: WorldProgressSave;
}

export interface EffectiveHeroStats {
  readonly maxHp: number;
  readonly damageMultiplier: number;
  readonly cooldownMultiplier: number;
  readonly energyRegenPerSec: number;
}

export function computeLevelFromXp(xp: number): {
  readonly level: number;
  readonly currentLevelXp: number;
  readonly nextLevelXp: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  let threshold = 100;
  let remaining = safeXp;

  while (remaining >= threshold) {
    remaining -= threshold;
    level += 1;
    threshold = 100 + (level - 1) * 60;
  }

  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: threshold
  };
}

export function createDefaultHeroProfile(xp = 0): HeroProfileSave {
  const safeXp = Math.max(0, Math.floor(xp));
  return {
    xp: safeXp,
    level: computeLevelFromXp(safeXp).level,
    upgrades: {
      vitality: 0,
      power: 0,
      haste: 0
    }
  };
}

export function computeEffectiveHeroStats(
  heroData: HeroData,
  profile: HeroProfileSave
): EffectiveHeroStats {
  const vitRank = Math.min(UPGRADES_DATA.maxRank, Math.max(0, profile.upgrades.vitality));
  const powRank = Math.min(UPGRADES_DATA.maxRank, Math.max(0, profile.upgrades.power));
  const hasteRank = Math.min(UPGRADES_DATA.maxRank, Math.max(0, profile.upgrades.haste));

  const maxHp = Math.round(
    heroData.maxHp * (1 + vitRank * UPGRADES_DATA.branches.vitality.bonusPerRank)
  );
  const levelDmgBonus = 1 + (Math.max(1, profile.level) - 1) * 0.08;
  const powerDmgBonus = 1 + powRank * UPGRADES_DATA.branches.power.bonusPerRank;
  const cooldownMultiplier = Math.max(
    0.55,
    1 - hasteRank * UPGRADES_DATA.branches.haste.cooldownReductionPerRank
  );
  const energyRegenPerSec =
    heroData.energyRegenPerSec *
    (1 + hasteRank * UPGRADES_DATA.branches.haste.energyRegenPerRank);

  return {
    maxHp,
    damageMultiplier: levelDmgBonus * powerDmgBonus,
    cooldownMultiplier,
    energyRegenPerSec
  };
}

export function getNextUpgradeCost(currentRank: number): number | null {
  if (currentRank >= UPGRADES_DATA.maxRank) {
    return null;
  }
  return UPGRADES_DATA.costs[currentRank] ?? null;
}

export function applyHeroUpgrade(
  save: KheNutSaveData,
  heroId: HeroId,
  branch: UpgradeBranchId
): { readonly ok: true; readonly data: KheNutSaveData } | { readonly ok: false; readonly reason: string } {
  const profile = save.player.heroes[heroId];
  const currentRank = profile.upgrades[branch];
  const cost = getNextUpgradeCost(currentRank);
  if (cost === null) {
    return { ok: false, reason: 'Nhánh này đã đạt bậc tối đa.' };
  }
  if (save.player.upgradeShards < cost) {
    return { ok: false, reason: `Cần ${cost} Mảnh Nâng Cấp.` };
  }

  const nextProfile: HeroProfileSave = {
    ...profile,
    upgrades: {
      ...profile.upgrades,
      [branch]: currentRank + 1
    }
  };

  return {
    ok: true,
    data: {
      ...save,
      player: {
        ...save.player,
        upgradeShards: save.player.upgradeShards - cost,
        heroes: {
          ...save.player.heroes,
          [heroId]: nextProfile
        }
      }
    }
  };
}

export function createDefaultSaveData(defaultQuality: QualityTier = 'low'): KheNutSaveData {
  return {
    version: SAVE_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    settings: {
      qualityTier: defaultQuality,
      cameraShakeEnabled: true,
      soundEnabled: true
    },
    player: {
      heroId: 'loi_vu',
      upgradeShards: 2, // Tặng sẵn 2 mảnh khởi đầu để người chơi thử ngay cây nâng cấp tại Căn Cứ
      x: 0,
      y: 0.2,
      z: 22,
      heroes: {
        loi_vu: createDefaultHeroProfile(0),
        thach_giap: createDefaultHeroProfile(0),
        da_yen: createDefaultHeroProfile(0)
      }
    },
    quest: {
      questId: 'khe_nut_dau_tien',
      phase: 'talk_npc',
      currentWave: 1,
      storyQuestIndex: 0,
      storyProgress: {
        loi_vu: 0,
        thach_giap: 0,
        da_yen: 0
      },
      bossPhaseCheckpoint: 1
    },
    world: {
      collectedItems: [],
      unlockedFastTravel: ['ft_city_base'],
      completedEvents: [],
      timeOfDay: 0.36
    }
  };
}

const VALID_PHASES: ReadonlySet<string> = new Set([
  'talk_npc',
  'go_plaza',
  'combat_waves',
  'close_rift',
  'completed'
]);

const VALID_TIERS: ReadonlySet<string> = new Set(['low', 'medium', 'high']);
const VALID_HEROES: ReadonlySet<string> = new Set(Object.keys(HEROES_DATA));

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function clampRank(v: unknown): number {
  if (!isFiniteNumber(v)) return 0;
  return Math.min(UPGRADES_DATA.maxRank, Math.max(0, Math.floor(v)));
}

function parseHeroProfile(raw: unknown): HeroProfileSave {
  if (typeof raw !== 'object' || raw === null) {
    return createDefaultHeroProfile(0);
  }
  const obj = raw as Record<string, unknown>;
  const xp = isFiniteNumber(obj['xp']) ? Math.max(0, Math.floor(obj['xp'])) : 0;
  const upg =
    typeof obj['upgrades'] === 'object' && obj['upgrades'] !== null
      ? (obj['upgrades'] as Record<string, unknown>)
      : {};

  return {
    xp,
    level: computeLevelFromXp(xp).level,
    upgrades: {
      vitality: clampRank(upg['vitality']),
      power: clampRank(upg['power']),
      haste: clampRank(upg['haste'])
    }
  };
}

/**
 * Kiểm tra và chuẩn hóa dữ liệu lưu (hỗ trợ tự nâng cấp từ file lưu v1 của Giai đoạn 3 lên v2).
 */
export function parseAndValidateSaveJson(
  rawText: string,
  fallbackQuality: QualityTier = 'low'
): { readonly ok: true; readonly data: KheNutSaveData } | { readonly ok: false; readonly error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'File lưu không đúng định dạng JSON.' };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'Dữ liệu file lưu không hợp lệ.' };
  }

  const obj = parsed as Record<string, unknown>;
  const version = obj['version'];
  if (version !== 1 && version !== SAVE_SCHEMA_VERSION) {
    return { ok: false, error: 'Phiên bản file lưu không tương thích.' };
  }

  const settingsRaw = obj['settings'];
  const playerRaw = obj['player'];
  const questRaw = obj['quest'];

  if (
    typeof settingsRaw !== 'object' ||
    settingsRaw === null ||
    typeof playerRaw !== 'object' ||
    playerRaw === null ||
    typeof questRaw !== 'object' ||
    questRaw === null
  ) {
    return { ok: false, error: 'Thiếu thông tin cài đặt, nhân vật hoặc nhiệm vụ trong file lưu.' };
  }

  const s = settingsRaw as Record<string, unknown>;
  const p = playerRaw as Record<string, unknown>;
  const q = questRaw as Record<string, unknown>;

  const qualityTier =
    typeof s['qualityTier'] === 'string' && VALID_TIERS.has(s['qualityTier'])
      ? (s['qualityTier'] as QualityTier)
      : fallbackQuality;

  const phase =
    typeof q['phase'] === 'string' && VALID_PHASES.has(q['phase'])
      ? (q['phase'] as FirstRiftQuestPhase)
      : null;

  if (!phase) {
    return { ok: false, error: 'Trạng thái nhiệm vụ trong file lưu không hợp lệ.' };
  }

  const waveRaw = isFiniteNumber(q['currentWave']) ? Math.floor(q['currentWave']) : 1;
  const currentWave = Math.min(3, Math.max(1, waveRaw));
  const storyIdxRaw = isFiniteNumber(q['storyQuestIndex'])
    ? Math.floor(q['storyQuestIndex'])
    : phase === 'completed'
      ? 1
      : 0;
  const storyQuestIndex = Math.min(5, Math.max(0, storyIdxRaw));
  const spRaw =
    typeof q['storyProgress'] === 'object' && q['storyProgress'] !== null
      ? (q['storyProgress'] as Record<string, unknown>)
      : {};
  const clampStory = (v: unknown, fb: number): number =>
    isFiniteNumber(v) ? Math.min(5, Math.max(0, Math.floor(v))) : fb;
  const storyProgress: Record<HeroId, number> = {
    loi_vu: clampStory(spRaw['loi_vu'], storyQuestIndex),
    thach_giap: clampStory(spRaw['thach_giap'], 0),
    da_yen: clampStory(spRaw['da_yen'], 0)
  };
  const bossCpRaw = isFiniteNumber(q['bossPhaseCheckpoint']) ? Math.floor(q['bossPhaseCheckpoint']) : 1;
  const bossPhaseCheckpoint = bossCpRaw === 2 ? 2 : 1;

  const x = isFiniteNumber(p['x']) ? Math.max(-148, Math.min(148, p['x'])) : 0;
  const y = isFiniteNumber(p['y']) ? Math.max(0.1, Math.min(40, p['y'])) : 0.2;
  const z = isFiniteNumber(p['z']) ? Math.max(-398, Math.min(98, p['z'])) : 22;

  const heroId: HeroId =
    typeof p['heroId'] === 'string' && VALID_HEROES.has(p['heroId'])
      ? (p['heroId'] as HeroId)
      : 'loi_vu';

  const upgradeShards = isFiniteNumber(p['upgradeShards'])
    ? Math.max(0, Math.floor(p['upgradeShards']))
    : 0;

  let loiVuProfile: HeroProfileSave;
  let thachGiapProfile: HeroProfileSave;
  let daYenProfile: HeroProfileSave;

  if (version === 1) {
    // Di chuyển dữ liệu Giai đoạn 3 sang hồ sơ Lôi Vũ
    const v1Xp = isFiniteNumber(p['xp']) ? Math.max(0, Math.floor(p['xp'])) : 0;
    loiVuProfile = createDefaultHeroProfile(v1Xp);
    thachGiapProfile = createDefaultHeroProfile(0);
    daYenProfile = createDefaultHeroProfile(0);
  } else {
    const heroesMap =
      typeof p['heroes'] === 'object' && p['heroes'] !== null
        ? (p['heroes'] as Record<string, unknown>)
        : {};
    loiVuProfile = parseHeroProfile(heroesMap['loi_vu']);
    thachGiapProfile = parseHeroProfile(heroesMap['thach_giap']);
    daYenProfile = parseHeroProfile(heroesMap['da_yen']);
  }

  const worldRaw =
    typeof obj['world'] === 'object' && obj['world'] !== null
      ? (obj['world'] as Record<string, unknown>)
      : {};
  const toStrArray = (v: unknown, fallback: readonly string[]): readonly string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : fallback;
  const unlockedFt = toStrArray(worldRaw['unlockedFastTravel'], ['ft_city_base']);
  const ensuredFt = unlockedFt.includes('ft_city_base')
    ? unlockedFt
    : ['ft_city_base', ...unlockedFt];
  const timeOfDay = isFiniteNumber(worldRaw['timeOfDay'])
    ? ((worldRaw['timeOfDay'] % 1) + 1) % 1
    : 0.36;

  return {
    ok: true,
    data: {
      version: SAVE_SCHEMA_VERSION,
      updatedAt: typeof obj['updatedAt'] === 'string' ? obj['updatedAt'] : new Date().toISOString(),
      settings: {
        qualityTier,
        cameraShakeEnabled: typeof s['cameraShakeEnabled'] === 'boolean' ? s['cameraShakeEnabled'] : true,
        soundEnabled: typeof s['soundEnabled'] === 'boolean' ? s['soundEnabled'] : true
      },
      player: {
        heroId,
        upgradeShards,
        x,
        y,
        z,
        heroes: {
          loi_vu: loiVuProfile,
          thach_giap: thachGiapProfile,
          da_yen: daYenProfile
        }
      },
      quest: {
        questId: 'khe_nut_dau_tien',
        phase,
        currentWave,
        storyQuestIndex: storyProgress.loi_vu,
        storyProgress,
        bossPhaseCheckpoint
      },
      world: {
        collectedItems: toStrArray(worldRaw['collectedItems'], []),
        unlockedFastTravel: ensuredFt,
        completedEvents: toStrArray(worldRaw['completedEvents'], []),
        timeOfDay
      }
    }
  };
}

export function loadSaveData(
  storage: Pick<Storage, 'getItem'> | null,
  fallbackQuality: QualityTier = 'low'
): KheNutSaveData {
  if (!storage) {
    return createDefaultSaveData(fallbackQuality);
  }
  try {
    const raw = storage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
      return createDefaultSaveData(fallbackQuality);
    }
    const result = parseAndValidateSaveJson(raw, fallbackQuality);
    return result.ok ? result.data : createDefaultSaveData(fallbackQuality);
  } catch {
    return createDefaultSaveData(fallbackQuality);
  }
}

export function writeSaveData(
  data: KheNutSaveData,
  storage: Pick<Storage, 'setItem'> | null
): boolean {
  if (!storage) {
    return false;
  }
  try {
    const payload: KheNutSaveData = {
      ...data,
      updatedAt: new Date().toISOString()
    };
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function exportSaveJson(data: KheNutSaveData): string {
  return JSON.stringify(
    {
      ...data,
      updatedAt: new Date().toISOString()
    },
    null,
    2
  );
}

export function resetProgressKeepingSettings(current: KheNutSaveData): KheNutSaveData {
  const fresh = createDefaultSaveData(current.settings.qualityTier);
  return {
    ...fresh,
    settings: current.settings
  };
}
