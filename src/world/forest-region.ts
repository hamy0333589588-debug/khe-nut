import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { WORLD_DATA, type ForestEventData } from '../data/game-data';
import { CHUNK_SIZE_METERS, chunkKey, type BuiltChunkHandle } from './chunk-manager';

export const FOREST_MIN_X = -150;
export const FOREST_MAX_X = 150;
export const FOREST_MIN_Z = -400;
export const FOREST_MAX_Z = -100;

function deterministicHash(ix: number, iz: number, salt: number): number {
  let n = ix * 374761393 + iz * 668265263 + salt * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

/**
 * Dựng 1 chunk 64x64m thuộc Rừng Ngọc Bích (300 x 300 m, nối liền cổng Bắc Thành phố tại z = -100).
 * Toàn bộ cây, đá, đường mòn, suối và đền cổ trong chunk đều gộp bằng InstancedMesh.
 */
export function buildForestChunk(
  cx: number,
  cz: number,
  rapier: typeof RAPIER,
  world: RAPIER.World,
  enableShadows: boolean
): BuiltChunkHandle | null {
  const minX = cx * CHUNK_SIZE_METERS;
  const maxX = minX + CHUNK_SIZE_METERS;
  const minZ = cz * CHUNK_SIZE_METERS;
  const maxZ = minZ + CHUNK_SIZE_METERS;

  // Chỉ sinh chunk nếu giao với vùng Rừng Ngọc Bích [-150, 150] x [-400, -100]
  if (maxX <= FOREST_MIN_X || minX >= FOREST_MAX_X || maxZ <= FOREST_MIN_Z || minZ >= FOREST_MAX_Z) {
    return null;
  }

  const clampedMinX = Math.max(FOREST_MIN_X, minX);
  const clampedMaxX = Math.min(FOREST_MAX_X, maxX);
  const clampedMinZ = Math.max(FOREST_MIN_Z, minZ);
  const clampedMaxZ = Math.min(FOREST_MAX_Z, maxZ);

  const width = clampedMaxX - clampedMinX;
  const depth = clampedMaxZ - clampedMinZ;
  if (width <= 0.5 || depth <= 0.5) return null;

  const centerX = (clampedMinX + clampedMaxX) * 0.5;
  const centerZ = (clampedMinZ + clampedMaxZ) * 0.5;

  const group = new THREE.Group();
  group.name = `ForestChunk_${cx}_${cz}`;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const colliders: RAPIER.Collider[] = [];

  const addBoxCollider = (x: number, y: number, z: number, hx: number, hy: number, hz: number): void => {
    const desc = rapier.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z);
    colliders.push(world.createCollider(desc));
  };

  // 1. Mặt cỏ rừng + Sàn vật lý dày 4m chống rơi xuyên đất
  const groundGeo = new THREE.PlaneGeometry(width, depth);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshLambertMaterial({ color: 0x166534 });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.set(centerX, 0.01, centerZ);
  groundMesh.receiveShadow = enableShadows;
  group.add(groundMesh);
  geometries.push(groundGeo);
  materials.push(groundMat);

  addBoxCollider(centerX, -2.0, centerZ, width * 0.5, 2.0, depth * 0.5);

  // Tường vô hình giữ người chơi trong ranh giới Rừng ở rìa Tây, Đông, Bắc
  if (clampedMinX <= FOREST_MIN_X + 0.1) {
    addBoxCollider(FOREST_MIN_X - 1, 8, centerZ, 1, 8, depth * 0.5);
  }
  if (clampedMaxX >= FOREST_MAX_X - 0.1) {
    addBoxCollider(FOREST_MAX_X + 1, 8, centerZ, 1, 8, depth * 0.5);
  }
  if (clampedMinZ <= FOREST_MIN_Z + 0.1) {
    addBoxCollider(centerX, 8, FOREST_MIN_Z - 1, width * 0.5, 8, 1);
  }

  // 2. Đường mòn đất nối từ cổng Bắc Thành phố (z = -100) tới Đền Rễ Cây (z = -300)
  if (clampedMinX <= 6 && clampedMaxX >= -6 && clampedMaxZ >= -312) {
    const trailStartZ = Math.max(-312, clampedMinZ);
    const trailEndZ = Math.min(-100, clampedMaxZ);
    const trailLen = trailEndZ - trailStartZ;
    if (trailLen > 0.5) {
      const trailGeo = new THREE.PlaneGeometry(11, trailLen);
      trailGeo.rotateX(-Math.PI / 2);
      const trailMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
      const trailMesh = new THREE.Mesh(trailGeo, trailMat);
      trailMesh.position.set(0, 0.03, (trailStartZ + trailEndZ) * 0.5);
      group.add(trailMesh);
      geometries.push(trailGeo);
      materials.push(trailMat);
    }
  }

  // 3. Dòng suối sáng (z in [-226, -214]) & Cầu gỗ cổ (x in [-8, 8])
  if (clampedMinZ <= -214 && clampedMaxZ >= -226) {
    const streamGeo = new THREE.PlaneGeometry(width, 12);
    streamGeo.rotateX(-Math.PI / 2);
    const streamMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.78 });
    const streamMesh = new THREE.Mesh(streamGeo, streamMat);
    streamMesh.position.set(centerX, 0.045, -220);
    group.add(streamMesh);
    geometries.push(streamGeo);
    materials.push(streamMat);

    if (clampedMinX <= 8 && clampedMaxX >= -8) {
      const bridgeGeo = new THREE.BoxGeometry(12, 0.35, 14.5);
      const bridgeMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
      const bridgeMesh = new THREE.Mesh(bridgeGeo, bridgeMat);
      bridgeMesh.position.set(0, 0.18, -220);
      group.add(bridgeMesh);
      geometries.push(bridgeGeo);
      materials.push(bridgeMat);
      addBoxCollider(0, 0.18, -220, 6, 0.18, 7.25);
    }
  }

  // 4. Địa danh 1: Cổng Rừng Tân Cảng tại (0, -125)
  if (clampedMinX <= 10 && clampedMaxX >= -10 && clampedMinZ <= -122 && clampedMaxZ >= -128) {
    const gateMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    const postGeo = new THREE.BoxGeometry(1.6, 7.5, 1.6);
    const lintelGeo = new THREE.BoxGeometry(14, 1.4, 2.0);
    geometries.push(postGeo, lintelGeo);
    materials.push(gateMat, trimMat);

    const leftPost = new THREE.Mesh(postGeo, gateMat);
    leftPost.position.set(-6.2, 3.75, -125);
    const rightPost = new THREE.Mesh(postGeo, gateMat);
    rightPost.position.set(6.2, 3.75, -125);
    const lintel = new THREE.Mesh(lintelGeo, trimMat);
    lintel.position.set(0, 7.6, -125);
    group.add(leftPost, rightPost, lintel);
    addBoxCollider(-6.2, 3.75, -125, 0.8, 3.75, 0.8);
    addBoxCollider(6.2, 3.75, -125, 0.8, 3.75, 0.8);
  }

  // 5. Địa danh 3: Đền Rễ Cây tại (0, -295)
  if (clampedMinX <= 22 && clampedMaxX >= -22 && clampedMinZ <= -274 && clampedMaxZ >= -316) {
    const templeMat = new THREE.MeshLambertMaterial({ color: 0x57534e });
    const mossMat = new THREE.MeshLambertMaterial({ color: 0x4d7c0f });
    const altarGlowMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    materials.push(templeMat, mossMat, altarGlowMat);

    const baseGeo = new THREE.BoxGeometry(28, 0.6, 28);
    const stepGeo = new THREE.BoxGeometry(16, 0.6, 16);
    const pillarGeo = new THREE.BoxGeometry(1.6, 7.2, 1.6);
    const roofGeo = new THREE.BoxGeometry(18, 1.2, 18);
    const altarGeo = new THREE.OctahedronGeometry(1.2, 0);
    geometries.push(baseGeo, stepGeo, pillarGeo, roofGeo, altarGeo);

    const base = new THREE.Mesh(baseGeo, templeMat);
    base.position.set(0, 0.3, -295);
    const step = new THREE.Mesh(stepGeo, mossMat);
    step.position.set(0, 0.9, -295);
    const roof = new THREE.Mesh(roofGeo, mossMat);
    roof.position.set(0, 8.2, -295);
    const altar = new THREE.Mesh(altarGeo, altarGlowMat);
    altar.position.set(0, 2.8, -295);
    group.add(base, step, roof, altar);

    addBoxCollider(0, 0.3, -295, 14, 0.3, 14);
    addBoxCollider(0, 0.9, -295, 8, 0.3, 8);

    const pillarOffsets = [
      [-6.5, -288.5],
      [6.5, -288.5],
      [-6.5, -301.5],
      [6.5, -301.5]
    ];
    for (const [px, pz] of pillarOffsets) {
      if (px === undefined || pz === undefined) continue;
      const p = new THREE.Mesh(pillarGeo, templeMat);
      p.position.set(px, 4.4, pz);
      group.add(p);
      addBoxCollider(px, 4.4, pz, 0.8, 3.6, 0.8);
    }
  }

  // 6. Cây rừng dày đặc (InstancedMesh thân + tán 2 tầng)
  const treePositions: Array<{ readonly x: number; readonly z: number; readonly scale: number }> = [];
  const step = 11;
  for (let gx = Math.ceil(clampedMinX / step) * step; gx < clampedMaxX - 2; gx += step) {
    for (let gz = Math.ceil(clampedMinZ / step) * step; gz < clampedMaxZ - 2; gz += step) {
      const h1 = deterministicHash(gx, gz, 1);
      if (h1 < 0.28) continue;
      const tx = gx + (deterministicHash(gx, gz, 2) - 0.5) * 6.5;
      const tz = gz + (deterministicHash(gx, gz, 3) - 0.5) * 6.5;

      // Chừa lối đi trục chính, dòng suối và sân Đền Rễ Cây
      if (Math.abs(tx) < 10 && tz > -316) continue;
      if (Math.abs(tz + 220) < 9.5) continue;
      if (Math.abs(tx) < 22 && tz <= -272 && tz >= -318) continue;

      const scale = 0.85 + deterministicHash(gx, gz, 4) * 0.75;
      treePositions.push({ x: tx, z: tz, scale });
    }
  }

  if (treePositions.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.4, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x451a03 });
    const crownGeo = new THREE.ConeGeometry(2.2, 4.6, 6);
    const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    geometries.push(trunkGeo, crownGeo);
    materials.push(trunkMat, crownMat);

    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, treePositions.length);
    trunkMesh.castShadow = enableShadows;
    crownMesh.castShadow = enableShadows;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palette = [0x15803d, 0x16a34a, 0x047857, 0x22c55e];

    for (let i = 0; i < treePositions.length; i += 1) {
      const t = treePositions[i];
      if (!t) continue;
      dummy.position.set(t.x, 1.7 * t.scale, t.z);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.rotation.set(0, (i * 0.9) % (Math.PI * 2), 0);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, 4.2 * t.scale, t.z);
      dummy.scale.set(t.scale, t.scale * 1.1, t.scale);
      dummy.updateMatrix();
      crownMesh.setMatrixAt(i, dummy.matrix);

      color.setHex(palette[i % palette.length] ?? 0x15803d);
      crownMesh.setColorAt(i, color);

      addBoxCollider(t.x, 1.5, t.z, 0.36 * t.scale, 1.5, 0.36 * t.scale);
    }

    trunkMesh.instanceMatrix.needsUpdate = true;
    crownMesh.instanceMatrix.needsUpdate = true;
    if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
    group.add(trunkMesh, crownMesh);
  }

  return {
    key: chunkKey(cx, cz),
    cx,
    cz,
    group,
    colliders,
    dispose(w: RAPIER.World): void {
      for (const c of colliders) {
        w.removeCollider(c, false);
      }
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    }
  };
}

