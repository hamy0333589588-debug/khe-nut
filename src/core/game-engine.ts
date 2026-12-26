import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { checkWebAssemblySupport, checkWebGL2Support, isLandscapeViewport } from './device';
import { PerfStatsTracker } from './perf-stats';
import {
  AdaptiveQualityMonitor,
  QUALITY_PRESETS,
  nextQualityTier,
  pickInitialQualityTier,
  resolvePresetPixelRatio,
  type QualityTier
} from './quality';
import { GameAudio } from './audio';
import { buildCityDistrict, findBestGrappleAnchor, type BuiltCityDistrict } from '../world/city-district';
import { HeroBaseStation } from '../world/hero-base';
import { ChunkManager, getRegionNameAt } from '../world/chunk-manager';
import { buildForestChunk, ForestFeaturesController } from '../world/forest-region';
import { DayNightCycle } from '../world/day-night';
import { WorldMapUi } from '../ui/world-map';
import { HeroAvatar, type HeroMotionState } from '../player/hero-avatar';
import { PlayerController, computeWorldMoveDirection } from '../player/character-controller';
import { ThirdPersonCamera } from '../player/third-person-camera';
import { TouchAndDesktopControls } from '../ui/touch-controls';
import { DebugHud } from '../ui/debug-hud';
import { CombatHud } from '../ui/combat-hud';
import {
  CooldownTracker,
  canActivateAbility,
  computeHeroDamage,
  findTargetsInArc,
  selectChainLightningTargets
} from '../combat/combat-math';
import { ElectricVfxPool } from '../combat/vfx-pool';
import { EnemyManager, type ActiveEnemy, type StoneBarrierObstacle } from '../enemies/enemy-manager';
import { FirstRiftQuestController } from '../quests/first-rift-quest';
import { StoryQuestManager } from '../quests/story-quest-manager';
import {
  FIRST_RIFT_QUEST,
  HEROES_DATA,
  SKILLS_DATA,
  STORY_QUESTS_BY_HERO,
  WORLD_DATA,
  type EnemyTypeId,
  type HeroId
} from '../data/game-data';
import {
  applyHeroUpgrade,
  computeEffectiveHeroStats,
  computeLevelFromXp,
  exportSaveJson,
  loadSaveData,
  parseAndValidateSaveJson,
  resetProgressKeepingSettings,
  writeSaveData,
  type KheNutSaveData,
  type UpgradeBranchId
} from '../save/save-system';

interface ActiveElectricField {
  x: number;
  y: number;
  z: number;
  remainingSec: number;
  tickTimer: number;
}

interface ActiveStormState {
  remainingSec: number;
  strikeTimer: number;
}

interface ActiveStoneWall {
  readonly mesh: THREE.Mesh;
  readonly collider: RAPIER.Collider;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  remainingSec: number;
}

/**
 * Bộ máy chạy đa anh hùng của "Khe Nứt" (Giai đoạn 4A: Lôi Vũ + Thạch Giáp + Căn cứ + Cây nâng cấp).
 */
