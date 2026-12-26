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
import { buildCityDistrict, type BuiltCityDistrict } from '../world/city-district';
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
import { EnemyManager, type ActiveEnemy } from '../enemies/enemy-manager';
import { FirstRiftQuestController } from '../quests/first-rift-quest';
import { FIRST_RIFT_QUEST, LOI_VU_DATA, SKILLS_DATA } from '../data/game-data';
import {
  computeLevelFromXp,
  exportSaveJson,
  loadSaveData,
  parseAndValidateSaveJson,
  resetProgressKeepingSettings,
  writeSaveData,
  type KheNutSaveData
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

/**
 * Bộ máy chạy Giai đoạn 3:
 * Lôi Vũ (combo 3 đòn, 3 skill, Bão Sét, lướt trên không, né, khóa mục tiêu),
 * 2 loại quái (tối đa 8 con), nhiệm vụ "Khe Nứt Đầu Tiên" và hệ thống Lưu/Tải game.
 */
export async function mountStage3Game(root: HTMLElement): Promise<void> {
  root.innerHTML = `
    <div class="game-stage" id="game-stage">
      <div class="canvas-holder" id="canvas-holder"></div>
      <div class="ui-safe-layer" id="ui-safe-layer">
        <div class="stage-banner" id="stage-banner">KHE NỨT • Giai đoạn 3 (Lôi Vũ)</div>
      </div>
      <div class="loading-overlay" id="loading-overlay">
        <div class="loading-title">Đang tải Tân Cảng & Lôi Vũ...</div>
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
    throw new Error('Thiếu cấu trúc khung giao diện Giai đoạn 3.');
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
      'WebAssembly đang bị chặn (thường do bật Chế độ Phong tỏa / Lockdown Mode trên iPhone). Hãy tắt Lockdown Mode cho trang này rồi tải lại.';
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

  const heroAvatar = new HeroAvatar();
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

  const playerController = new PlayerController(
    RAPIER,
    physicsWorld,
    saveState.player.x,
    saveState.player.y,
    saveState.player.z
  );
  const tpCamera = new ThirdPersonCamera(RAPIER, window.innerWidth / Math.max(1, window.innerHeight));
  const audio = new GameAudio();
  audio.setEnabled(saveState.settings.soundEnabled);

  // Nếu tải lại trang giữa chừng lúc đang ở đợt quái, sinh lại đúng đợt quái hiện tại
  if (questCtrl.getPhase() === 'combat_waves') {
    const spawns = questCtrl.buildWaveSpawns(questCtrl.getCurrentWave());
    for (const sp of spawns) {
      enemyManager.spawnEnemy(sp.type, sp.x, sp.z);
    }
  }

  let heroHp = LOI_VU_DATA.maxHp;
  let heroEnergy = LOI_VU_DATA.maxEnergy;
  let heroXp = saveState.player.xp;
  let heroShards = saveState.player.upgradeShards;
  let heroLevel = computeLevelFromXp(heroXp).level;
  let playerDefeated = false;

  const cooldowns = new CooldownTracker();
  let lockedTargetId: string | null = null;
  let invulnTimer = 0;
  let hitStopTimer = 0;

  // Trạng thái combo & hành động đang diễn ra
  let comboStep = 0; // 0 = không đánh, 1..3 = bước combo
  let comboWindowTimer = 0;
  let activePose: HeroMotionState | null = null;
  let activePoseTimer = 0;
  let pendingHitTimer = 0;
  let pendingHitStep = 0;
  let queuedCombo = false;

  // Tia Chớp Lướt
  let dashStrikeTimer = 0;
  const dashHitIds = new Set<string>();

  // Lưới Điện & Bão Sét đang tồn tại trên sân
  let activeField: ActiveElectricField | null = null;
  let activeStorm: ActiveStormState | null = null;

  // Hội thoại NPC
  let dialogueIdx = 0;

  const persistSave = (px?: number, py?: number, pz?: number): void => {
    const lvlInfo = computeLevelFromXp(heroXp);
    heroLevel = lvlInfo.level;
    saveState = {
      ...saveState,
      settings: {
        ...saveState.settings,
        qualityTier
      },
      player: {
        heroId: 'loi_vu',
        xp: heroXp,
        level: heroLevel,
        upgradeShards: heroShards,
        x: px ?? saveState.player.x,
        y: py ?? saveState.player.y,
        z: pz ?? saveState.player.z
      },
      quest: {
        questId: 'khe_nut_dau_tien',
        phase: questCtrl.getPhase(),
        currentWave: questCtrl.getCurrentWave()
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

    debugHud.updateQualityTier(nextTier, autoDowngraded);
    persistSave();
  };

  const debugHud = new DebugHud(uiLayer, {
    onCycleQuality: () => {
      qualityMonitor.setAutoEnabled(false);
      applyQualityPreset(nextQualityTier(qualityTier), false);
    }
  });
  debugHud.updateQualityTier(qualityTier, false);

  const spawnWave = (spawns: Array<{ readonly type: 'melee_rusher' | 'ranged_caster'; readonly x: number; readonly z: number }>): void => {
    enemyManager.clearAll();
    for (const sp of spawns) {
      enemyManager.spawnEnemy(sp.type, sp.x, sp.z);
    }
  };

  const combatHud = new CombatHud(uiLayer, {
    onQuestAction: () => {
      audio.unlock();
      if (questCtrl.getPhase() === 'talk_npc') {
        dialogueIdx = 0;
        const line = FIRST_RIFT_QUEST.npc.dialogue[0] ?? '';
        combatHud.showDialogue(
          FIRST_RIFT_QUEST.npc.name,
          line,
          FIRST_RIFT_QUEST.npc.dialogue.length <= 1
        );
      } else if (questCtrl.getPhase() === 'close_rift') {
        questCtrl.completeQuest();
        heroXp += FIRST_RIFT_QUEST.rewards.xp;
        heroShards += FIRST_RIFT_QUEST.rewards.upgradeShards;
        audio.playQuestComplete();
        vfxPool.spawnRing(
          FIRST_RIFT_QUEST.rift.x,
          0.2,
          FIRST_RIFT_QUEST.rift.z,
          0.8,
          9.0,
          0.6,
          0xfacc15
        );
        persistSave();
        combatHud.showVictoryModal(
          FIRST_RIFT_QUEST.rewards.xp,
          FIRST_RIFT_QUEST.rewards.upgradeShards,
          FIRST_RIFT_QUEST.rewards.title
        );
      }
    },
    onAdvanceDialogue: () => {
      audio.unlock();
      dialogueIdx += 1;
      const lines = FIRST_RIFT_QUEST.npc.dialogue;
      if (dialogueIdx < lines.length) {
        combatHud.showDialogue(
          FIRST_RIFT_QUEST.npc.name,
          lines[dialogueIdx] ?? '',
          dialogueIdx === lines.length - 1
        );
      } else {
        combatHud.hideDialogue();
        questCtrl.advanceToGoPlaza();
        persistSave();
      }
    },
    onRetryWave: () => {
      audio.unlock();
      combatHud.hideOutcomeModal();
      playerDefeated = false;
      heroHp = LOI_VU_DATA.maxHp;
      heroEnergy = LOI_VU_DATA.maxEnergy;
      cooldowns.clearAll();
      activeField = null;
      activeStorm = null;
      playerController.teleport(0, 0.2, -4);
      const spawns = questCtrl.buildWaveSpawns(questCtrl.getCurrentWave());
      spawnWave(spawns);
      persistSave(0, 0.2, -4);
    },
    onRestartQuest: () => {
      audio.unlock();
      enemyManager.clearAll();
      activeField = null;
      activeStorm = null;
      lockedTargetId = null;
      heroHp = LOI_VU_DATA.maxHp;
      heroEnergy = LOI_VU_DATA.maxEnergy;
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
      persistSave();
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
      heroXp = saveState.player.xp;
      heroShards = saveState.player.upgradeShards;
      heroLevel = computeLevelFromXp(heroXp).level;
      heroHp = LOI_VU_DATA.maxHp;
      heroEnergy = LOI_VU_DATA.maxEnergy;
      playerDefeated = false;
      activeField = null;
      activeStorm = null;
      lockedTargetId = null;

      audio.setEnabled(saveState.settings.soundEnabled);
      applyQualityPreset(saveState.settings.qualityTier, false);
      combatHud.syncSettings(saveState);
      combatHud.hideOutcomeModal();
      combatHud.hideDialogue();

      questCtrl.setState(saveState.quest.phase, saveState.quest.currentWave);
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
      heroXp = 0;
      heroShards = 0;
      heroLevel = 1;
      heroHp = LOI_VU_DATA.maxHp;
      heroEnergy = LOI_VU_DATA.maxEnergy;
      playerDefeated = false;
      activeField = null;
      activeStorm = null;
      lockedTargetId = null;
      enemyManager.clearAll();
      questCtrl.restartQuest();
      playerController.teleport(0, 0.2, 22);
    }
  });
  combatHud.syncSettings(saveState);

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
      vfxPool.spawnSparks(enemy.x, enemy.y + 1.0, enemy.z, isSkill ? 10 : 6, 6.5);
      audio.playHit();
      if (res.killed) {
        heroXp += enemy.archetype.xpReward;
        if (lockedTargetId === enemy.id) {
          lockedTargetId = null;
        }
      }
    }
  };

  const startComboAttack = (stepIndex: number, px: number, pz: number): void => {
    const stepData = LOI_VU_DATA.basicCombo[stepIndex - 1];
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

    // Nếu đang mở hộp thoại hoặc bị hạ gục thì vẫn render cảnh nhưng tạm dừng hành động
    if (combatHud.isModalOpen() || playerDefeated) {
      controls.consumeSnapshot();
      renderer.info.reset();
      renderer.render(scene, tpCamera.camera);
      return;
    }

    // Khựng hình nhẹ (Hit-stop) khi tung đòn mạnh
    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - dt);
      renderer.info.reset();
      renderer.render(scene, tpCamera.camera);
      return;
    }

    cooldowns.tick(dt);
    invulnTimer = Math.max(0, invulnTimer - dt);
    heroEnergy = Math.min(LOI_VU_DATA.maxEnergy, heroEnergy + LOI_VU_DATA.energyRegenPerSec * dt);

    const inputSnap = controls.consumeSnapshot();
    tpCamera.applyLookDelta(inputSnap.lookDeltaYaw, inputSnap.lookDeltaPitch);

    // Xử lý Khóa mục tiêu (Toggle)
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

    // Xác định hướng lướt từ cần gạt (nếu có) hoặc hướng mặt nhân vật
    let moveDirX = Math.sin(playerController.getFacingYaw());
    let moveDirZ = Math.cos(playerController.getFacingYaw());
    if (inputSnap.magnitude >= 0.15) {
      const wd = computeWorldMoveDirection(inputSnap.moveX, inputSnap.moveZ, tpCamera.getYaw());
      moveDirX = wd.dirX;
      moveDirZ = wd.dirZ;
    }

    // 1. Né (mặt đất) hoặc Lướt trên không (khi đang ở trên không)
    if (inputSnap.dodgePressed) {
      if (!playerController.isGrounded() && playerController.canAirDash()) {
        const airCfg = LOI_VU_DATA.airDash;
        if (canActivateAbility(cooldowns.getRemaining('air_dash'), heroEnergy, airCfg.energyCost)) {
          heroEnergy -= airCfg.energyCost;
          cooldowns.start('air_dash', airCfg.cooldown);
          playerController.consumeAirDash();
          playerController.triggerDashImpulse(moveDirX, moveDirZ, airCfg.speed, airCfg.duration, true);
          activePose = 'air_dash';
          activePoseTimer = airCfg.duration;
          invulnTimer = Math.max(invulnTimer, airCfg.duration);
          vfxPool.spawnSparks(lastKnownX, lastKnownY + 1.0, lastKnownZ, 12, 7.5);
          audio.playDodge();
        }
      } else if (playerController.isGrounded()) {
        const dodgeCfg = LOI_VU_DATA.dodge;
        if (canActivateAbility(cooldowns.getRemaining('dodge'), heroEnergy, dodgeCfg.energyCost)) {
          cooldowns.start('dodge', dodgeCfg.cooldown);
          playerController.triggerDashImpulse(moveDirX, moveDirZ, dodgeCfg.speed, dodgeCfg.duration, false);
          activePose = 'dodge';
          activePoseTimer = dodgeCfg.duration;
          invulnTimer = Math.max(invulnTimer, dodgeCfg.invulnDuration);
          pendingHitTimer = 0; // Hủy đòn đánh dở để né tức thì
          vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 0.35, 1.8, 0.22, 0x38bdf8);
          audio.playDodge();
        }
      }
    }

    // 2. Skill 1: Tia Chớp Lướt
    if (inputSnap.skill1Pressed) {
      const s1 = SKILLS_DATA.tia_chop_luot;
      if (canActivateAbility(cooldowns.getRemaining(s1.id), heroEnergy, s1.energyCost)) {
        heroEnergy -= s1.energyCost;
        cooldowns.start(s1.id, s1.cooldown);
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

    // 3. Skill 2: Xích Sét
    if (inputSnap.skill2Pressed) {
      const s2 = SKILLS_DATA.xich_set;
      if (canActivateAbility(cooldowns.getRemaining(s2.id), heroEnergy, s2.energyCost)) {
        heroEnergy -= s2.energyCost;
        cooldowns.start(s2.id, s2.cooldown);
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
        let dmg = computeHeroDamage(s2.damage, heroLevel);

        if (chain.length === 0) {
          vfxPool.spawnLightningBolt(
            prevX,
            prevY,
            prevZ,
            prevX + moveDirX * 7,
            prevY,
            prevZ + moveDirZ * 7
          );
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

    // 4. Skill 3: Lưới Điện
    if (inputSnap.skill3Pressed) {
      const s3 = SKILLS_DATA.luoi_dien;
      if (canActivateAbility(cooldowns.getRemaining(s3.id), heroEnergy, s3.energyCost)) {
        heroEnergy -= s3.energyCost;
        cooldowns.start(s3.id, s3.cooldown);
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

    // 5. Tuyệt chiêu: Bão Sét
    if (inputSnap.ultPressed) {
      const ult = SKILLS_DATA.bao_set;
      if (canActivateAbility(cooldowns.getRemaining(ult.id), heroEnergy, ult.energyCost)) {
        heroEnergy -= ult.energyCost;
        cooldowns.start(ult.id, ult.cooldown);
        activePose = 'skill_cast';
        activePoseTimer = 0.36;
        invulnTimer = Math.max(invulnTimer, 0.55);
        activeStorm = {
          remainingSec: ult.duration,
          strikeTimer: 0.05
        };
        vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 1.0, ult.radius, 0.55, 0xfacc15);
        audio.playLightningSkill(true);
        maybeShake(0.28);
      }
    }

    // 6. Đánh thường Combo 3 đòn
    if (inputSnap.attackPressed) {
      if (activePoseTimer > 0 && activePose?.startsWith('attack')) {
        queuedCombo = true;
      } else if (activePoseTimer <= 0) {
        const nextStep = comboWindowTimer > 0 && comboStep >= 1 && comboStep < 3 ? comboStep + 1 : 1;
        startComboAttack(nextStep, lastKnownX, lastKnownZ);
      }
    }

    // Cập nhật bộ đếm diễn hoạt & kích hoạt hit đúng khung hình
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
      if (comboWindowTimer <= 0) {
        comboStep = 0;
      }
    }

    if (pendingHitTimer > 0) {
      pendingHitTimer -= dt;
      if (pendingHitTimer <= 0) {
        const stepData = LOI_VU_DATA.basicCombo[pendingHitStep - 1];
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
            heroEnergy = Math.min(LOI_VU_DATA.maxEnergy, heroEnergy + stepData.energyGain);
            const dmg = computeHeroDamage(stepData.damage, heroLevel);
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
            maybeShake(pendingHitStep === 3 ? 0.16 : 0.06);
          }
          if (pendingHitStep === 3) {
            vfxPool.spawnRing(lastKnownX, lastKnownY, lastKnownZ, 0.5, 3.6, 0.28, 0x7dd3fc);
          }
        }
      }
    }

    // Hướng mặt khi đang khóa mục tiêu
    let overrideYaw: number | null = null;
    if (lockedTargetId) {
      const locked = enemyManager.getEnemies().find((e) => e.id === lockedTargetId && e.alive);
      if (locked && Math.hypot(locked.x - lastKnownX, locked.z - lastKnownZ) <= 22) {
        overrideYaw = Math.atan2(locked.x - lastKnownX, locked.z - lastKnownZ);
      } else {
        lockedTargetId = null;
      }
    }

    const playerOut = playerController.step(dt, {
      moveX: inputSnap.moveX,
      moveZ: inputSnap.moveZ,
      magnitude: inputSnap.magnitude,
      jumpPressed: inputSnap.jumpPressed,
      cameraYaw: tpCamera.getYaw(),
      overrideFacingYaw: overrideYaw,
      lockNormalMovement: activePoseTimer > 0 && activePose !== 'air_dash',
      activeCombatPose: activePose
    });

    lastKnownX = playerOut.feetX;
    lastKnownY = playerOut.feetY;
    lastKnownZ = playerOut.feetZ;

    // Va chạm xuyên mục tiêu trong lúc Tia Chớp Lướt
    if (dashStrikeTimer > 0) {
      dashStrikeTimer = Math.max(0, dashStrikeTimer - dt);
      const s1 = SKILLS_DATA.tia_chop_luot;
      const dmg = computeHeroDamage(s1.damage, heroLevel);
      for (const enemy of enemyManager.getEnemies()) {
        if (!enemy.alive || dashHitIds.has(enemy.id)) continue;
        if (Math.hypot(enemy.x - lastKnownX, enemy.z - lastKnownZ) <= s1.hitRadius) {
          dashHitIds.add(enemy.id);
          dealDamageToEnemy(enemy, dmg, moveDirX * s1.knockback, moveDirZ * s1.knockback, true);
        }
      }
      vfxPool.spawnSparks(lastKnownX, lastKnownY + 1.0, lastKnownZ, 3, 4.0);
    }

    // Hiệu ứng Lưới Điện định kỳ
    if (activeField) {
      const s3 = SKILLS_DATA.luoi_dien;
      activeField.remainingSec -= dt;
      activeField.tickTimer -= dt;
      if (activeField.tickTimer <= 0) {
        activeField.tickTimer = s3.tickInterval;
        vfxPool.spawnRing(activeField.x, activeField.y, activeField.z, 0.9, s3.radius, 0.48, 0x38bdf8);
        const dmg = computeHeroDamage(s3.damagePerTick, heroLevel);
        for (const enemy of enemyManager.getEnemies()) {
          if (!enemy.alive) continue;
          if (Math.hypot(enemy.x - activeField.x, enemy.z - activeField.z) <= s3.radius) {
            enemyManager.applySlow(enemy, s3.slowFactor, s3.tickInterval + 0.15);
            dealDamageToEnemy(enemy, dmg, 0, 0, true);
          }
        }
      }
      if (activeField.remainingSec <= 0) {
        activeField = null;
      }
    }

    // Hiệu ứng Tuyệt chiêu Bão Sét
    if (activeStorm) {
      const ult = SKILLS_DATA.bao_set;
      activeStorm.remainingSec -= dt;
      activeStorm.strikeTimer -= dt;
      if (activeStorm.strikeTimer <= 0) {
        activeStorm.strikeTimer = ult.strikeInterval;
        const dmg = computeHeroDamage(ult.damagePerStrike, heroLevel);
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
      if (activeStorm.remainingSec <= 0) {
        activeStorm = null;
      }
    }

    // Cập nhật Quái vật & Đạn bắn xa
    const enemyEvents = enemyManager.update(
      dt,
      lastKnownX,
      lastKnownY,
      lastKnownZ,
      invulnTimer > 0,
      tpCamera.getYaw(),
      lockedTargetId
    );

    if (enemyEvents.playerDamaged > 0) {
      heroHp = Math.max(0, heroHp - enemyEvents.playerDamaged);
      invulnTimer = 0.35;
      combatHud.spawnDamageNumber(lastKnownX, lastKnownY, lastKnownZ, enemyEvents.playerDamaged, 'hurt');
      audio.playPlayerHurt();
      maybeShake(0.2);

      if (heroHp <= 0) {
        playerDefeated = true;
        controls.resetAll();
        combatHud.showDefeatModal(questCtrl.getCurrentWave());
      }
    }

    // Tiến trình Nhiệm vụ "Khe Nứt Đầu Tiên"
    const aliveEnemies = enemyManager.getAliveCount();
    if (questCtrl.getPhase() === 'go_plaza' && questCtrl.isPlayerArrivedAtPlaza(lastKnownX, lastKnownZ)) {
      const spawns = questCtrl.startWaves();
      spawnWave(spawns);
      persistSave(lastKnownX, lastKnownY, lastKnownZ);
    } else if (questCtrl.getPhase() === 'combat_waves' && aliveEnemies === 0) {
      const next = questCtrl.advanceNextWave();
      if (!next.finishedAllWaves) {
        // Hồi nhẹ 25% máu sau mỗi đợt thắng
        heroHp = Math.min(LOI_VU_DATA.maxHp, heroHp + Math.round(LOI_VU_DATA.maxHp * 0.25));
        spawnWave(next.spawns);
      }
      persistSave(lastKnownX, lastKnownY, lastKnownZ);
    }

    const questPrompt = questCtrl.update(dt, lastKnownX, lastKnownZ, aliveEnemies);

    // Cập nhật nhân vật Lôi Vũ, Hiệu ứng điện, Số sát thương & Camera
    heroAvatar.root.position.set(lastKnownX, lastKnownY, lastKnownZ);
    heroAvatar.update({
      dt,
      state: playerOut.motionState,
      horizontalSpeed: playerOut.horizontalSpeed,
      verticalVelocity: playerOut.verticalVelocity,
      facingYaw: playerOut.facingYaw,
      justLanded: playerOut.justLanded,
      groundShadowY: playerOut.groundShadowY,
      invulnerable: invulnTimer > 0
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

    // Cập nhật HUD máu, năng lượng, hồi chiêu nút bấm & nhiệm vụ
    combatHud.updateHeroBars(
      heroHp,
      LOI_VU_DATA.maxHp,
      heroEnergy,
      LOI_VU_DATA.maxEnergy,
      heroXp
    );
    combatHud.updateQuestTracker(
      questPrompt.objectiveText,
      questPrompt.subText,
      questPrompt.actionButtonLabel
    );
    combatHud.updateDamageNumbers(dt, tpCamera.camera, window.innerWidth, window.innerHeight);

    const isAirborne = !playerOut.grounded;
    controls.updateButtonsUi(
      {
        dodge: isAirborne
          ? {
              cooldownLeft: cooldowns.getRemaining('air_dash'),
              totalCooldown: LOI_VU_DATA.airDash.cooldown,
              enoughEnergy:
                playerOut.canAirDash && heroEnergy >= LOI_VU_DATA.airDash.energyCost
            }
          : {
              cooldownLeft: cooldowns.getRemaining('dodge'),
              totalCooldown: LOI_VU_DATA.dodge.cooldown,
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
      lockedTargetId !== null
    );

    // Tự động lưu định kỳ mỗi 5 giây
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
      debugHud.updateMetrics(snap, activeDpr);
      const downgraded = qualityMonitor.evaluate(0.25, snap.fps, qualityTier);
      if (downgraded !== null) {
        applyQualityPreset(downgraded, true);
      }
    }
  };

  requestAnimationFrame(tick);
}