export interface ForestFeatureUpdates {
  readonly collectedItem: { readonly id: string; readonly name: string } | null;
  readonly unlockedFastTravel: { readonly id: string; readonly name: string } | null;
  readonly triggeredEvent: ForestEventData | null;
}

/**
 * Quản lý 5 vật phẩm ẩn, 1 điểm dịch chuyển nhanh và 2 sự kiện ngẫu nhiên trong Rừng Ngọc Bích.
 */
export class ForestFeaturesController {
  public readonly group = new THREE.Group();

  private readonly itemMeshes = new Map<string, THREE.Mesh>();
  private readonly portalRing: THREE.Mesh;
  private readonly portalCore: THREE.Mesh;
  private readonly portalMat: THREE.MeshBasicMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private collectedIds = new Set<string>();
  private unlockedFtIds = new Set<string>();
  private completedEventIds = new Set<string>();
  private activeEventId: string | null = null;
  private animTime = 0;

  public constructor() {
    this.group.name = 'ForestFeatures';

    const itemGeo = new THREE.OctahedronGeometry(0.55, 0);
    const itemMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    this.geometries.push(itemGeo);
    this.materials.push(itemMat);

    for (const item of WORLD_DATA.hiddenItems) {
      const m = new THREE.Mesh(itemGeo, itemMat);
      m.position.set(item.x, 1.3, item.z);
      this.group.add(m);
      this.itemMeshes.set(item.id, m);
    }

    const ft = WORLD_DATA.fastTravelPoints.find((p) => p.id === 'ft_forest_temple');
    const ringGeo = new THREE.TorusGeometry(1.4, 0.14, 6, 18);
    ringGeo.rotateX(Math.PI / 2);
    const coreGeo = new THREE.OctahedronGeometry(0.5, 0);
    this.portalMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
    this.geometries.push(ringGeo, coreGeo);
    this.materials.push(this.portalMat);

    this.portalRing = new THREE.Mesh(ringGeo, this.portalMat);
    this.portalCore = new THREE.Mesh(coreGeo, this.portalMat);
    if (ft) {
      this.portalRing.position.set(ft.x, 0.15, ft.z);
      this.portalCore.position.set(ft.x, 1.6, ft.z);
    }
    this.group.add(this.portalRing, this.portalCore);
  }

