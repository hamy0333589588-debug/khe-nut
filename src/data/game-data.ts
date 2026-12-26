import heroesJson from './heroes.json';
import skillsJson from './skills.json';
import enemiesJson from './enemies.json';
import questsJson from './quests.json';

export interface ComboStepData {
  readonly step: number;
  readonly name: string;
  readonly damage: number;
  readonly range: number;
  readonly arcDeg: number;
  readonly duration: number;
  readonly hitTime: number;
  readonly lunge: number;
  readonly energyGain: number;
  readonly knockback: number;
  readonly hitStop: number;
}

export interface HeroData {
  readonly id: 'loi_vu';
  readonly name: string;
  readonly title: string;
  readonly element: string;
  readonly maxHp: number;
  readonly maxEnergy: number;
  readonly energyRegenPerSec: number;
  readonly walkSpeed: number;
  readonly runSpeed: number;
  readonly jumpVelocity: number;
  readonly dodge: {
    readonly speed: number;
    readonly duration: number;
    readonly invulnDuration: number;
    readonly cooldown: number;
    readonly energyCost: number;
  };
  readonly airDash: {
    readonly speed: number;
    readonly duration: number;
    readonly cooldown: number;
    readonly energyCost: number;
  };
  readonly basicCombo: readonly ComboStepData[];
}

export type LoiVuSkillId = 'tia_chop_luot' | 'xich_set' | 'luoi_dien' | 'bao_set';

export interface SkillsDataMap {
  readonly tia_chop_luot: {
    readonly id: 'tia_chop_luot';
    readonly heroId: string;
    readonly slot: number;
    readonly name: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly cooldown: number;
    readonly energyCost: number;
    readonly damage: number;
    readonly dashDistance: number;
    readonly dashDuration: number;
    readonly hitRadius: number;
    readonly knockback: number;
  };
  readonly xich_set: {
    readonly id: 'xich_set';
    readonly heroId: string;
    readonly slot: number;
    readonly name: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly cooldown: number;
    readonly energyCost: number;
    readonly damage: number;
    readonly chainDecay: number;
    readonly maxTargets: number;
    readonly castRange: number;
    readonly chainRadius: number;
  };
  readonly luoi_dien: {
    readonly id: 'luoi_dien';
    readonly heroId: string;
    readonly slot: number;
    readonly name: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly cooldown: number;
    readonly energyCost: number;
    readonly damagePerTick: number;
    readonly tickInterval: number;
    readonly duration: number;
    readonly radius: number;
    readonly slowFactor: number;
  };
  readonly bao_set: {
    readonly id: 'bao_set';
    readonly heroId: string;
    readonly slot: number;
    readonly isUltimate: boolean;
    readonly name: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly cooldown: number;
    readonly energyCost: number;
    readonly damagePerStrike: number;
    readonly strikeInterval: number;
    readonly duration: number;
    readonly radius: number;
    readonly knockback: number;
  };
}

export type EnemyTypeId = 'melee_rusher' | 'ranged_caster';

export interface EnemyArchetypeData {
  readonly id: EnemyTypeId;
  readonly name: string;
  readonly kind: 'melee' | 'ranged';
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly preferredMinDist?: number;
  readonly preferredMaxDist?: number;
  readonly damage: number;
  readonly attackRange: number;
  readonly telegraphDuration: number;
  readonly attackCooldown: number;
  readonly hitRadius?: number;
  readonly projectileSpeed?: number;
  readonly projectileRadius?: number;
  readonly xpReward: number;
  readonly colorHex: string;
  readonly accentHex: string;
}

export interface QuestWaveSpawn {
  readonly type: EnemyTypeId;
  readonly count: number;
}

export interface QuestWaveConfig {
  readonly wave: number;
  readonly label: string;
  readonly spawns: readonly QuestWaveSpawn[];
}

export interface FirstRiftQuestData {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly npc: {
    readonly name: string;
    readonly x: number;
    readonly z: number;
    readonly interactRadius: number;
    readonly dialogue: readonly string[];
  };
  readonly rift: {
    readonly x: number;
    readonly z: number;
    readonly arrivalRadius: number;
    readonly closeRadius: number;
  };
  readonly waves: readonly QuestWaveConfig[];
  readonly rewards: {
    readonly xp: number;
    readonly upgradeShards: number;
    readonly title: string;
  };
}

export const LOI_VU_DATA: HeroData = heroesJson.loi_vu as HeroData;
export const SKILLS_DATA: SkillsDataMap = skillsJson as SkillsDataMap;
export const ENEMIES_DATA: Readonly<Record<EnemyTypeId, EnemyArchetypeData>> =
  enemiesJson as Readonly<Record<EnemyTypeId, EnemyArchetypeData>>;
export const FIRST_RIFT_QUEST: FirstRiftQuestData = questsJson.khe_nut_dau_tien as FirstRiftQuestData;

export function parseHexColor(hexString: string): number {
  const clean = hexString.startsWith('#') ? hexString.slice(1) : hexString;
  const parsed = Number.parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : 0xffffff;
}
