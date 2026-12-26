import heroesJson from './heroes.json';
import skillsJson from './skills.json';
import enemiesJson from './enemies.json';
import questsJson from './quests.json';
import upgradesJson from './upgrades.json';
import worldJson from './world.json';
import storyQuestsJson from './story-quests.json';

export type HeroId = 'loi_vu' | 'thach_giap' | 'da_yen';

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
  readonly id: HeroId;
  readonly name: string;
  readonly title: string;
  readonly roleLabel: string;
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
  readonly airDash?: {
    readonly speed: number;
    readonly duration: number;
    readonly cooldown: number;
    readonly energyCost: number;
  };
  readonly superJump?: {
    readonly minChargeSec: number;
    readonly maxChargeSec: number;
    readonly maxVelocity: number;
    readonly slamRadius: number;
    readonly slamDamage: number;
    readonly slamKnockback: number;
  };
  readonly grapple?: {
    readonly range: number;
    readonly pullSpeed: number;
    readonly cooldown: number;
    readonly energyCost: number;
  };
  readonly basicCombo: readonly ComboStepData[];
}

export type SkillId =
  | 'tia_chop_luot'
  | 'xich_set'
  | 'luoi_dien'
  | 'bao_set'
  | 'cu_dam_dia_chan'
  | 'tuong_da'
  | 'giap_nham'
  | 'nui_lo'
  | 'moc_giat'
  | 'da_xoay'
  | 'bay_cap'
  | 'mang_cap_treo';