  public syncFromSave(
    collected: readonly string[],
    unlockedFt: readonly string[],
    completedEvents: readonly string[]
  ): void {
    this.collectedIds = new Set(collected);
    this.unlockedFtIds = new Set(unlockedFt);
    this.completedEventIds = new Set(completedEvents);

    for (const [id, mesh] of this.itemMeshes.entries()) {
      mesh.visible = !this.collectedIds.has(id);
    }

    const unlocked = this.unlockedFtIds.has('ft_forest_temple');
    this.portalMat.color.setHex(unlocked ? 0x38bdf8 : 0x94a3b8);
  }

  public setActiveEvent(eventId: string | null): void {
    this.activeEventId = eventId;
  }

  public getActiveEventId(): string | null {
    return this.activeEventId;
  }

  public update(dt: number, px: number, pz: number, questCombatActive: boolean): ForestFeatureUpdates {
    this.animTime += dt;

    let collectedItem: ForestFeatureUpdates['collectedItem'] = null;
    for (const item of WORLD_DATA.hiddenItems) {
      if (this.collectedIds.has(item.id)) continue;
      const mesh = this.itemMeshes.get(item.id);
      if (mesh) {
        mesh.rotation.y += dt * 2.4;
        mesh.position.y = 1.25 + Math.sin(this.animTime * 3 + item.x) * 0.22;
      }
      if (Math.hypot(px - item.x, pz - item.z) <= 2.4) {
        this.collectedIds.add(item.id);
        if (mesh) mesh.visible = false;
        collectedItem = { id: item.id, name: item.name };
      }
    }

    this.portalCore.rotation.y += dt * 2.0;
    this.portalRing.rotation.z += dt * 1.4;

    let unlockedFastTravel: ForestFeatureUpdates['unlockedFastTravel'] = null;
    const ft = WORLD_DATA.fastTravelPoints.find((p) => p.id === 'ft_forest_temple');
    if (ft && !this.unlockedFtIds.has(ft.id)) {
      if (Math.hypot(px - ft.x, pz - ft.z) <= 6.5) {
        this.unlockedFtIds.add(ft.id);
        this.portalMat.color.setHex(0x38bdf8);
        unlockedFastTravel = { id: ft.id, name: ft.name };
      }
    }

    let triggeredEvent: ForestEventData | null = null;
    if (!questCombatActive && this.activeEventId === null) {
      for (const ev of WORLD_DATA.forestEvents) {
        if (this.completedEventIds.has(ev.id)) continue;
        if (Math.hypot(px - ev.x, pz - ev.z) <= ev.triggerRadius) {
          this.activeEventId = ev.id;
          triggeredEvent = ev;
          break;
        }
      }
    }

    return { collectedItem, unlockedFastTravel, triggeredEvent };
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