export async function mountGame(root: HTMLElement): Promise<void> {
  root.innerHTML = `
    <div class="game-stage" id="game-stage">
      <div class="canvas-holder" id="canvas-holder"></div>
      <div class="ui-safe-layer" id="ui-safe-layer">
        <div class="stage-banner" id="stage-banner">KHE NỨT • Giai đoạn 4A</div>
      </div>
      <div class="loading-overlay" id="loading-overlay">
        <div class="loading-title">Đang tải Tân Cảng & Căn Cứ Anh Hùng...</div>
        <div class="loading-sub" id="loading-sub">Khởi tạo WebGL2 & Vật lý Rapier</div>
      </div>
      <div class="context-lost-banner is-hidden" id="context-banner">
        Đang khôi phục đồ họa WebGL...
      </div>
    </div>

    <div class="portrait-overlay" id="portrait-overlay" role="dialog" aria-live="polite">
      <div class="rotate-badge" aria-hidden="true">&#x21BB;</div>
      <div class="portrait-title">Vui lòng xoay ngang iPhone</div>
      <p class="portrait-desc">
        "Khe Nứt" chơi ở chế độ màn hình ngang. Hãy mở khóa xoay màn hình và đặt ngang máy để tiếp tục.
      </p>
    </div>
  `;

  const canvasHolder = root.querySelector<HTMLElement>('#canvas-holder');
  const uiLayer = root.querySelector<HTMLElement>('#ui-safe-layer');
  const loadingOverlay = root.querySelector<HTMLElement>('#loading-overlay');
  const loadingSub = root.querySelector<HTMLElement>('#loading-sub');
  const portraitOverlay = root.querySelector<HTMLElement>('#portrait-overlay');
  const contextBanner = root.querySelector<HTMLElement>('#context-banner');

  if (!canvasHolder || !uiLayer || !loadingOverlay || !loadingSub || !portraitOverlay || !contextBanner) {
    throw new Error('Thiếu cấu trúc khung giao diện.');
  }

  const preventGesture = (e: Event): void => e.preventDefault();
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });

  const updateOrientationOverlay = (): void => {
    portraitOverlay.classList.toggle(
      'is-visible',
      !isLandscapeViewport(window.innerWidth, window.innerHeight)
    );
  };
  updateOrientationOverlay();

  if (!checkWebGL2Support(document)) {
    loadingSub.textContent = 'Trình duyệt không hỗ trợ WebGL2. Vui lòng mở bằng Safari iOS 16+.';
    return;
  }
  if (!checkWebAssemblySupport()) {
    loadingSub.textContent =
      'WebAssembly đang bị chặn (thường do bật Lockdown Mode trên iPhone). Hãy tắt Lockdown Mode cho trang này rồi tải lại.';
    return;
  }

  try {
    await RAPIER.init();
  } catch {
    loadingSub.textContent = 'Không khởi tạo được bộ vật lý Rapier WASM. Vui lòng tải lại trang.';
    return;
  }

  const defaultTier = pickInitialQualityTier(
    window.innerWidth,
    window.innerHeight,
    navigator.maxTouchPoints ?? 0
  );
  const storage = typeof window.localStorage !== 'undefined' ? window.localStorage : null;
  let saveState: KheNutSaveData = loadSaveData(storage, defaultTier);

  let qualityTier: QualityTier = saveState.settings.qualityTier;
  let activeDpr = resolvePresetPixelRatio(window.devicePixelRatio || 1, qualityTier);

  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
    stencil: false,
    depth: true
  });
  renderer.setPixelRatio(activeDpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = QUALITY_PRESETS[qualityTier].shadows;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  renderer.info.autoReset = false;
  canvasHolder.appendChild(renderer.domElement);

  const skyColor = 0x7dd3fc;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(skyColor);
  const fog = new THREE.Fog(
    skyColor,
    QUALITY_PRESETS[qualityTier].fogNear,
    QUALITY_PRESETS[qualityTier].fogFar
  );
  scene.fog = fog;

  const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 1.05);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
  sunLight.position.set(28, 46, 24);
  sunLight.castShadow = QUALITY_PRESETS[qualityTier].shadows;
  sunLight.shadow.mapSize.set(
    QUALITY_PRESETS[qualityTier].shadowMapSize,
    QUALITY_PRESETS[qualityTier].shadowMapSize
  );
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 110;
  sunLight.shadow.camera.left = -26;
  sunLight.shadow.camera.right = 26;
  sunLight.shadow.camera.top = 26;
  sunLight.shadow.camera.bottom = -26;
  sunLight.shadow.bias = -0.0008;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const physicsWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const district: BuiltCityDistrict = buildCityDistrict(
    RAPIER,
    physicsWorld,
    QUALITY_PRESETS[qualityTier].shadows
  );
  scene.add(district.group);

  const heroBase = new HeroBaseStation();
  scene.add(heroBase.group);

  const chunkManager = new ChunkManager(
    RAPIER,
    physicsWorld,
    buildForestChunk,
    QUALITY_PRESETS[qualityTier].shadows
  );
  scene.add(chunkManager.root);

  const forestFeatures = new ForestFeaturesController();
  forestFeatures.syncFromSave(
    saveState.world.collectedItems,
    saveState.world.unlockedFastTravel,
    saveState.world.completedEvents
  );
  scene.add(forestFeatures.group);

  const dayNight = new DayNightCycle(saveState.world.timeOfDay);

  let activeHeroId: HeroId = saveState.player.heroId;
  const heroAvatar = new HeroAvatar(activeHeroId);
  heroAvatar.setCastShadow(QUALITY_PRESETS[qualityTier].shadows);
  scene.add(heroAvatar.root);
  scene.add(heroAvatar.blobShadow);

  const vfxPool = new ElectricVfxPool();
  scene.add(vfxPool.group);

  const enemyManager = new EnemyManager();
  scene.add(enemyManager.group);

  const questCtrl = new FirstRiftQuestController(
    saveState.quest.phase,
    saveState.quest.currentWave
  );
  scene.add(questCtrl.group);

  const storyQuestMgr = new StoryQuestManager(
    activeHeroId,
    saveState.quest.storyProgress[activeHeroId]
  );
  scene.add(storyQuestMgr.group);

  let bossPhaseCheckpoint: 1 | 2 = saveState.quest.bossPhaseCheckpoint === 2 ? 2 : 1;

  const playerController = new PlayerController(
    RAPIER,
    physicsWorld,
    saveState.player.x,
    saveState.player.y,
    saveState.player.z
  );
  playerController.setHeroProfile(activeHeroId);
  chunkManager.update(saveState.player.x, saveState.player.z, true);

  const tpCamera = new ThirdPersonCamera(RAPIER, window.innerWidth / Math.max(1, window.innerHeight));
  const audio = new GameAudio();
  audio.setEnabled(saveState.settings.soundEnabled);

  if (questCtrl.getPhase() === 'combat_waves') {
    const spawns = questCtrl.buildWaveSpawns(questCtrl.getCurrentWave());
    for (const sp of spawns) {
      enemyManager.spawnEnemy(sp.type, sp.x, sp.z);
    }
  }

  let activeProfile = saveState.player.heroes[activeHeroId];
  let activeHeroData = HEROES_DATA[activeHeroId];
  let effectiveStats = computeEffectiveHeroStats(activeHeroData, activeProfile);

  let heroHp = effectiveStats.maxHp;
  let heroEnergy = activeHeroData.maxEnergy;
  let shieldHp = 0;
  let armorBuffTimer = 0;
  let playerDefeated = false;

  const cooldowns = new CooldownTracker();
  let lockedTargetId: string | null = null;
  let invulnTimer = 0;
  let hitStopTimer = 0;

  let comboStep = 0;
  let comboWindowTimer = 0;
  let activePose: HeroMotionState | null = null;
  let activePoseTimer = 0;
  let pendingHitTimer = 0;
  let pendingHitStep = 0;
  let queuedCombo = false;

  // Kỹ năng riêng Lôi Vũ
  let dashStrikeTimer = 0;
  const dashHitIds = new Set<string>();
  let activeField: ActiveElectricField | null = null;
  let activeStorm: ActiveStormState | null = null;

  // Kỹ năng riêng Thạch Giáp
  let activeWall: ActiveStoneWall | null = null;
  let superJumpChargeSec = 0;
  let isChargingSuperJump = false;
  let pendingSuperSlam = false;

  let dialogueIdx = 0;
  let dialogueLines: readonly string[] = FIRST_RIFT_QUEST.npc.dialogue;
  let dialogueSpeaker = FIRST_RIFT_QUEST.npc.name;
  let dialogueContext: 'nv1' | 'story' = 'nv1';

  const clearStoneWall = (): void => {
    if (!activeWall) return;
    scene.remove(activeWall.mesh);
    activeWall.mesh.geometry.dispose();
    (activeWall.mesh.material as THREE.Material).dispose();
    physicsWorld.removeCollider(activeWall.collider, true);
    activeWall = null;
  };

  const syncHeroStatsAndUi = (resetBars: boolean): void => {
    activeHeroData = HEROES_DATA[activeHeroId];
    activeProfile = saveState.player.heroes[activeHeroId];
    effectiveStats = computeEffectiveHeroStats(activeHeroData, activeProfile);
    if (resetBars) {
      heroHp = effectiveStats.maxHp;
      heroEnergy = activeHeroData.maxEnergy;
      shieldHp = 0;
      armorBuffTimer = 0;
    } else {
      heroHp = Math.min(heroHp, effectiveStats.maxHp);
    }

    if (activeHeroId === 'loi_vu') {
      controls.setSkillLabels(
        SKILLS_DATA.tia_chop_luot.shortLabel,
        SKILLS_DATA.xich_set.shortLabel,
        SKILLS_DATA.luoi_dien.shortLabel,
        SKILLS_DATA.bao_set.shortLabel,
        'Né'
      );
    } else if (activeHeroId === 'thach_giap') {
      controls.setSkillLabels(
        SKILLS_DATA.cu_dam_dia_chan.shortLabel,
        SKILLS_DATA.tuong_da.shortLabel,
        SKILLS_DATA.giap_nham.shortLabel,
        SKILLS_DATA.nui_lo.shortLabel,
        'Né'
      );
    } else {
      controls.setSkillLabels(
        SKILLS_DATA.moc_giat.shortLabel,
        SKILLS_DATA.da_xoay.shortLabel,
        SKILLS_DATA.bay_cap.shortLabel,
        SKILLS_DATA.mang_cap_treo.shortLabel,
        'Né'
      );
    }
  };

  const switchActiveHero = (nextHeroId: HeroId): void => {
    activeHeroId = nextHeroId;
    heroAvatar.setHero(nextHeroId);
    heroAvatar.setCastShadow(QUALITY_PRESETS[qualityTier].shadows);
    playerController.setHeroProfile(nextHeroId);
    cooldowns.clearAll();
    activeField = null;
    activeStorm = null;
    dashStrikeTimer = 0;
    superJumpChargeSec = 0;
    isChargingSuperJump = false;
    pendingSuperSlam = false;
    clearStoneWall();
    enemyManager.clearAll();
    bossPhaseCheckpoint = 1;
    storyQuestMgr.setHeroAndIndex(nextHeroId, saveState.quest.storyProgress[nextHeroId]);
    saveState = {
      ...saveState,
      player: { ...saveState.player, heroId: nextHeroId }
    };
    syncHeroStatsAndUi(true);
    persistSave();
  };

  const persistSave = (px?: number, py?: number, pz?: number): void => {
    const lvlInfo = computeLevelFromXp(activeProfile.xp);
    const updatedProfile = {
      ...activeProfile,
      level: lvlInfo.level
    };
    activeProfile = updatedProfile;
    const nextStoryProgress = {
      ...saveState.quest.storyProgress,
      [activeHeroId]: storyQuestMgr.getQuestIndex()
    };
    saveState = {
      ...saveState,
      settings: {
        ...saveState.settings,
        qualityTier
      },
      player: {
        ...saveState.player,
        heroId: activeHeroId,
        x: px ?? saveState.player.x,
        y: py ?? saveState.player.y,
        z: pz ?? saveState.player.z,
        heroes: {
          ...saveState.player.heroes,
          [activeHeroId]: updatedProfile
        }
      },
      quest: {
        questId: 'khe_nut_dau_tien',
        phase: questCtrl.getPhase(),
        currentWave: questCtrl.getCurrentWave(),
        storyQuestIndex: nextStoryProgress.loi_vu,
        storyProgress: nextStoryProgress,
        bossPhaseCheckpoint
      },
      world: {
        ...saveState.world,
        timeOfDay: dayNight.getTimeOfDay()
      }
    };
    writeSaveData(saveState, storage);
  };

  const controls = new TouchAndDesktopControls(uiLayer, canvasHolder, () => {
    audio.unlock();
  });

  const perfStats = new PerfStatsTracker();
  const qualityMonitor = new AdaptiveQualityMonitor();

  const applyQualityPreset = (nextTier: QualityTier, autoDowngraded = false): void => {
    qualityTier = nextTier;
    const preset = QUALITY_PRESETS[nextTier];
    activeDpr = resolvePresetPixelRatio(window.devicePixelRatio || 1, nextTier);
    renderer.setPixelRatio(activeDpr);
    renderer.setSize(window.innerWidth, window.innerHeight);

    renderer.shadowMap.enabled = preset.shadows;
    sunLight.castShadow = preset.shadows;
    heroAvatar.setCastShadow(preset.shadows);

    if (sunLight.shadow.map && sunLight.shadow.mapSize.width !== preset.shadowMapSize) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    }
    sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);

    fog.near = preset.fogNear;
    fog.far = preset.fogFar;
    chunkManager.setEnableShadows(preset.shadows);

    debugHud.updateQualityTier(nextTier, autoDowngraded);
    persistSave();
  };

  const startStoryQuestGameplay = (qIdx: number): void => {
    const started = storyQuestMgr.startCurrentStoryQuest();
    if (!started) return;
    enemyManager.clearAll();

    if (started.type === 'rescue' && started.guards) {
      let idx = 0;
      for (const g of started.guards) {
        for (let c = 0; c < g.count; c += 1) {
          const ang = (idx / 5) * Math.PI * 2;
          enemyManager.spawnEnemy(
            g.type,
            started.targetX + Math.cos(ang) * 9,
            started.targetZ + Math.sin(ang) * 9
          );
          idx += 1;
        }
      }
    } else if (started.type === 'chase' && started.chaseStart) {
      enemyManager.spawnEnemy('thief_runner', started.chaseStart.x, started.chaseStart.z);
    } else if (started.type === 'boss' && started.bossSpawn) {
      enemyManager.spawnEnemy(
        started.bossSpawn.type,
        started.bossSpawn.x,
        started.bossSpawn.z
      );
      if (bossPhaseCheckpoint === 2) {
        enemyManager.setBossToPhase2();
      }
    }
    combatHud.showToast(`Bắt đầu NV ${qIdx + 1}/5: ${started.title}`);
  };

  const finishDialogueFlow = (): void => {
    combatHud.hideDialogue();
    if (dialogueContext === 'nv1') {
      questCtrl.advanceToGoPlaza();
      persistSave();
    } else {
      startStoryQuestGameplay(storyQuestMgr.getQuestIndex());
      persistSave(lastKnownX, lastKnownY, lastKnownZ);
    }
  };

  const jumpToStoryQuestDebug = (qIdx: number): void => {
    audio.unlock();
    enemyManager.clearAll();
    playerDefeated = false;
    syncHeroStatsAndUi(true);
    bossPhaseCheckpoint = 1;
    storyQuestMgr.setQuestIndex(qIdx);

    if (activeHeroId === 'loi_vu' && qIdx === 0) {
      questCtrl.restartQuest();
      chunkManager.update(0, 22, true);
      playerController.teleport(0, 0.2, 22);
      lastKnownX = 0;
      lastKnownY = 0.2;
      lastKnownZ = 22;
    } else {
      questCtrl.completeQuest();
      const q = STORY_QUESTS_BY_HERO[activeHeroId][qIdx];
      if (q) {
        chunkManager.update(q.spawnX, q.spawnZ, true);
        playerController.teleport(q.spawnX, 0.25, q.spawnZ);
        lastKnownX = q.spawnX;
        lastKnownY = 0.25;
        lastKnownZ = q.spawnZ;
      }
    }
    combatHud.showToast(`Debug: Nhảy tới NV ${qIdx + 1}/5`);
    persistSave(lastKnownX, lastKnownY, lastKnownZ);
  };

  const debugHud = new DebugHud(uiLayer, {
    onCycleQuality: () => {
      qualityMonitor.setAutoEnabled(false);
      applyQualityPreset(nextQualityTier(qualityTier), false);
    },
    onJumpToQuest: (qIdx: number) => {
      jumpToStoryQuestDebug(qIdx);
    }
  });
  debugHud.updateQualityTier(qualityTier, false);

  const worldMapUi = new WorldMapUi(uiLayer, {
    onFastTravel: (_pointId: string, tx: number, tz: number, name: string) => {
      audio.unlock();
      chunkManager.update(tx, tz, true);
      playerController.teleport(tx, 0.25, tz);
      lastKnownX = tx;
      lastKnownY = 0.25;
      lastKnownZ = tz;
      combatHud.showToast(`Đã dịch chuyển tới ${name}`);
      persistSave(tx, 0.25, tz);
    }
  });
  worldMapUi.bindOpenAction(() => {
    audio.unlock();
    worldMapUi.openWorldMap(
      lastKnownX,
      lastKnownZ,
      saveState.world.collectedItems,
      saveState.world.unlockedFastTravel
    );
  });

  const spawnWave = (
    spawns: Array<{ readonly type: EnemyTypeId; readonly x: number; readonly z: number }>
  ): void => {
    enemyManager.clearAll();
    for (const sp of spawns) {
      enemyManager.spawnEnemy(sp.type, sp.x, sp.z);
    }
  };

  const combatHud = new CombatHud(uiLayer, {
    onQuestAction: () => {
      audio.unlock();
      if (activeHeroId === 'loi_vu' && storyQuestMgr.getQuestIndex() === 0) {
        if (questCtrl.getPhase() === 'talk_npc') {
          dialogueContext = 'nv1';
          dialogueSpeaker = FIRST_RIFT_QUEST.npc.name;
          dialogueLines = FIRST_RIFT_QUEST.npc.dialogue;
          dialogueIdx = 0;
          combatHud.showDialogue(dialogueSpeaker, dialogueLines[0] ?? '', dialogueLines.length <= 1);
        } else if (questCtrl.getPhase() === 'close_rift') {
          questCtrl.completeQuest();
          const reward = FIRST_RIFT_QUEST.rewards;
          const nextXp = activeProfile.xp + reward.xp;
          activeProfile = {
            ...activeProfile,
            xp: nextXp,
            level: computeLevelFromXp(nextXp).level
          };
          saveState = {
            ...saveState,
            player: {
              ...saveState.player,
              upgradeShards: saveState.player.upgradeShards + reward.upgradeShards
            }
          };
          effectiveStats = computeEffectiveHeroStats(activeHeroData, activeProfile);
          audio.playQuestComplete();
          vfxPool.spawnRing(FIRST_RIFT_QUEST.rift.x, 0.2, FIRST_RIFT_QUEST.rift.z, 0.8, 9.0, 0.6, 0xfacc15);
          storyQuestMgr.completeCurrentQuest();
          persistSave();
          combatHud.showVictoryModal(
            reward.xp,
            reward.upgradeShards,
            'Đã mở NV 2/5: Mạch Điện Mất Tích!',
            'Hoàn thành NV 1/5: Khe Nứt Đầu Tiên!'
          );
        }
        return;
      }

      const sq = storyQuestMgr.getCurrentQuest();
      if (!sq) return;
      if (!storyQuestMgr.isActiveQuestStarted()) {
        dialogueContext = 'story';
        dialogueSpeaker = `NV ${sq.order}/5 • ${sq.title}`;
        dialogueLines = sq.dialogue;
        dialogueIdx = 0;
        combatHud.showDialogue(dialogueSpeaker, dialogueLines[0] ?? '', dialogueLines.length <= 1);
        return;
      }

      const res = storyQuestMgr.tryInteractNode(lastKnownX, lastKnownZ);
      if (res.kind === 'rescue') {
        audio.playQuestComplete();
        combatHud.showToast(`Đã giải cứu ${res.label}!`);
        if (res.allDone) {
          const reward = sq.rewards;
          const nextXp = activeProfile.xp + reward.xp;
          activeProfile = { ...activeProfile, xp: nextXp, level: computeLevelFromXp(nextXp).level };
          saveState = {
            ...saveState,
            player: { ...saveState.player, upgradeShards: saveState.player.upgradeShards + reward.upgradeShards }
          };
          effectiveStats = computeEffectiveHeroStats(activeHeroData, activeProfile);
          enemyManager.clearAll();
          storyQuestMgr.completeCurrentQuest();
          persistSave();
          combatHud.showVictoryModal(
            reward.xp,
            reward.upgradeShards,
            'Đã mở NV 3/5: Truy Đuổi Kẻ Đánh Cắp!',
            'Hoàn thành NV 2/5: Mạch Điện Mất Tích!'
          );
        }
      } else if (res.kind === 'puzzle_ok') {
        audio.playDodge();
        combatHud.showToast(`Đã kích hoạt Trụ Sét ${res.step}/3!`);
        if (res.allDone) {
          const reward = sq.rewards;
          const nextXp = activeProfile.xp + reward.xp;
          activeProfile = { ...activeProfile, xp: nextXp, level: computeLevelFromXp(nextXp).level };
          saveState = {
            ...saveState,
            player: { ...saveState.player, upgradeShards: saveState.player.upgradeShards + reward.upgradeShards }
          };
          effectiveStats = computeEffectiveHeroStats(activeHeroData, activeProfile);
          audio.playQuestComplete();
          storyQuestMgr.completeCurrentQuest();
          persistSave();
          combatHud.showVictoryModal(
            reward.xp,
            reward.upgradeShards,
            'Đã mở NV 5/5: Trận Trùm Lôi Quái!',
            'Hoàn thành NV 4/5: Lưới Sáng Rừng Sâu!'
          );
        }
      } else if (res.kind === 'puzzle_wrong') {
        audio.playPlayerHurt();
        combatHud.showToast('Sai thứ tự! Hãy bật lại từ Trụ Sét 1.');
      }
    },
    onOpenBase: () => {
      audio.unlock();
      persistSave(lastKnownX, lastKnownY, lastKnownZ);
      combatHud.openBaseModal(saveState);
    },
    onSelectHero: (heroId: HeroId) => {
      audio.unlock();
      if (heroId !== activeHeroId) {
        switchActiveHero(heroId);
      }
      combatHud.openBaseModal(saveState, `Đã chọn ${HEROES_DATA[heroId].name} ra trận!`);
    },
    onUpgradeHero: (heroId: HeroId, branch: UpgradeBranchId) => {
      audio.unlock();
      const res = applyHeroUpgrade(saveState, heroId, branch);
      if (!res.ok) {
        combatHud.openBaseModal(saveState, res.reason);
        return;
      }
      saveState = res.data;
      if (heroId === activeHeroId) {
        syncHeroStatsAndUi(false);
      }
      persistSave(lastKnownX, lastKnownY, lastKnownZ);
      combatHud.openBaseModal(saveState, `Đã nâng cấp thành công cho ${HEROES_DATA[heroId].name}!`);
    },
    onAdvanceDialogue: () => {
      audio.unlock();
      dialogueIdx += 1;
      if (dialogueIdx < dialogueLines.length) {
        combatHud.showDialogue(
          dialogueSpeaker,
          dialogueLines[dialogueIdx] ?? '',
          dialogueIdx === dialogueLines.length - 1
        );
      } else {
        finishDialogueFlow();
      }
    },
    onSkipDialogue: () => {
      audio.unlock();
      finishDialogueFlow();
    },
    onRetryWave: () => {
      audio.unlock();
      combatHud.hideOutcomeModal();
      playerDefeated = false;
      syncHeroStatsAndUi(true);
      cooldowns.clearAll();
      activeField = null;
      activeStorm = null;
      clearStoneWall();
      if (activeHeroId === 'loi_vu' && storyQuestMgr.getQuestIndex() === 0) {
        playerController.teleport(0, 0.2, -4);
        spawnWave(questCtrl.buildWaveSpawns(questCtrl.getCurrentWave()));
        persistSave(0, 0.2, -4);
      } else {
        const sq = storyQuestMgr.getCurrentQuest();
        if (sq) {
          chunkManager.update(sq.spawnX, sq.spawnZ, true);
          playerController.teleport(sq.spawnX, 0.25, sq.spawnZ);
          startStoryQuestGameplay(storyQuestMgr.getQuestIndex());
          persistSave(sq.spawnX, 0.25, sq.spawnZ);
        }
      }
    },
    onRestartQuest: () => {
      audio.unlock();
      enemyManager.clearAll();
      activeField = null;
      activeStorm = null;
      clearStoneWall();
      lockedTargetId = null;
      syncHeroStatsAndUi(true);
      questCtrl.restartQuest();
      playerController.teleport(0, 0.2, 22);
      persistSave(0, 0.2, 22);
    },
    onToggleShake: (enabled: boolean) => {
      saveState = {
        ...saveState,
        settings: { ...saveState.settings, cameraShakeEnabled: enabled }
      };
      persistSave();
    },
    onToggleSound: (enabled: boolean) => {
      audio.setEnabled(enabled);
      if (enabled) audio.unlock();
      saveState = {
        ...saveState,
        settings: { ...saveState.settings, soundEnabled: enabled }
      };
      persistSave();
    },
    onExportSave: () => {
      persistSave(lastKnownX, lastKnownY, lastKnownZ);
      const json = exportSaveJson(saveState);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'khe-nut-save.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onImportSaveText: (jsonText: string) => {
      const parsed = parseAndValidateSaveJson(jsonText, qualityTier);
      if (!parsed.ok) {
        return { ok: false, message: parsed.error };
      }
      saveState = parsed.data;
      writeSaveData(saveState, storage);
      activeHeroId = saveState.player.heroId;
      heroAvatar.setHero(activeHeroId);
      playerController.setHeroProfile(activeHeroId);
      syncHeroStatsAndUi(true);
      playerDefeated = false;
      activeField = null;
      activeStorm = null;
      clearStoneWall();
      lockedTargetId = null;

      audio.setEnabled(saveState.settings.soundEnabled);
      applyQualityPreset(saveState.settings.qualityTier, false);
      combatHud.syncSettings(saveState);
      combatHud.hideOutcomeModal();
      combatHud.hideDialogue();

      questCtrl.setState(saveState.quest.phase, saveState.quest.currentWave);
      storyQuestMgr.setHeroAndIndex(activeHeroId, saveState.quest.storyProgress[activeHeroId]);
      forestFeatures.syncFromSave(
        saveState.world.collectedItems,
        saveState.world.unlockedFastTravel,
        saveState.world.completedEvents
      );
      chunkManager.update(saveState.player.x, saveState.player.z, true);
      playerController.teleport(saveState.player.x, saveState.player.y, saveState.player.z);

      if (saveState.quest.phase === 'combat_waves') {
        spawnWave(questCtrl.buildWaveSpawns(saveState.quest.currentWave));
      } else {
        enemyManager.clearAll();
      }
      return { ok: true, message: 'Đã nhập file lưu và khôi phục tiến trình thành công!' };
    },
    onResetSave: () => {
      saveState = resetProgressKeepingSettings(saveState);
      writeSaveData(saveState, storage);
      activeHeroId = saveState.player.heroId;
      heroAvatar.setHero(activeHeroId);
      playerController.setHeroProfile(activeHeroId);
      syncHeroStatsAndUi(true);
      playerDefeated = false;
      activeField = null;
      activeStorm = null;
      clearStoneWall();
      lockedTargetId = null;
      enemyManager.clearAll();
      questCtrl.restartQuest();
      storyQuestMgr.setHeroAndIndex(activeHeroId, 0);
      forestFeatures.syncFromSave(
        saveState.world.collectedItems,
        saveState.world.unlockedFastTravel,
        saveState.world.completedEvents
      );
      chunkManager.update(0, 22, true);
      playerController.teleport(0, 0.2, 22);
    }
  });
  combatHud.syncSettings(saveState);
  syncHeroStatsAndUi(true);

  loadingOverlay.classList.add('is-hidden');

  let paused = document.hidden;
  let contextLost = false;
  let lastTimestamp = performance.now();
  let autosaveTimer = 0;
  let lastKnownX = saveState.player.x;
  let lastKnownY = saveState.player.y;
  let lastKnownZ = saveState.player.z;

  const maybeShake = (amount: number): void => {
    if (saveState.settings.cameraShakeEnabled) {
      tpCamera.addShake(amount);
    }
  };

  const getFacingOrLockedTarget = (px: number, pz: number): ActiveEnemy | null => {
    const enemies = enemyManager.getEnemies();
    if (lockedTargetId) {
      const found = enemies.find((e) => e.id === lockedTargetId && e.alive);
      if (found) return found;
      lockedTargetId = null;
    }
    let best: ActiveEnemy | null = null;
    let bestDist = 11.0;
    for (const e of enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - px, e.z - pz);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  };

  const dealDamageToEnemy = (
    enemy: ActiveEnemy,
    rawDmg: number,
    kbX: number,
    kbZ: number,
    isSkill: boolean
  ): void => {
    const res = enemyManager.applyDamage(enemy, rawDmg, kbX, kbZ);
    if (res.dealt > 0) {
      combatHud.spawnDamageNumber(enemy.x, enemy.y, enemy.z, res.dealt, isSkill ? 'skill' : 'normal');
      const sparkColor = activeHeroId === 'thach_giap' ? 0xf59e0b : 0x7dd3fc;
      vfxPool.spawnSparks(enemy.x, enemy.y + 1.0, enemy.z, isSkill ? 10 : 6, 6.5, sparkColor);
      audio.playHit();
      if (res.killed) {
        const nextXp = activeProfile.xp + enemy.archetype.xpReward;
        activeProfile = {
          ...activeProfile,
          xp: nextXp,
          level: computeLevelFromXp(nextXp).level
        };
        effectiveStats = computeEffectiveHeroStats(activeHeroData, activeProfile);
        if (lockedTargetId === enemy.id) {
          lockedTargetId = null;
        }
      }
    }
  };

  const startComboAttack = (stepIndex: number, px: number, pz: number): void => {
    const stepData = activeHeroData.basicCombo[stepIndex - 1];
    if (!stepData) return;

    comboStep = stepIndex;
    activePose = `attack${stepIndex}` as HeroMotionState;
    activePoseTimer = stepData.duration;
    pendingHitTimer = stepData.hitTime;
    pendingHitStep = stepIndex;
    comboWindowTimer = stepData.duration + 0.38;

    const target = getFacingOrLockedTarget(px, pz);
    let dirX = Math.sin(playerController.getFacingYaw());
    let dirZ = Math.cos(playerController.getFacingYaw());
    if (target) {
      const dx = target.x - px;
      const dz = target.z - pz;
      const len = Math.hypot(dx, dz) || 1;
      dirX = dx / len;
      dirZ = dz / len;
    }

    playerController.triggerDashImpulse(dirX, dirZ, stepData.lunge * 2.2, 0.12, false);
    audio.playAttack(stepIndex);
  };

  const handleResize = (): void => {
    updateOrientationOverlay();
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    activeDpr = resolvePresetPixelRatio(window.devicePixelRatio || 1, qualityTier);
    renderer.setPixelRatio(activeDpr);
    renderer.setSize(w, h);
    tpCamera.setAspect(w / h);
  };

  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);

  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    controls.resetAll();
    if (paused) {
      persistSave(lastKnownX, lastKnownY, lastKnownZ);
    } else {
      lastTimestamp = performance.now();
      qualityMonitor.resetWarmup(1.5);
    }
  });

  window.addEventListener('pagehide', () => {
    persistSave(lastKnownX, lastKnownY, lastKnownZ);
  });

  renderer.domElement.addEventListener('webglcontextlost', (e: Event) => {
    e.preventDefault();
    contextLost = true;
    controls.resetAll();
    contextBanner.classList.remove('is-hidden');
  });

  renderer.domElement.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    contextBanner.classList.add('is-hidden');
    lastTimestamp = performance.now();
    applyQualityPreset(qualityTier, false);
  });

  const tick = (now: number): void => {
    requestAnimationFrame(tick);

    if (paused || contextLost || !isLandscapeViewport(window.innerWidth, window.innerHeight)) {
      lastTimestamp = now;
      return;
    }

    const rawDt = (now - lastTimestamp) / 1000;
    lastTimestamp = now;
    if (rawDt <= 0) return;
    const dt = Math.min(0.05, rawDt);

    if (combatHud.isModalOpen() || worldMapUi.isOpen() || playerDefeated) {
      controls.consumeSnapshot();
      renderer.info.reset();
      renderer.render(scene, tpCamera.camera);
      return;
    }

    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - dt);
      renderer.info.reset();
      renderer.render(scene, tpCamera.camera);
      return;
    }

    cooldowns.tick(dt);
    invulnTimer = Math.max(0, invulnTimer - dt);
    if (armorBuffTimer > 0) {
      armorBuffTimer = Math.max(0, armorBuffTimer - dt);
      if (armorBuffTimer <= 0) shieldHp = 0;
    }
    heroEnergy = Math.min(
      activeHeroData.maxEnergy,
      heroEnergy + effectiveStats.energyRegenPerSec * dt
    );

    const inputSnap = controls.consumeSnapshot();
    tpCamera.applyLookDelta(inputSnap.lookDeltaYaw, inputSnap.lookDeltaPitch);

    if (inputSnap.lockPressed) {
      if (lockedTargetId !== null) {
        lockedTargetId = null;
      } else {
        let closest: ActiveEnemy | null = null;
        let closestDist = 20;
        for (const e of enemyManager.getEnemies()) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - lastKnownX, e.z - lastKnownZ);
          if (d < closestDist) {
            closestDist = d;
            closest = e;
          }
        }
        lockedTargetId = closest ? closest.id : null;
      }
    }

    let moveDirX = Math.sin(playerController.getFacingYaw());
    let moveDirZ = Math.cos(playerController.getFacingYaw());
    if (inputSnap.magnitude >= 0.15) {
      const wd = computeWorldMoveDirection(inputSnap.moveX, inputSnap.moveZ, tpCamera.getYaw());
      moveDirX = wd.dirX;
      moveDirZ = wd.dirZ;
    }

    // Xử lý Di chuyển riêng:
    // - Lôi Vũ: Né (đất) + Lướt trên không (khi đang nhảy)
    // - Thạch Giáp: Né (đất) + Giữ nút Nhảy để Nhảy Siêu Cao
    let effectiveJumpPressed = inputSnap.jumpPressed;

    if (activeHeroId === 'thach_giap' && activeHeroData.superJump) {
      effectiveJumpPressed = false;
      const sj = activeHeroData.superJump;
      if (inputSnap.jumpHeld && playerController.isGrounded()) {
        isChargingSuperJump = true;
        superJumpChargeSec = Math.min(sj.maxChargeSec, superJumpChargeSec + dt);
        controls.setJumpChargeRatio(superJumpChargeSec / sj.maxChargeSec);
      } else if (isChargingSuperJump && (inputSnap.jumpReleased || !inputSnap.jumpHeld)) {
        const held = superJumpChargeSec;
        isChargingSuperJump = false;
        superJumpChargeSec = 0;
        controls.setJumpChargeRatio(0);
        if (playerController.isGrounded()) {
          if (held >= sj.minChargeSec) {
            const ratio = Math.min(1, (held - sj.minChargeSec) / (sj.maxChargeSec - sj.minChargeSec));
            const launchVel = activeHeroData.jumpVelocity + ratio * (sj.maxVelocity - activeHeroData.jumpVelocity);
            playerController.triggerVerticalLaunch(launchVel);
            pendingSuperSlam = ratio >= 0.25;
            vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 0.5, 2.8, 0.3, 0xf59e0b);
            audio.playDodge();
          } else {
            effectiveJumpPressed = true;
          }
        }
      } else {
        isChargingSuperJump = false;
        superJumpChargeSec = 0;
        controls.setJumpChargeRatio(0);
      }
    }

    if (inputSnap.dodgePressed) {
      if (activeHeroId === 'da_yen' && activeHeroData.grapple && !playerController.isGrounded()) {
        const gCfg = activeHeroData.grapple;
        const anchor = findBestGrappleAnchor(
          lastKnownX,
          lastKnownY + 1.2,
          lastKnownZ,
          tpCamera.getYaw(),
          gCfg.range
        );
        if (anchor && canActivateAbility(cooldowns.getRemaining('grapple'), heroEnergy, gCfg.energyCost)) {
          heroEnergy -= gCfg.energyCost;
          cooldowns.start('grapple', gCfg.cooldown * effectiveStats.cooldownMultiplier);
          const dx = anchor.x - lastKnownX;
          const dy = anchor.y - (lastKnownY + 1.0);
          const dz = anchor.z - lastKnownZ;
          const dist = Math.hypot(dx, dy, dz) || 1;
          playerController.triggerGrappleLaunch(
            (dx / dist) * gCfg.pullSpeed,
            Math.max(9.5, (dy / dist) * gCfg.pullSpeed + 5.0),
            (dz / dist) * gCfg.pullSpeed,
            0.34
          );
          activePose = 'air_dash';
          activePoseTimer = 0.34;
          vfxPool.spawnLightningBolt(
            lastKnownX,
            lastKnownY + 1.2,
            lastKnownZ,
            anchor.x,
            anchor.y,
            anchor.z,
            0xfacc15,
            0.32
          );
          audio.playDodge();
        }
      } else if (activeHeroId === 'loi_vu' && activeHeroData.airDash && !playerController.isGrounded() && playerController.canAirDash()) {
        const airCfg = activeHeroData.airDash;
        if (canActivateAbility(cooldowns.getRemaining('air_dash'), heroEnergy, airCfg.energyCost)) {
          heroEnergy -= airCfg.energyCost;
          cooldowns.start('air_dash', airCfg.cooldown * effectiveStats.cooldownMultiplier);
          playerController.consumeAirDash();
          playerController.triggerDashImpulse(moveDirX, moveDirZ, airCfg.speed, airCfg.duration, true);
          activePose = 'air_dash';
          activePoseTimer = airCfg.duration;
          invulnTimer = Math.max(invulnTimer, airCfg.duration);
          vfxPool.spawnSparks(lastKnownX, lastKnownY + 1.0, lastKnownZ, 12, 7.5);
          audio.playDodge();
        }
      } else if (playerController.isGrounded()) {
        const dodgeCfg = activeHeroData.dodge;
        if (canActivateAbility(cooldowns.getRemaining('dodge'), heroEnergy, dodgeCfg.energyCost)) {
          cooldowns.start('dodge', dodgeCfg.cooldown * effectiveStats.cooldownMultiplier);
          playerController.triggerDashImpulse(moveDirX, moveDirZ, dodgeCfg.speed, dodgeCfg.duration, false);
          activePose = 'dodge';
          activePoseTimer = dodgeCfg.duration;
          invulnTimer = Math.max(invulnTimer, dodgeCfg.invulnDuration);
          pendingHitTimer = 0;
          vfxPool.spawnRing(
            lastKnownX,
            lastKnownY,
            lastKnownZ,
            0.35,
            1.8,
            0.22,
            activeHeroId === 'thach_giap' ? 0xf59e0b : 0x38bdf8
          );
          audio.playDodge();
        }
      }
    }

    // Xử lý 3 Skill + 1 Tuyệt chiêu theo anh hùng đang dùng
    const powerRank = activeProfile.upgrades.power;
    const cdMult = effectiveStats.cooldownMultiplier;

    if (activeHeroId === 'loi_vu') {
      if (inputSnap.skill1Pressed) {
        const s1 = SKILLS_DATA.tia_chop_luot;
        if (canActivateAbility(cooldowns.getRemaining(s1.id), heroEnergy, s1.energyCost)) {
          heroEnergy -= s1.energyCost;
          cooldowns.start(s1.id, s1.cooldown * cdMult);
          const speed = s1.dashDistance / s1.dashDuration;
          playerController.triggerDashImpulse(moveDirX, moveDirZ, speed, s1.dashDuration, true);
          activePose = 'air_dash';
          activePoseTimer = s1.dashDuration;
          dashStrikeTimer = s1.dashDuration;
          dashHitIds.clear();
          invulnTimer = Math.max(invulnTimer, s1.dashDuration + 0.08);
          audio.playLightningSkill(false);
          maybeShake(0.14);
        }
      }

      if (inputSnap.skill2Pressed) {
        const s2 = SKILLS_DATA.xich_set;
        if (canActivateAbility(cooldowns.getRemaining(s2.id), heroEnergy, s2.energyCost)) {
          heroEnergy -= s2.energyCost;
          cooldowns.start(s2.id, s2.cooldown * cdMult);
          activePose = 'skill_cast';
          activePoseTimer = 0.26;
          audio.playLightningSkill(false);
          const chain = selectChainLightningTargets(
            lastKnownX,
            lastKnownZ,
            s2.castRange,
            s2.chainRadius,
            s2.maxTargets,
            enemyManager.getEnemies(),
            lockedTargetId
          );
          let prevX = lastKnownX;
          let prevY = lastKnownY + 1.25;
          let prevZ = lastKnownZ;
          let dmg = computeHeroDamage(s2.damage, activeProfile.level, powerRank);
          if (chain.length === 0) {
            vfxPool.spawnLightningBolt(prevX, prevY, prevZ, prevX + moveDirX * 7, prevY, prevZ + moveDirZ * 7);
          } else {
            for (const target of chain) {
              vfxPool.spawnLightningBolt(prevX, prevY, prevZ, target.x, target.y + 1.1, target.z);
              dealDamageToEnemy(target, dmg, 0, 0, true);
              prevX = target.x;
              prevY = target.y + 1.1;
              prevZ = target.z;
              dmg = Math.round(dmg * s2.chainDecay);
            }
            maybeShake(0.16);
          }
        }
      }

      if (inputSnap.skill3Pressed) {
        const s3 = SKILLS_DATA.luoi_dien;
        if (canActivateAbility(cooldowns.getRemaining(s3.id), heroEnergy, s3.energyCost)) {
          heroEnergy -= s3.energyCost;
          cooldowns.start(s3.id, s3.cooldown * cdMult);
          activePose = 'skill_cast';
          activePoseTimer = 0.26;
          activeField = {
            x: lastKnownX,
            y: lastKnownY,
            z: lastKnownZ,
            remainingSec: s3.duration,
            tickTimer: 0.05
          };
          vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 0.8, s3.radius, 0.45, 0x38bdf8);
          audio.playLightningSkill(false);
        }
      }

      if (inputSnap.ultPressed) {
        const ult = SKILLS_DATA.bao_set;
          if (canActivateAbility(cooldowns.getRemaining(ult.id), heroEnergy, ult.energyCost)) {
          heroEnergy -= ult.energyCost;
          cooldowns.start(ult.id, ult.cooldown * cdMult);
          activePose = 'skill_cast';
          activePoseTimer = 0.36;
          invulnTimer = Math.max(invulnTimer, 0.55);
          activeStorm = { remainingSec: ult.duration, strikeTimer: 0.05 };
          vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 1.0, ult.radius, 0.55, 0xfacc15);
          audio.playLightningSkill(true);
          maybeShake(0.28);
        }
      }
    } else if (activeHeroId === 'thach_giap') {
      // Bộ chiêu của Thạch Giáp
      if (inputSnap.skill1Pressed) {
        const s1 = SKILLS_DATA.cu_dam_dia_chan;
        if (canActivateAbility(cooldowns.getRemaining(s1.id), heroEnergy, s1.energyCost)) {
          heroEnergy -= s1.energyCost;
          cooldowns.start(s1.id, s1.cooldown * cdMult);
          activePose = 'attack3';
          activePoseTimer = 0.36;
          playerController.triggerDashImpulse(moveDirX, moveDirZ, 6.5, 0.14, false);
          vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 0.8, s1.range, 0.38, 0xf59e0b);
          audio.playLightningSkill(false);
          maybeShake(0.24);

          const hits = findTargetsInArc(
            lastKnownX,
            lastKnownZ,
            playerController.getFacingYaw(),
            s1.range,
            s1.arcDeg,
            enemyManager.getEnemies()
          );
          const dmg = computeHeroDamage(s1.damage, activeProfile.level, powerRank);
          for (const target of hits) {
            const dx = target.x - lastKnownX;
            const dz = target.z - lastKnownZ;
            const dLen = Math.hypot(dx, dz) || 1;
            dealDamageToEnemy(
              target,
              dmg,
              (dx / dLen) * s1.knockback,
              (dz / dLen) * s1.knockback,
              true
            );
          }
          if (hits.length > 0) hitStopTimer = 0.05;
        }
      }

      if (inputSnap.skill2Pressed) {
        const s2 = SKILLS_DATA.tuong_da;
        if (canActivateAbility(cooldowns.getRemaining(s2.id), heroEnergy, s2.energyCost)) {
          heroEnergy -= s2.energyCost;
          cooldowns.start(s2.id, s2.cooldown * cdMult);
          activePose = 'skill_cast';
          activePoseTimer = 0.28;
          clearStoneWall();

          const yaw = playerController.getFacingYaw();
          const wx = lastKnownX + Math.sin(yaw) * s2.distance;
          const wz = lastKnownZ + Math.cos(yaw) * s2.distance;
          const wy = lastKnownY + s2.height * 0.5;

          const wallGeo = new THREE.BoxGeometry(s2.width, s2.height, s2.thickness);
          const wallMat = new THREE.MeshLambertMaterial({ color: 0x57534e });
          const wallMesh = new THREE.Mesh(wallGeo, wallMat);
          wallMesh.position.set(wx, wy, wz);
          wallMesh.rotation.y = yaw;
          scene.add(wallMesh);

          const halfYaw = yaw * 0.5;
          const colDesc = RAPIER.ColliderDesc.cuboid(s2.width * 0.5, s2.height * 0.5, s2.thickness * 0.5)
            .setTranslation(wx, wy, wz)
            .setRotation({ x: 0, y: Math.sin(halfYaw), z: 0, w: Math.cos(halfYaw) });
          const collider = physicsWorld.createCollider(colDesc);

          activeWall = {
            mesh: wallMesh,
            collider,
            x: wx,
            z: wz,
            radius: s2.width * 0.55,
            remainingSec: s2.duration
          };
          vfxPool.spawnSparks(wx, lastKnownY + 0.5, wz, 10, 5.0, 0xf59e0b);
          audio.playDodge();
        }
      }

      if (inputSnap.skill3Pressed) {
        const s3 = SKILLS_DATA.giap_nham;
        if (canActivateAbility(cooldowns.getRemaining(s3.id), heroEnergy, s3.energyCost)) {
          heroEnergy -= s3.energyCost;
          cooldowns.start(s3.id, s3.cooldown * cdMult);
          activePose = 'skill_cast';
          activePoseTimer = 0.28;
          shieldHp = s3.shieldAmount + activeProfile.upgrades.vitality * 15;
          armorBuffTimer = s3.duration;
          vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 0.5, 2.8, 0.35, 0xf59e0b);
          audio.playDodge();
        }
      }

      if (inputSnap.ultPressed) {
        const ult = SKILLS_DATA.nui_lo;
        if (canActivateAbility(cooldowns.getRemaining(ult.id), heroEnergy, ult.energyCost)) {
          heroEnergy -= ult.energyCost;
          cooldowns.start(ult.id, ult.cooldown * cdMult);
          activePose = 'attack3';
          activePoseTimer = 0.48;
          invulnTimer = Math.max(invulnTimer, 0.6);
          audio.playLightningSkill(true);
          maybeShake(0.34);

          vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 0.9, ult.radius, 0.5, 0xf59e0b);
          for (let i = 0; i < ult.pillarCount; i += 1) {
            const ang = (i / ult.pillarCount) * Math.PI * 2;
            const r = ult.radius * 0.58;
            vfxPool.spawnRockPillar(
              lastKnownX + Math.cos(ang) * r,
              lastKnownY,
              lastKnownZ + Math.sin(ang) * r,
              0.9 + (i % 2) * 0.35,
              ult.duration
            );
          }

          const dmg = computeHeroDamage(ult.damage, activeProfile.level, powerRank);
          for (const enemy of enemyManager.getEnemies()) {
            if (!enemy.alive) continue;
            const dx = enemy.x - lastKnownX;
            const dz = enemy.z - lastKnownZ;
            const d = Math.hypot(dx, dz) || 1;
            if (d <= ult.radius) {
              dealDamageToEnemy(
                enemy,
                dmg,
                (dx / d) * ult.knockback,
                (dz / d) * ult.knockback,
                true
              );
            }
          }
          hitStopTimer = 0.06;
        }
      }
    } else {
      // Bộ chiêu của Dạ Yến (Móc Giật, Đá Xoay, Bẫy Cáp, Mạng Cáp Treo)
      if (inputSnap.skill1Pressed) {
        const s1 = SKILLS_DATA.moc_giat;
        if (canActivateAbility(cooldowns.getRemaining(s1.id), heroEnergy, s1.energyCost)) {
          heroEnergy -= s1.energyCost;
          cooldowns.start(s1.id, s1.cooldown * cdMult);
          activePose = 'skill_cast';
          activePoseTimer = 0.24;
          const target = getFacingOrLockedTarget(lastKnownX, lastKnownZ);
          if (target && Math.hypot(target.x - lastKnownX, target.z - lastKnownZ) <= s1.range) {
            vfxPool.spawnLightningBolt(
              lastKnownX,
              lastKnownY + 1.15,
              lastKnownZ,
              target.x,
              target.y + 1.0,
              target.z,
              0xfacc15,
              0.25
            );
            const dmg = computeHeroDamage(s1.damage, activeProfile.level, powerRank);
            if (target.archetype.kind === 'boss') {
              const dx = target.x - lastKnownX;
              const dz = target.z - lastKnownZ;
              const d = Math.hypot(dx, dz) || 1;
              playerController.triggerDashImpulse(dx / d, dz / d, 20, 0.22, true);
              dealDamageToEnemy(target, dmg, 0, 0, true);
            } else {
              const fwdX = Math.sin(playerController.getFacingYaw());
              const fwdZ = Math.cos(playerController.getFacingYaw());
              target.x = lastKnownX + fwdX * 2.2;
              target.z = lastKnownZ + fwdZ * 2.2;
              dealDamageToEnemy(target, dmg, 0, 0, true);
            }
            audio.playLightningSkill(false);
            maybeShake(0.14);
          } else {
            vfxPool.spawnLightningBolt(
              lastKnownX,
              lastKnownY + 1.15,
              lastKnownZ,
              lastKnownX + moveDirX * 8,
              lastKnownY + 1.15,
              lastKnownZ + moveDirZ * 8,
              0xfacc15,
              0.2
            );
            audio.playDodge();
          }
        }
      }

      if (inputSnap.skill2Pressed) {
        const s2 = SKILLS_DATA.da_xoay;
        if (canActivateAbility(cooldowns.getRemaining(s2.id), heroEnergy, s2.energyCost)) {
          heroEnergy -= s2.energyCost;
          cooldowns.start(s2.id, s2.cooldown * cdMult);
          activePose = 'attack3';
          activePoseTimer = 0.32;
          vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 0.6, s2.radius, 0.32, 0xfacc15);
          audio.playAttack(3);
          const dmg = computeHeroDamage(s2.damage, activeProfile.level, powerRank);
          for (const enemy of enemyManager.getEnemies()) {
            if (!enemy.alive) continue;
            const dx = enemy.x - lastKnownX;
            const dz = enemy.z - lastKnownZ;
            const d = Math.hypot(dx, dz) || 1;
            if (d <= s2.radius) {
              dealDamageToEnemy(enemy, dmg, (dx / d) * s2.knockback, (dz / d) * s2.knockback, true);
            }
          }
          maybeShake(0.15);
        }
      }

      if (inputSnap.skill3Pressed) {
        const s3 = SKILLS_DATA.bay_cap;
        if (canActivateAbility(cooldowns.getRemaining(s3.id), heroEnergy, s3.energyCost)) {
          heroEnergy -= s3.energyCost;
          cooldowns.start(s3.id, s3.cooldown * cdMult);
          activePose = 'skill_cast';
          activePoseTimer = 0.25;
          activeField = {
            x: lastKnownX,
            y: lastKnownY,
            z: lastKnownZ,
            remainingSec: s3.duration,
            tickTimer: 0.05
          };
          vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 0.7, s3.radius, 0.45, 0xfacc15);
          audio.playDodge();
        }
      }

      if (inputSnap.ultPressed) {
        const ult = SKILLS_DATA.mang_cap_treo;
        if (canActivateAbility(cooldowns.getRemaining(ult.id), heroEnergy, ult.energyCost)) {
          heroEnergy -= ult.energyCost;
          cooldowns.start(ult.id, ult.cooldown * cdMult);
          activePose = 'skill_cast';
          activePoseTimer = 0.38;
          invulnTimer = Math.max(invulnTimer, 0.55);
          vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 0.9, ult.radius, 0.5, 0xfacc15);
          audio.playLightningSkill(true);
          maybeShake(0.28);

          const dmg = computeHeroDamage(ult.damage, activeProfile.level, powerRank);
          for (const enemy of enemyManager.getEnemies()) {
            if (!enemy.alive) continue;
            const dx = enemy.x - lastKnownX;
            const dz = enemy.z - lastKnownZ;
            const d = Math.hypot(dx, dz) || 1;
            if (d <= ult.radius) {
              vfxPool.spawnLightningBolt(
                lastKnownX,
                lastKnownY + 1.2,
                lastKnownZ,
                enemy.x,
                enemy.y + 1.0,
                enemy.z,
                0xfacc15,
                0.34
              );
              enemyManager.applySlow(enemy, 0.25, 2.5);
              dealDamageToEnemy(enemy, dmg, (dx / d) * ult.knockback, (dz / d) * ult.knockback, true);
            }
          }
          hitStopTimer = 0.055;
        }
      }
    }

    // Đánh thường Combo 3 đòn (dùng chung Lôi Vũ & Thạch Giáp)
    if (inputSnap.attackPressed) {
      if (activePoseTimer > 0 && activePose?.startsWith('attack')) {
        queuedCombo = true;
      } else if (activePoseTimer <= 0) {
        const nextStep = comboWindowTimer > 0 && comboStep >= 1 && comboStep < 3 ? comboStep + 1 : 1;
        startComboAttack(nextStep, lastKnownX, lastKnownZ);
      }
    }

    if (activePoseTimer > 0) {
      activePoseTimer = Math.max(0, activePoseTimer - dt);
      if (activePoseTimer <= 0) {
        activePose = null;
        if (queuedCombo) {
          queuedCombo = false;
          const nextStep = comboStep >= 1 && comboStep < 3 ? comboStep + 1 : 1;
          startComboAttack(nextStep, lastKnownX, lastKnownZ);
        }
      }
    }
    if (comboWindowTimer > 0) {
      comboWindowTimer = Math.max(0, comboWindowTimer - dt);
      if (comboWindowTimer <= 0) comboStep = 0;
    }

    if (pendingHitTimer > 0) {
      pendingHitTimer -= dt;
      if (pendingHitTimer <= 0) {
        const stepData = activeHeroData.basicCombo[pendingHitStep - 1];
        if (stepData) {
          const hits = findTargetsInArc(
            lastKnownX,
            lastKnownZ,
            playerController.getFacingYaw(),
            stepData.range,
            stepData.arcDeg,
            enemyManager.getEnemies()
          );
          if (hits.length > 0) {
            heroEnergy = Math.min(activeHeroData.maxEnergy, heroEnergy + stepData.energyGain);
            const dmg = computeHeroDamage(stepData.damage, activeProfile.level, powerRank);
            for (const target of hits) {
              const dx = target.x - lastKnownX;
              const dz = target.z - lastKnownZ;
              const dLen = Math.hypot(dx, dz) || 1;
              dealDamageToEnemy(
                target,
                dmg,
                (dx / dLen) * stepData.knockback,
                (dz / dLen) * stepData.knockback,
                pendingHitStep === 3
              );
            }
            hitStopTimer = stepData.hitStop;
            maybeShake(pendingHitStep === 3 ? 0.18 : 0.07);
          }
          if (pendingHitStep === 3) {
            vfxPool.spawnRing(
              lastKnownX,
              lastKnownY,
              lastKnownZ,
              0.5,
              stepData.range,
              0.28,
              activeHeroId === 'thach_giap' ? 0xf59e0b : 0x7dd3fc
            );
          }
        }
      }
    }

    let overrideYaw: number | null = null;
    if (lockedTargetId) {
      const locked = enemyManager.getEnemies().find((e) => e.id === lockedTargetId && e.alive);
      if (locked && Math.hypot(locked.x - lastKnownX, locked.z - lastKnownZ) <= 22) {
        overrideYaw = Math.atan2(locked.x - lastKnownX, locked.z - lastKnownZ);
      } else {
        lockedTargetId = null;
      }
    }

    const combatPoseToRender: HeroMotionState | null =
      isChargingSuperJump ? 'charge_jump' : activePose;

    const playerOut = playerController.step(dt, {
      moveX: inputSnap.moveX,
      moveZ: inputSnap.moveZ,
      magnitude: inputSnap.magnitude,
      jumpPressed: effectiveJumpPressed,
      cameraYaw: tpCamera.getYaw(),
      overrideFacingYaw: overrideYaw,
      lockNormalMovement:
        isChargingSuperJump || (activePoseTimer > 0 && activePose !== 'air_dash'),
      activeCombatPose: combatPoseToRender
    });

    lastKnownX = playerOut.feetX;
    lastKnownY = playerOut.feetY;
    lastKnownZ = playerOut.feetZ;

    // Tải & giải phóng các chunk thế giới mở xung quanh người chơi
    chunkManager.update(lastKnownX, lastKnownZ, false);

    // Cập nhật vật phẩm ẩn, điểm dịch chuyển & 2 sự kiện ngẫu nhiên trong Rừng
    const forestEvt = forestFeatures.update(
      dt,
      lastKnownX,
      lastKnownZ,
      questCtrl.getPhase() === 'combat_waves'
    );
    if (forestEvt.collectedItem) {
      const nextXp = activeProfile.xp + 40;
      activeProfile = {
        ...activeProfile,
        xp: nextXp,
        level: computeLevelFromXp(nextXp).level
      };
      saveState = {
        ...saveState,
        player: {
          ...saveState.player,
          upgradeShards: saveState.player.upgradeShards + 1
        },
        world: {
          ...saveState.world,
          collectedItems: [...saveState.world.collectedItems, forestEvt.collectedItem.id]
        }
      };
      effectiveStats = computeEffectiveHeroStats(activeHeroData, activeProfile);
      audio.playQuestComplete();
      combatHud.showToast(`Nhặt ${forestEvt.collectedItem.name} (+40 XP, +1 Mảnh)!`);
      persistSave(lastKnownX, lastKnownY, lastKnownZ);
    }
    if (forestEvt.unlockedFastTravel) {
      saveState = {
        ...saveState,
        world: {
          ...saveState.world,
          unlockedFastTravel: [...saveState.world.unlockedFastTravel, forestEvt.unlockedFastTravel.id]
        }
      };
      audio.playQuestComplete();
      combatHud.showToast(`Đã mở khóa Dịch chuyển: ${forestEvt.unlockedFastTravel.name}`);
      persistSave(lastKnownX, lastKnownY, lastKnownZ);
    }
    if (forestEvt.triggeredEvent) {
      const ev = forestEvt.triggeredEvent;
      combatHud.showToast(`Sự kiện: ${ev.name}!`);
      enemyManager.clearAll();
      let idx = 0;
      for (const sp of ev.enemies) {
        for (let c = 0; c < sp.count; c += 1) {
          const ang = (idx / 6) * Math.PI * 2;
          enemyManager.spawnEnemy(
            sp.type,
            ev.x + Math.cos(ang) * 8.5,
            ev.z + Math.sin(ang) * 8.5
          );
          idx += 1;
        }
      }
    }

    const activeForestEventId = forestFeatures.getActiveEventId();
    if (activeForestEventId !== null && enemyManager.getAliveCount() === 0) {
      const ev = WORLD_DATA.forestEvents.find((e) => e.id === activeForestEventId);
      forestFeatures.setActiveEvent(null);
      if (ev) {
        const nextXp = activeProfile.xp + ev.rewardXp;
        activeProfile = {
          ...activeProfile,
          xp: nextXp,
          level: computeLevelFromXp(nextXp).level
        };
        heroHp = effectiveStats.maxHp;
        saveState = {
          ...saveState,
          player: {
            ...saveState.player,
            upgradeShards: saveState.player.upgradeShards + ev.rewardShards
          },
          world: {
            ...saveState.world,
            completedEvents: [...saveState.world.completedEvents, ev.id]
          }
        };
        effectiveStats = computeEffectiveHeroStats(activeHeroData, activeProfile);
        audio.playQuestComplete();
        combatHud.showToast(`Hoàn thành ${ev.name}! (+${ev.rewardXp} XP, +${ev.rewardShards} Mảnh)`);
        persistSave(lastKnownX, lastKnownY, lastKnownZ);
      }
    }

    // Thạch Giáp đáp xuống sau Nhảy Siêu Cao -> phát chấn động
    if (playerOut.justLanded && pendingSuperSlam && activeHeroData.superJump) {
      pendingSuperSlam = false;
      const sj = activeHeroData.superJump;
      vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 0.7, sj.slamRadius, 0.42, 0xf59e0b);
      audio.playHit();
      maybeShake(0.24);
      const slamDmg = computeHeroDamage(sj.slamDamage, activeProfile.level, powerRank);
      for (const enemy of enemyManager.getEnemies()) {
        if (!enemy.alive) continue;
        const dx = enemy.x - lastKnownX;
        const dz = enemy.z - lastKnownZ;
        const d = Math.hypot(dx, dz) || 1;
        if (d <= sj.slamRadius) {
          dealDamageToEnemy(
            enemy,
            slamDmg,
            (dx / d) * sj.slamKnockback,
            (dz / d) * sj.slamKnockback,
            true
          );
        }
      }
    }

    // Cập nhật Tường Đá Thạch Giáp
    let barrierObstacle: StoneBarrierObstacle | null = null;
    if (activeWall) {
      activeWall.remainingSec -= dt;
      if (activeWall.remainingSec <= 0) {
        clearStoneWall();
      } else {
        barrierObstacle = { x: activeWall.x, z: activeWall.z, radius: activeWall.radius };
      }
    }

    if (dashStrikeTimer > 0) {
      dashStrikeTimer = Math.max(0, dashStrikeTimer - dt);
      const s1 = SKILLS_DATA.tia_chop_luot;
      const dmg = computeHeroDamage(s1.damage, activeProfile.level, powerRank);
      for (const enemy of enemyManager.getEnemies()) {
        if (!enemy.alive || dashHitIds.has(enemy.id)) continue;
        if (Math.hypot(enemy.x - lastKnownX, enemy.z - lastKnownZ) <= s1.hitRadius) {
          dashHitIds.add(enemy.id);
          dealDamageToEnemy(enemy, dmg, moveDirX * s1.knockback, moveDirZ * s1.knockback, true);
        }
      }
      vfxPool.spawnSparks(lastKnownX, lastKnownY + 1.0, lastKnownZ, 3, 4.0);
    }

    if (activeField) {
      const isCableTrap = activeHeroId === 'da_yen';
      const s3 = isCableTrap ? SKILLS_DATA.bay_cap : SKILLS_DATA.luoi_dien;
      activeField.remainingSec -= dt;
      activeField.tickTimer -= dt;
      if (activeField.tickTimer <= 0) {
        activeField.tickTimer = s3.tickInterval;
        vfxPool.spawnRing(
          activeField.x,
          activeField.y,
          activeField.z,
          0.9,
          s3.radius,
          0.48,
          isCableTrap ? 0xfacc15 : 0x38bdf8
        );
        const dmg = computeHeroDamage(s3.damagePerTick, activeProfile.level, powerRank);
        for (const enemy of enemyManager.getEnemies()) {
          if (!enemy.alive) continue;
          if (Math.hypot(enemy.x - activeField.x, enemy.z - activeField.z) <= s3.radius) {
            enemyManager.applySlow(enemy, s3.slowFactor, s3.tickInterval + 0.15);
            dealDamageToEnemy(enemy, dmg, 0, 0, true);
          }
        }
      }
      if (activeField.remainingSec <= 0) activeField = null;
    }

    if (activeStorm) {
      const ult = SKILLS_DATA.bao_set;
      activeStorm.remainingSec -= dt;
      activeStorm.strikeTimer -= dt;
      if (activeStorm.strikeTimer <= 0) {
        activeStorm.strikeTimer = ult.strikeInterval;
        const dmg = computeHeroDamage(ult.damagePerStrike, activeProfile.level, powerRank);
        const rx = lastKnownX + (Math.random() - 0.5) * ult.radius;
        const rz = lastKnownZ + (Math.random() - 0.5) * ult.radius;
        vfxPool.spawnLightningBolt(rx, lastKnownY + 11, rz, rx, lastKnownY + 0.2, rz, 0xfacc15, 0.26);
        vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 1.5, ult.radius, 0.35, 0x7dd3fc);
        audio.playLightningSkill(true);
        maybeShake(0.14);

        for (const enemy of enemyManager.getEnemies()) {
          if (!enemy.alive) continue;
          const dx = enemy.x - lastKnownX;
          const dz = enemy.z - lastKnownZ;
          const d = Math.hypot(dx, dz) || 1;
          if (d <= ult.radius) {
            dealDamageToEnemy(
              enemy,
              dmg,
              (dx / d) * ult.knockback,
              (dz / d) * ult.knockback,
              true
            );
          }
        }
      }
      if (activeStorm.remainingSec <= 0) activeStorm = null;
    }

    const objTarget = storyQuestMgr.getObjectiveTarget();
    const enemyEvents = enemyManager.update(
      dt,
      lastKnownX,
      lastKnownY,
      lastKnownZ,
      invulnTimer > 0,
      tpCamera.getYaw(),
      lockedTargetId,
      barrierObstacle,
      objTarget
    );

    if (enemyEvents.objectiveDamaged > 0 && objTarget && !playerDefeated) {
      const destroyed = storyQuestMgr.damageObjective(enemyEvents.objectiveDamaged);
      if (destroyed) {
        playerDefeated = true;
        controls.resetAll();
        enemyManager.clearAll();
        combatHud.showDefeatModal(
          `NV ${storyQuestMgr.getQuestIndex() + 1}`,
          'Mục tiêu bảo vệ đã bị phá hủy! Hãy thử lại nhiệm vụ.'
        );
      }
    }

    if (enemyEvents.playerDamaged > 0) {
      let incoming = enemyEvents.playerDamaged;
      if (armorBuffTimer > 0) {
        incoming = Math.max(1, Math.round(incoming * (1 - SKILLS_DATA.giap_nham.damageReduction)));
      }
      if (shieldHp > 0) {
        const absorbed = Math.min(shieldHp, incoming);
        shieldHp -= absorbed;
        incoming -= absorbed;
      }
      heroHp = Math.max(0, heroHp - incoming);
      invulnTimer = 0.35;
      combatHud.spawnDamageNumber(lastKnownX, lastKnownY, lastKnownZ, enemyEvents.playerDamaged, 'hurt');
      audio.playPlayerHurt();
      maybeShake(0.2);

      if (heroHp <= 0) {
        playerDefeated = true;
        controls.resetAll();
        const cpLabel =
          storyQuestMgr.getQuestIndex() === 4
            ? `Giai đoạn ${bossPhaseCheckpoint}`
            : storyQuestMgr.getQuestIndex() === 0
              ? `Đợt ${questCtrl.getCurrentWave()}`
              : `NV ${storyQuestMgr.getQuestIndex() + 1}`;
        combatHud.showDefeatModal(cpLabel);
      }
    }

    if (enemyEvents.bossEnteredPhase2) {
      bossPhaseCheckpoint = 2;
      const bossName =
        activeHeroId === 'thach_giap'
          ? 'Cự Thú Băng Nham'
          : activeHeroId === 'da_yen'
            ? 'Ưng Cơ Giới Hư Không'
            : 'Lôi Quái Hư Không';
      combatHud.showToast(`${bossName} bước vào Giai đoạn 2!`);
      const sq = storyQuestMgr.getCurrentQuest();
      if (sq?.bossSpawn) {
        const helperType = activeHeroId === 'thach_giap' ? 'forest_ambusher' : 'melee_rusher';
        enemyManager.spawnEnemy(helperType, sq.bossSpawn.x + 5, sq.bossSpawn.z + 4);
        enemyManager.spawnEnemy(helperType, sq.bossSpawn.x - 5, sq.bossSpawn.z - 4);
      }
      persistSave(lastKnownX, lastKnownY, lastKnownZ);
    }

    if (enemyEvents.runnerEscaped && activeHeroId === 'loi_vu' && storyQuestMgr.getQuestIndex() === 2 && !playerDefeated) {
      playerDefeated = true;
      controls.resetAll();
      enemyManager.clearAll();
      combatHud.showDefeatModal('NV 3', 'Kẻ Cắp Lõi Điện đã chạy thoát vào rừng! Bấm Thử lại để đuổi bắt lại.');
    }

    const aliveEnemies = enemyManager.getAliveCount();
    const activeStoryQ = storyQuestMgr.getCurrentQuest();
    if (activeHeroId === 'loi_vu' && storyQuestMgr.getQuestIndex() === 0) {
      if (questCtrl.getPhase() === 'go_plaza' && questCtrl.isPlayerArrivedAtPlaza(lastKnownX, lastKnownZ)) {
        spawnWave(questCtrl.startWaves());
        persistSave(lastKnownX, lastKnownY, lastKnownZ);
      } else if (questCtrl.getPhase() === 'combat_waves' && aliveEnemies === 0) {
        const next = questCtrl.advanceNextWave();
        if (!next.finishedAllWaves) {
          heroHp = Math.min(effectiveStats.maxHp, heroHp + Math.round(effectiveStats.maxHp * 0.25));
          spawnWave(next.spawns);
        }
        persistSave(lastKnownX, lastKnownY, lastKnownZ);
      }
    } else if (activeStoryQ && storyQuestMgr.isActiveQuestStarted() && !playerDefeated) {
      if (activeStoryQ.type === 'defense' || activeStoryQ.type === 'escort') {
        const defState = storyQuestMgr.tickDefenseOrEscort(dt, lastKnownX, lastKnownZ);
        if (defState.spawnWaveNow && objTarget) {
          const foeType: EnemyTypeId = activeHeroId === 'thach_giap' && activeStoryQ.type === 'escort' ? 'forest_ambusher' : 'melee_rusher';
          if (enemyManager.getAliveCount() <= 5) {
            enemyManager.spawnEnemy(foeType, objTarget.x + 8, objTarget.z + 5);
            enemyManager.spawnEnemy(foeType, objTarget.x - 8, objTarget.z - 5);
            enemyManager.spawnEnemy('ranged_caster', objTarget.x, objTarget.z - 10);
          }
        }
        if (defState.completed) {
          const reward = activeStoryQ.rewards;
          const nextXp = activeProfile.xp + reward.xp;
          activeProfile = { ...activeProfile, xp: nextXp, level: computeLevelFromXp(nextXp).level };
          saveState = {
            ...saveState,
            player: { ...saveState.player, upgradeShards: saveState.player.upgradeShards + reward.upgradeShards }
          };
          effectiveStats = computeEffectiveHeroStats(activeHeroData, activeProfile);
          enemyManager.clearAll();
          audio.playQuestComplete();
          storyQuestMgr.completeCurrentQuest();
          persistSave(lastKnownX, lastKnownY, lastKnownZ);
          combatHud.showVictoryModal(
            reward.xp,
            reward.upgradeShards,
            `Hoàn thành NV ${activeStoryQ.order}/5!`,
            `Hoàn thành: ${activeStoryQ.title}`
          );
        }
      } else if (activeStoryQ.type === 'chase' && aliveEnemies === 0) {
        const reward = activeStoryQ.rewards;
        const nextXp = activeProfile.xp + reward.xp;
        activeProfile = { ...activeProfile, xp: nextXp, level: computeLevelFromXp(nextXp).level };
        saveState = {
          ...saveState,
          player: { ...saveState.player, upgradeShards: saveState.player.upgradeShards + reward.upgradeShards }
        };
        effectiveStats = computeEffectiveHeroStats(activeHeroData, activeProfile);
        audio.playQuestComplete();
        storyQuestMgr.completeCurrentQuest();
        persistSave(lastKnownX, lastKnownY, lastKnownZ);
        combatHud.showVictoryModal(
          reward.xp,
          reward.upgradeShards,
          'Đã mở NV 4/5: Lưới Sáng Rừng Sâu!',
          'Hoàn thành NV 3/5: Truy Đuổi Kẻ Đánh Cắp!'
        );
      } else if (activeStoryQ.type === 'boss' && aliveEnemies === 0) {
        const reward = activeStoryQ.rewards;
        const nextXp = activeProfile.xp + reward.xp;
        activeProfile = { ...activeProfile, xp: nextXp, level: computeLevelFromXp(nextXp).level };
        saveState = {
          ...saveState,
          player: { ...saveState.player, upgradeShards: saveState.player.upgradeShards + reward.upgradeShards }
        };
        effectiveStats = computeEffectiveHeroStats(activeHeroData, activeProfile);
        bossPhaseCheckpoint = 1;
        audio.playQuestComplete();
        storyQuestMgr.completeCurrentQuest();
        persistSave(lastKnownX, lastKnownY, lastKnownZ);
        combatHud.showVictoryModal(
          reward.xp,
          reward.upgradeShards,
          `Hoàn thành chuỗi 5 nhiệm vụ ${activeHeroData.name}!`,
          `Hạ gục Trùm: ${activeStoryQ.title}!`
        );
      }
    }

    const runner = enemyManager.getEnemies().find((e) => e.alive && e.type === 'thief_runner');
    const storyPrompt = storyQuestMgr.update(
      dt,
      lastKnownX,
      lastKnownZ,
      runner ? { x: runner.x, z: runner.z } : null
    );
    const nv1Prompt = questCtrl.update(dt, lastKnownX, lastKnownZ, aliveEnemies);
    const questPrompt =
      activeHeroId === 'loi_vu' && storyQuestMgr.getQuestIndex() === 0
        ? { ...nv1Prompt, markerX: FIRST_RIFT_QUEST.rift.x, markerZ: FIRST_RIFT_QUEST.rift.z }
        : storyPrompt;

    const dayInfo = dayNight.update(dt, scene, fog, hemiLight, sunLight);
    const regionName = getRegionNameAt(lastKnownX, lastKnownZ);
    heroBase.update(dt);
    combatHud.setBaseButtonVisible(heroBase.isPlayerNear(lastKnownX, lastKnownZ));
    combatHud.updateBossBar(enemyManager.getActiveBossSnapshot());
    worldMapUi.updateMinimap(
      lastKnownX,
      lastKnownZ,
      playerOut.facingYaw,
      regionName,
      dayInfo.clockLabel,
      enemyManager.getEnemies(),
      saveState.world.collectedItems,
      { x: questPrompt.markerX, z: questPrompt.markerZ }
    );

    heroAvatar.root.position.set(lastKnownX, lastKnownY, lastKnownZ);
    heroAvatar.update({
      dt,
      state: playerOut.motionState,
      horizontalSpeed: playerOut.horizontalSpeed,
      verticalVelocity: playerOut.verticalVelocity,
      facingYaw: playerOut.facingYaw,
      justLanded: playerOut.justLanded,
      groundShadowY: playerOut.groundShadowY,
      invulnerable: invulnTimer > 0,
      armorShieldActive: shieldHp > 0 && armorBuffTimer > 0
    });

    vfxPool.update(dt);

    if (sunLight.castShadow) {
      sunLight.position.set(lastKnownX + 26, lastKnownY + 44, lastKnownZ + 22);
      sunLight.target.position.set(lastKnownX, lastKnownY, lastKnownZ);
      sunLight.target.updateMatrixWorld();
    }

    tpCamera.update(
      dt,
      lastKnownX,
      lastKnownY,
      lastKnownZ,
      physicsWorld,
      playerController.collider,
      playerController.body
    );

    combatHud.updateHeroBars(
      activeHeroData.name,
      heroHp,
      effectiveStats.maxHp,
      shieldHp,
      heroEnergy,
      activeHeroData.maxEnergy,
      activeProfile.xp
    );
    combatHud.updateQuestTracker(
      questPrompt.objectiveText,
      questPrompt.subText,
      questPrompt.actionButtonLabel
    );
    combatHud.updateDamageNumbers(dt, tpCamera.camera, window.innerWidth, window.innerHeight);

    const isAirborne = !playerOut.grounded;
    if (activeHeroId === 'loi_vu') {
      controls.updateButtonsUi(
        {
          dodge: isAirborne
            ? {
                cooldownLeft: cooldowns.getRemaining('air_dash'),
                totalCooldown: HEROES_DATA.loi_vu.airDash!.cooldown,
                enoughEnergy:
                  playerOut.canAirDash && heroEnergy >= HEROES_DATA.loi_vu.airDash!.energyCost
              }
            : {
                cooldownLeft: cooldowns.getRemaining('dodge'),
                totalCooldown: activeHeroData.dodge.cooldown,
                enoughEnergy: true
              },
          skill1: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.tia_chop_luot.id),
            totalCooldown: SKILLS_DATA.tia_chop_luot.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.tia_chop_luot.energyCost
          },
          skill2: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.xich_set.id),
            totalCooldown: SKILLS_DATA.xich_set.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.xich_set.energyCost
          },
          skill3: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.luoi_dien.id),
            totalCooldown: SKILLS_DATA.luoi_dien.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.luoi_dien.energyCost
          },
          ult: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.bao_set.id),
            totalCooldown: SKILLS_DATA.bao_set.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.bao_set.energyCost
          }
        },
        isAirborne,
        lockedTargetId !== null,
        true
      );
    } else if (activeHeroId === 'thach_giap') {
      controls.updateButtonsUi(
        {
          dodge: {
            cooldownLeft: cooldowns.getRemaining('dodge'),
            totalCooldown: activeHeroData.dodge.cooldown,
            enoughEnergy: true
          },
          skill1: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.cu_dam_dia_chan.id),
            totalCooldown: SKILLS_DATA.cu_dam_dia_chan.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.cu_dam_dia_chan.energyCost
          },
          skill2: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.tuong_da.id),
            totalCooldown: SKILLS_DATA.tuong_da.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.tuong_da.energyCost
          },
          skill3: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.giap_nham.id),
            totalCooldown: SKILLS_DATA.giap_nham.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.giap_nham.energyCost,
            activeHighlight: shieldHp > 0 && armorBuffTimer > 0
          },
          ult: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.nui_lo.id),
            totalCooldown: SKILLS_DATA.nui_lo.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.nui_lo.energyCost
          }
        },
        isAirborne,
        lockedTargetId !== null,
        false
      );
    } else {
      const gCfg = HEROES_DATA.da_yen.grapple!;
      controls.updateButtonsUi(
        {
          dodge: isAirborne
            ? {
                cooldownLeft: cooldowns.getRemaining('grapple'),
                totalCooldown: gCfg.cooldown,
                enoughEnergy: heroEnergy >= gCfg.energyCost
              }
            : {
                cooldownLeft: cooldowns.getRemaining('dodge'),
                totalCooldown: activeHeroData.dodge.cooldown,
                enoughEnergy: true
              },
          skill1: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.moc_giat.id),
            totalCooldown: SKILLS_DATA.moc_giat.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.moc_giat.energyCost
          },
          skill2: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.da_xoay.id),
            totalCooldown: SKILLS_DATA.da_xoay.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.da_xoay.energyCost
          },
          skill3: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.bay_cap.id),
            totalCooldown: SKILLS_DATA.bay_cap.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.bay_cap.energyCost
          },
          ult: {
            cooldownLeft: cooldowns.getRemaining(SKILLS_DATA.mang_cap_treo.id),
            totalCooldown: SKILLS_DATA.mang_cap_treo.cooldown,
            enoughEnergy: heroEnergy >= SKILLS_DATA.mang_cap_treo.energyCost
          }
        },
        isAirborne,
        lockedTargetId !== null,
        true,
        'Móc Đu'
      );
    }

    autosaveTimer += dt;
    if (autosaveTimer >= 5.0) {
      autosaveTimer = 0;
      persistSave(lastKnownX, lastKnownY, lastKnownZ);
    }

    renderer.info.reset();
    renderer.render(scene, tpCamera.camera);

    const shouldRefreshHud = perfStats.recordFrame(
      rawDt,
      renderer.info.render.calls,
      renderer.info.render.triangles
    );
    if (shouldRefreshHud) {
      const snap = perfStats.getSnapshot();
      const cStats = chunkManager.getStats();
      debugHud.updateMetrics(snap, activeDpr, cStats.loadedCount, renderer.info.memory.geometries);
      const downgraded = qualityMonitor.evaluate(0.25, snap.fps, qualityTier);
      if (downgraded !== null) {
        applyQualityPreset(downgraded, true);
      }
    }
  };

  requestAnimationFrame(tick);
}