export interface SkillsDataMap {
  readonly tia_chop_luot: {
    readonly id: 'tia_chop_luot';
    readonly heroId: 'loi_vu';
    readonly slot: 1;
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
    readonly heroId: 'loi_vu';
    readonly slot: 2;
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
    readonly heroId: 'loi_vu';
    readonly slot: 3;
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
    readonly heroId: 'loi_vu';
    readonly slot: 4;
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
  readonly cu_dam_dia_chan: {
    readonly id: 'cu_dam_dia_chan';
    readonly heroId: 'thach_giap';
    readonly slot: 1;
    readonly name: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly cooldown: number;
    readonly energyCost: number;
    readonly damage: number;
    readonly range: number;
    readonly arcDeg: number;
    readonly knockback: number;
  };
  readonly tuong_da: {
    readonly id: 'tuong_da';
    readonly heroId: 'thach_giap';
    readonly slot: 2;
    readonly name: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly cooldown: number;
    readonly energyCost: number;
    readonly width: number;
    readonly height: number;
    readonly thickness: number;
    readonly distance: number;
    readonly duration: number;
  };
  readonly giap_nham: {
    readonly id: 'giap_nham';
    readonly heroId: 'thach_giap';
    readonly slot: 3;
    readonly name: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly cooldown: number;
    readonly energyCost: number;
    readonly shieldAmount: number;
    readonly damageReduction: number;
    readonly duration: number;
  };
  readonly nui_lo: {
    readonly id: 'nui_lo';
    readonly heroId: 'thach_giap';
    readonly slot: 4;
    readonly isUltimate: boolean;
    readonly name: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly cooldown: number;
    readonly energyCost: number;
    readonly damage: number;
    readonly radius: number;
    readonly knockback: number;
    readonly pillarCount: number;
    readonly duration: number;
  };
  readonly moc_giat: {
    readonly id: 'moc_giat';
    readonly heroId: 'da_yen';
    readonly slot: 1;
    readonly name: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly cooldown: number;
    readonly energyCost: number;
    readonly damage: number;
    readonly range: number;
  };
  readonly da_xoay: {
    readonly id: 'da_xoay';
    readonly heroId: 'da_yen';
    readonly slot: 2;
    readonly name: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly cooldown: number;
    readonly energyCost: number;
    readonly damage: number;
    readonly radius: number;
    readonly knockback: number;
  };
  readonly bay_cap: {
    readonly id: 'bay_cap';
    readonly heroId: 'da_yen';
    readonly slot: 3;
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
  readonly mang_cap_treo: {
    readonly id: 'mang_cap_treo';
    readonly heroId: 'da_yen';
    readonly slot: 4;
    readonly isUltimate: boolean;
    readonly name: string;
    readonly shortLabel: string;
    readonly description: string;
    readonly cooldown: number;
    readonly energyCost: number;
    readonly damage: number;
    readonly radius: number;
    readonly knockback: number;
  };
}

export type EnemyTypeId =
  | 'melee_rusher'
  | 'ranged_caster'
  | 'forest_ambusher'
  | 'thief_runner'
  | 'boss_loi_quai'
  | 'boss_cu_thu'
  | 'boss_ung_co_gioi';

export interface EnemyArchetypeData {
  readonly id: EnemyTypeId;
  readonly name: string;
  readonly kind: 'melee' | 'ranged' | 'ambush' | 'runner' | 'boss';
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

export interface UpgradesConfigData {
  readonly maxRank: number;
  readonly costs: readonly number[];
  readonly branches: {
    readonly vitality: { readonly id: 'vitality'; readonly name: string; readonly bonusPerRank: number; readonly description: string };
    readonly power: { readonly id: 'power'; readonly name: string; readonly bonusPerRank: number; readonly description: string };
    readonly haste: {
      readonly id: 'haste';
      readonly name: string;
      readonly cooldownReductionPerRank: number;
      readonly energyRegenPerRank: number;
      readonly description: string;
    };
  };
}

export interface WorldRegionData {
  readonly id: 'city' | 'forest';
  readonly name: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly color: string;
}

export interface WorldPointData {
  readonly id: string;
  readonly regionId: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly defaultUnlocked?: boolean;
}

export interface ForestEventData {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly triggerRadius: number;
  readonly rewardXp: number;
  readonly rewardShards: number;
  readonly enemies: readonly QuestWaveSpawn[];
}

export interface WorldConfigData {
  readonly regions: readonly WorldRegionData[];
  readonly landmarks: readonly WorldPointData[];
  readonly fastTravelPoints: readonly WorldPointData[];
  readonly hiddenItems: readonly WorldPointData[];
  readonly forestEvents: readonly ForestEventData[];
}

export type StoryQuestType = 'kill_waves' | 'rescue' | 'chase' | 'puzzle' | 'boss' | 'defense' | 'escort';

export interface StoryQuestNodePoint {
  readonly id?: string;
  readonly step?: number;
  readonly label: string;
  readonly x: number;
  readonly z: number;
}

export interface StoryQuestData {
  readonly id: string;
  readonly heroId: HeroId;
  readonly order: number;
  readonly type: StoryQuestType;
  readonly title: string;
  readonly locationName: string;
  readonly targetX: number;
  readonly targetZ: number;
  readonly spawnX: number;
  readonly spawnZ: number;
  readonly dialogue: readonly string[];
  readonly rescueNodes?: readonly StoryQuestNodePoint[];
  readonly guards?: readonly QuestWaveSpawn[];
  readonly chaseStart?: { readonly x: number; readonly z: number };
  readonly chaseEnd?: { readonly x: number; readonly z: number };
  readonly chaseFailDistance?: number;
  readonly puzzleNodes?: readonly StoryQuestNodePoint[];
  readonly bossSpawn?: { readonly type: EnemyTypeId; readonly x: number; readonly z: number };
  readonly defenseDurationSec?: number;
  readonly defenseMaxHp?: number;
  readonly escortStart?: { readonly x: number; readonly z: number };
  readonly escortEnd?: { readonly x: number; readonly z: number };
  readonly escortSpeed?: number;
  readonly escortMaxHp?: number;
  readonly rewards: { readonly xp: number; readonly upgradeShards: number };
}

export const HEROES_DATA: Readonly<Record<HeroId, HeroData>> = heroesJson as Readonly<Record<HeroId, HeroData>>;
export const LOI_VU_DATA: HeroData = HEROES_DATA.loi_vu;
export const THACH_GIAP_DATA: HeroData = HEROES_DATA.thach_giap;
export const DA_YEN_DATA: HeroData = HEROES_DATA.da_yen;
export const SKILLS_DATA: SkillsDataMap = skillsJson as SkillsDataMap;
export const ENEMIES_DATA: Readonly<Record<EnemyTypeId, EnemyArchetypeData>> =
  enemiesJson as Readonly<Record<EnemyTypeId, EnemyArchetypeData>>;
export const FIRST_RIFT_QUEST: FirstRiftQuestData = questsJson.khe_nut_dau_tien as FirstRiftQuestData;
export const UPGRADES_DATA: UpgradesConfigData = upgradesJson as UpgradesConfigData;
export const WORLD_DATA: WorldConfigData = worldJson as WorldConfigData;
export const LOI_VU_STORY_QUESTS: readonly StoryQuestData[] = storyQuestsJson.loi_vu as readonly StoryQuestData[];
export const THACH_GIAP_STORY_QUESTS: readonly StoryQuestData[] = storyQuestsJson.thach_giap as readonly StoryQuestData[];
export const DA_YEN_STORY_QUESTS: readonly StoryQuestData[] = storyQuestsJson.da_yen as readonly StoryQuestData[];
export const STORY_QUESTS_BY_HERO: Readonly<Record<HeroId, readonly StoryQuestData[]>> = {
  loi_vu: LOI_VU_STORY_QUESTS,
  thach_giap: THACH_GIAP_STORY_QUESTS,
  da_yen: DA_YEN_STORY_QUESTS
};

export function parseHexColor(hexString: string): number {
  const clean = hexString.startsWith('#') ? hexString.slice(1) : hexString;
  const parsed = Number.parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : 0xffffff;
}
