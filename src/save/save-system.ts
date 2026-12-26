import type { QualityTier } from '../core/quality';

export const SAVE_STORAGE_KEY = 'khe_nut_save_v1';
export const SAVE_SCHEMA_VERSION = 1;

export type FirstRiftQuestPhase =
  | 'talk_npc'
  | 'go_plaza'
  | 'combat_waves'
  | 'close_rift'
  | 'completed';

export interface GameSettingsSave {
  readonly qualityTier: QualityTier;
  readonly cameraShakeEnabled: boolean;
  readonly soundEnabled: boolean;
}

export interface PlayerProgressSave {
  readonly heroId: 'loi_vu';
  readonly xp: number;
  readonly level: number;
  readonly upgradeShards: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface QuestProgressSave {
  readonly questId: 'khe_nut_dau_tien';
  readonly phase: FirstRiftQuestPhase;
  readonly currentWave: number; // 1..3 khi đang ở combat_waves
}

export interface KheNutSaveData {
  readonly version: number;
  readonly updatedAt: string;
  readonly settings: GameSettingsSave;
  readonly player: PlayerProgressSave;
  readonly quest: QuestProgressSave;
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
      xp: 0,
      level: 1,
      upgradeShards: 0,
      x: 0,
      y: 0.2,
      z: 22
    },
    quest: {
      questId: 'khe_nut_dau_tien',
      phase: 'talk_npc',
      currentWave: 1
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

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Kiểm tra và chuẩn hóa dữ liệu lưu khi đọc từ localStorage hoặc nhập file JSON.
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
  if (obj['version'] !== SAVE_SCHEMA_VERSION) {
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

  const xp = isFiniteNumber(p['xp']) ? Math.max(0, Math.floor(p['xp'])) : 0;
  const levelInfo = computeLevelFromXp(xp);
  const waveRaw = isFiniteNumber(q['currentWave']) ? Math.floor(q['currentWave']) : 1;
  const currentWave = Math.min(3, Math.max(1, waveRaw));

  const x = isFiniteNumber(p['x']) ? Math.max(-95, Math.min(95, p['x'])) : 0;
  const y = isFiniteNumber(p['y']) ? Math.max(0.1, Math.min(40, p['y'])) : 0.2;
  const z = isFiniteNumber(p['z']) ? Math.max(-95, Math.min(95, p['z'])) : 22;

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
        heroId: 'loi_vu',
        xp,
        level: levelInfo.level,
        upgradeShards: isFiniteNumber(p['upgradeShards']) ? Math.max(0, Math.floor(p['upgradeShards'])) : 0,
        x,
        y,
        z
      },
      quest: {
        questId: 'khe_nut_dau_tien',
        phase,
        currentWave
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
