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
import { buildCityDistrict, type BuiltCityDistrict } from '../world/city-district';
import { HeroAvatar } from '../player/hero-avatar';
import { PlayerController } from '../player/character-controller';
import { ThirdPersonCamera } from '../player/third-person-camera';
import { TouchAndDesktopControls } from '../ui/touch-controls';
import { DebugHud } from '../ui/debug-hud';

/**
 * Bộ máy chạy Giai đoạn 2: kết nối Three.js WebGL2, thế giới vật lý Rapier,
 * khu phố 200x200m, nhân vật + camera góc nhìn thứ 3, đa chạm iPhone và bảng Debug.
 */
export async function mountStage2Game(root: HTMLElement): Promise<void> {
  root.innerHTML = `
    <div class="game-stage" id="game-stage">
      <div class="canvas-holder" id="canvas-holder"></div>
      <div class="ui-safe-layer" id="ui-safe-layer">
        <div class="stage-banner" id="stage-banner">KHE NỨT • Khu phố Tân Cảng (GĐ 2)</div>
      </div>
      <div class="loading-overlay" id="loading-overlay">
        <div class="loading-title">Đang tải khu phố Tân Cảng...</div>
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
    throw new Error('Thiếu cấu trúc khung giao diện Giai đoạn 2.');
  }

  // Chặn cử chỉ phóng to 2 ngón (pinch-zoom) trên Safari iOS
  const preventGesture = (e: Event): void => e.preventDefault();
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });

  const updateOrientationOverlay = (): void => {
    const landscape = isLandscapeViewport(window.innerWidth, window.innerHeight);
    portraitOverlay.classList.toggle('is-visible', !landscape);
  };
  updateOrientationOverlay();

  // Kiểm tra tương thích WebGL2 & WebAssembly trước khi nạp Rapier
  if (!checkWebGL2Support(document)) {
    loadingSub.textContent =
      'Trình duyệt không hỗ trợ WebGL2. Vui lòng mở bằng Safari trên iOS 16 trở lên.';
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
    loadingSub.textContent =
      'Không khởi tạo được bộ vật lý Rapier WASM. Vui lòng kiểm tra Lockdown Mode hoặc tải lại trang.';
    return;
  }

  let qualityTier: QualityTier = pickInitialQualityTier(
    window.innerWidth,
    window.innerHeight,
    navigator.maxTouchPoints ?? 0
  );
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

  // Ánh sáng ban ngày stylized rõ khối mà cực nhẹ cho GPU di động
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
  const shadowExtent = 26;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.bias = -0.0008;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Khởi tạo thế giới vật lý Rapier & khu phố 200x200m
  const physicsWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const district: BuiltCityDistrict = buildCityDistrict(
    RAPIER,
    physicsWorld,
    QUALITY_PRESETS[qualityTier].shadows
  );
  scene.add(district.group);

  // Nhân vật & Bộ điều khiển vật lý + Camera góc nhìn thứ ba
  const heroAvatar = new HeroAvatar();
  heroAvatar.setCastShadow(QUALITY_PRESETS[qualityTier].shadows);
  scene.add(heroAvatar.root);
  scene.add(heroAvatar.blobShadow);

  const playerController = new PlayerController(RAPIER, physicsWorld, 0, 0.2, 8);
  const tpCamera = new ThirdPersonCamera(RAPIER, window.innerWidth / Math.max(1, window.innerHeight));

  // Điều khiển đa chạm & Bảng Debug
  const controls = new TouchAndDesktopControls(uiLayer, canvasHolder);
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
  };

  const debugHud = new DebugHud(uiLayer, {
    onCycleQuality: () => {
      // Khi người chơi chủ động bấm đổi mức đồ họa (ví dụ để đo FPS), tạm tắt tự hạ để giữ đúng mức chọn
      qualityMonitor.setAutoEnabled(false);
      applyQualityPreset(nextQualityTier(qualityTier), false);
    }
  });
  debugHud.updateQualityTier(qualityTier, false);

  // Ẩn màn hình tải ngay khi cảnh đã dựng xong
  loadingOverlay.classList.add('is-hidden');

  let paused = document.hidden;
  let contextLost = false;
  let lastTimestamp = performance.now();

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

  // Tự tạm dừng khi ẩn Safari / chuyển ứng dụng trên iPhone
  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    controls.resetAll();
    if (!paused) {
      lastTimestamp = performance.now();
      qualityMonitor.resetWarmup(1.5);
    }
  });

  // Khôi phục mượt nếu iOS thu hồi ngữ cảnh WebGL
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
    if (rawDt <= 0) {
      return;
    }
    const dt = Math.min(0.05, rawDt);

    const inputSnap = controls.consumeSnapshot();
    tpCamera.applyLookDelta(inputSnap.lookDeltaYaw, inputSnap.lookDeltaPitch);

    const playerOut = playerController.step(dt, {
      moveX: inputSnap.moveX,
      moveZ: inputSnap.moveZ,
      magnitude: inputSnap.magnitude,
      jumpPressed: inputSnap.jumpPressed,
      cameraYaw: tpCamera.getYaw()
    });

    heroAvatar.root.position.set(playerOut.feetX, playerOut.feetY, playerOut.feetZ);
    heroAvatar.update({
      dt,
      state: playerOut.motionState,
      horizontalSpeed: playerOut.horizontalSpeed,
      verticalVelocity: playerOut.verticalVelocity,
      facingYaw: playerOut.facingYaw,
      justLanded: playerOut.justLanded,
      groundShadowY: playerOut.groundShadowY
    });

    // Giữ hộp bóng đổ mặt trời bám quanh nhân vật nếu đang bật bóng đổ (Trung / Cao)
    if (sunLight.castShadow) {
      sunLight.position.set(playerOut.feetX + 26, playerOut.feetY + 44, playerOut.feetZ + 22);
      sunLight.target.position.set(playerOut.feetX, playerOut.feetY, playerOut.feetZ);
      sunLight.target.updateMatrixWorld();
    }

    tpCamera.update(
      dt,
      playerOut.feetX,
      playerOut.feetY,
      playerOut.feetZ,
      physicsWorld,
      playerController.collider,
      playerController.body
    );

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
