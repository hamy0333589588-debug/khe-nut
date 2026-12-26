import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';

export interface BuildingBlueprint {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly colorHex: number;
  readonly accentHex: number;
  readonly hasPorchStep: boolean;
}

export interface CityDistrictSummary {
  readonly districtSizeMeters: number;
  readonly buildingsCount: number;
  readonly streetlightsCount: number;
  readonly treesCount: number;
}

export interface BuiltCityDistrict {
  readonly group: THREE.Group;
  readonly summary: CityDistrictSummary;
  dispose(): void;
}

export const DISTRICT_SIZE_METERS = 200;
const HALF_DISTRICT = DISTRICT_SIZE_METERS / 2; // 100m
const SIDEWALK_HEIGHT = 0.16;

/**
 * Danh sách 18 tòa nhà stylized low-poly phân bổ trên 8 lô phố quanh Quảng trường Trung tâm.
 * Đường phố rộng 12m nằm tại tọa độ tâm -88, -32, +32, +88 theo cả trục X và Z.
 */
export const CITY_BUILDINGS: readonly BuildingBlueprint[] = [
  // Lô Tây-Bắc (tâm -60, -60, kích thước lô 44x44)
  { x: -69, z: -68, width: 15, depth: 15, height: 24, colorHex: 0x3b82f6, accentHex: 0xbae6fd, hasPorchStep: true },
  { x: -50, z: -53, width: 14, depth: 16, height: 16, colorHex: 0xf59e0b, accentHex: 0xfef3c7, hasPorchStep: false },

  // Lô Bắc (tâm 0, -60, kích thước lô 52x44) — 3 tòa nhà
  { x: -16, z: -67, width: 14, depth: 16, height: 28, colorHex: 0x0ea5e9, accentHex: 0xe0f2fe, hasPorchStep: true },
  { x: 1, z: -52, width: 13, depth: 13, height: 14, colorHex: 0xf97316, accentHex: 0xffedd5, hasPorchStep: true },
  { x: 17, z: -66, width: 13, depth: 17, height: 32, colorHex: 0x6366f1, accentHex: 0xe0e7ff, hasPorchStep: false },

  // Lô Đông-Bắc (tâm +60, -60, kích thước lô 44x44)
  { x: 51, z: -68, width: 15, depth: 15, height: 20, colorHex: 0x14b8a6, accentHex: 0xccfbf1, hasPorchStep: true },
  { x: 70, z: -52, width: 14, depth: 15, height: 26, colorHex: 0xec4899, accentHex: 0xfce7f3, hasPorchStep: false },

  // Lô Tây (tâm -60, 0, kích thước lô 44x52) — 2 tòa nhà
  { x: -68, z: -13, width: 16, depth: 17, height: 22, colorHex: 0xeab308, accentHex: 0xfef9c3, hasPorchStep: true },
  { x: -52, z: 13, width: 15, depth: 16, height: 13, colorHex: 0x22c55e, accentHex: 0xdcfce7, hasPorchStep: true },

  // Lô Đông (tâm +60, 0, kích thước lô 44x52) — 2 tòa nhà
  { x: 52, z: -13, width: 15, depth: 16, height: 18, colorHex: 0xef4444, accentHex: 0xfee2e2, hasPorchStep: true },
  { x: 69, z: 13, width: 15, depth: 17, height: 30, colorHex: 0x06b6d4, accentHex: 0xcffafe, hasPorchStep: false },

  // Lô Tây-Nam (tâm -60, +60, kích thước lô 44x44)
  { x: -68, z: 52, width: 15, depth: 15, height: 15, colorHex: 0x8b5cf6, accentHex: 0xede9fe, hasPorchStep: false },
  { x: -50, z: 68, width: 15, depth: 14, height: 25, colorHex: 0x38bdf8, accentHex: 0xe0f2fe, hasPorchStep: true },

  // Lô Nam (tâm 0, +60, kích thước lô 52x44) — 3 tòa nhà
  { x: -16, z: 53, width: 13, depth: 14, height: 12, colorHex: 0xfb923c, accentHex: 0xffedd5, hasPorchStep: true },
  { x: 0, z: 69, width: 15, depth: 14, height: 27, colorHex: 0x2dd4bf, accentHex: 0xccfbf1, hasPorchStep: false },
  { x: 17, z: 54, width: 13, depth: 14, height: 19, colorHex: 0xfacc15, accentHex: 0xfef9c3, hasPorchStep: true },

  // Lô Đông-Nam (tâm +60, +60, kích thước lô 44x44)
  { x: 51, z: 53, width: 14, depth: 14, height: 17, colorHex: 0x60a5fa, accentHex: 0xdbeafe, hasPorchStep: true },
  { x: 69, z: 68, width: 16, depth: 15, height: 34, colorHex: 0xf43f5e, accentHex: 0xffe4e6, hasPorchStep: false }
];

export interface GrappleAnchor {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export const CITY_GRAPPLE_ANCHORS: readonly GrappleAnchor[] = CITY_BUILDINGS.map((b) => ({
  x: b.x + (b.x > 0 ? -b.width * 0.45 : b.width * 0.45),
  y: SIDEWALK_HEIGHT + b.height + 0.8,
  z: b.z + (b.z > 0 ? -b.depth * 0.45 : b.depth * 0.45)
}));

/**
 * Tự ngắm hỗ trợ cho Dạ Yến: tìm điểm neo sáng gần nhất trong tầm (ưu tiên phía trước hướng camera).
 */
export function findBestGrappleAnchor(
  px: number,
  py: number,
  pz: number,
  cameraYaw: number,
  maxRange = 30
): GrappleAnchor | null {
  const fwdX = -Math.sin(cameraYaw);
  const fwdZ = -Math.cos(cameraYaw);
  let best: GrappleAnchor | null = null;
  let bestScore = -Infinity;

  for (const a of CITY_GRAPPLE_ANCHORS) {
    const dx = a.x - px;
    const dy = a.y - py;
    const dz = a.z - pz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 2.5 || dist > maxRange) continue;
    const horizLen = Math.hypot(dx, dz) || 1;
    const dot = (dx * fwdX + dz * fwdZ) / horizLen;
    const score = dot * 2.0 - dist / maxRange;
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

interface BoxSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly colorHex: number;
}

/**
 * Tạo một InstancedMesh duy nhất từ danh sách các hộp chữ nhật có màu riêng biệt,
 * giúp gộp hàng chục đến hàng trăm chi tiết xuống chỉ còn 1 Draw Call.
 */
function createColoredBoxInstances(
  boxes: readonly BoxSpec[],
  materialParams: THREE.MeshLambertMaterialParameters,
  castShadow: boolean,
  receiveShadow: boolean
): { mesh: THREE.InstancedMesh; geometry: THREE.BoxGeometry; material: THREE.MeshLambertMaterial } {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial(materialParams);
  const mesh = new THREE.InstancedMesh(geometry, material, boxes.length);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < boxes.length; i += 1) {
    const b = boxes[i];
    if (!b) continue;
    dummy.position.set(b.x, b.y, b.z);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    color.setHex(b.colorHex);
    mesh.setColorAt(i, color);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
  return { mesh, geometry, material };
}

/**
 * Dựng khu phố Tân Cảng 200 x 200 m bằng InstancedMesh kết hợp va chạm tĩnh Rapier.
 */
export function buildCityDistrict(
  rapier: typeof RAPIER,
  world: RAPIER.World,
  enableShadows: boolean
): BuiltCityDistrict {
  const group = new THREE.Group();
  group.name = 'CityDistrict_200x200';

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  const addFixedCuboid = (x: number, y: number, z: number, hx: number, hy: number, hz: number): void => {
    const desc = rapier.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z);
    world.createCollider(desc);
  };

  // 1. Mặt nền nhựa đường rộng 216x216m + sàn vật lý dày 4m chống lọt đất tuyệt đối
  const groundGeo = new THREE.PlaneGeometry(216, 216);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshLambertMaterial({ color: 0x283040 });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = enableShadows;
  group.add(groundMesh);
  geometriesToDispose.push(groundGeo);
  materialsToDispose.push(groundMat);

  addFixedCuboid(0, -2.0, 0, 120, 2.0, 120);

  // Tường chắn an toàn ở rìa thành phố (chừa cổng Bắc x in [-14, +14] tại z = -100 để đi thẳng sang Rừng)
  const wallThickness = 1.0;
  addFixedCuboid(-57, 8, -HALF_DISTRICT - wallThickness, 43, 8, wallThickness);
  addFixedCuboid(57, 8, -HALF_DISTRICT - wallThickness, 43, 8, wallThickness);
  addFixedCuboid(0, 8, HALF_DISTRICT + wallThickness, HALF_DISTRICT + 2, 8, wallThickness);
  addFixedCuboid(-HALF_DISTRICT - wallThickness, 8, 0, wallThickness, 8, HALF_DISTRICT + 2);
  addFixedCuboid(HALF_DISTRICT + wallThickness, 8, 0, wallThickness, 8, HALF_DISTRICT + 2);

  // 2. Vỉa hè 9 lô phố + lối dạo viền ngoài + bậc tam cấp Quảng trường Trung tâm
  const sidewalkBoxes: BoxSpec[] = [];
  const blockCentersX = [-60, 0, 60];
  const blockSizesX = [44, 52, 44];
  const blockCentersZ = [-60, 0, 60];
  const blockSizesZ = [44, 52, 44];

  for (let ix = 0; ix < 3; ix += 1) {
    for (let iz = 0; iz < 3; iz += 1) {
      const cx = blockCentersX[ix] ?? 0;
      const cz = blockCentersZ[iz] ?? 0;
      const sx = blockSizesX[ix] ?? 44;
      const sz = blockSizesZ[iz] ?? 44;
      const isPlaza = ix === 1 && iz === 1;

      sidewalkBoxes.push({
        x: cx,
        y: SIDEWALK_HEIGHT * 0.5,
        z: cz,
        sx,
        sy: SIDEWALK_HEIGHT,
        sz,
        colorHex: isPlaza ? 0x94a3b8 : 0x64748b
      });
      addFixedCuboid(cx, SIDEWALK_HEIGHT * 0.5, cz, sx * 0.5, SIDEWALK_HEIGHT * 0.5, sz * 0.5);
    }
  }

  // Viền rào chắn thấp cảnh quan quanh chu vi ±99.5m (mở lối đi cổng Bắc sang Rừng)
  const curbColor = 0x38bdf8;
  const perimeterBars: BoxSpec[] = [
    { x: -57, y: 0.45, z: -99.6, sx: 86, sy: 0.9, sz: 0.8, colorHex: curbColor },
    { x: 57, y: 0.45, z: -99.6, sx: 86, sy: 0.9, sz: 0.8, colorHex: curbColor },
    { x: 0, y: 0.45, z: 99.6, sx: 200, sy: 0.9, sz: 0.8, colorHex: curbColor },
    { x: -99.6, y: 0.45, z: 0, sx: 0.8, sy: 0.9, sz: 198.4, colorHex: curbColor },
    { x: 99.6, y: 0.45, z: 0, sx: 0.8, sy: 0.9, sz: 198.4, colorHex: curbColor }
  ];
  for (const bar of perimeterBars) {
    sidewalkBoxes.push(bar);
  }

  // Đài kỷ niệm bậc thang tại Quảng trường Trung tâm (0, 0, -9) để thử bước bậc & nhảy
  const plazaTiers: BoxSpec[] = [
    { x: 0, y: SIDEWALK_HEIGHT + 0.2, z: -9, sx: 10, sy: 0.4, sz: 10, colorHex: 0xcbd5e1 },
    { x: 0, y: SIDEWALK_HEIGHT + 0.65, z: -9, sx: 6.4, sy: 0.5, sz: 6.4, colorHex: 0xe2e8f0 },
    { x: 0, y: SIDEWALK_HEIGHT + 1.3, z: -9, sx: 3.2, sy: 0.8, sz: 3.2, colorHex: 0x38bdf8 },
    { x: 0, y: SIDEWALK_HEIGHT + 2.6, z: -9, sx: 1.3, sy: 1.8, sz: 1.3, colorHex: 0xfacc15 }
  ];
  for (const tier of plazaTiers) {
    sidewalkBoxes.push(tier);
    addFixedCuboid(tier.x, tier.y, tier.z, tier.sx * 0.5, tier.sy * 0.5, tier.sz * 0.5);
  }

  const sidewalkBatch = createColoredBoxInstances(sidewalkBoxes, { color: 0xffffff }, false, enableShadows);
  group.add(sidewalkBatch.mesh);
  geometriesToDispose.push(sidewalkBatch.geometry);
  materialsToDispose.push(sidewalkBatch.material);

  // 3. Vạch kẻ đường (1 InstancedMesh cực nhẹ)
  const laneBoxes: BoxSpec[] = [];
  const roadCoords = [-88, -32, 32, 88];
  for (const rc of roadCoords) {
    for (let pos = -80; pos <= 80; pos += 10) {
      // Tránh vẽ đè giữa ngã tư
      if (Math.abs(pos + 88) < 6 || Math.abs(pos + 32) < 6 || Math.abs(pos - 32) < 6 || Math.abs(pos - 88) < 6) {
        continue;
      }
      laneBoxes.push({ x: pos, y: 0.015, z: rc, sx: 4.2, sy: 0.02, sz: 0.32, colorHex: 0xfef08a });
      laneBoxes.push({ x: rc, y: 0.015, z: pos, sx: 0.32, sy: 0.02, sz: 4.2, colorHex: 0xf8fafc });
    }
  }
  const laneBatch = createColoredBoxInstances(laneBoxes, { color: 0xffffff }, false, false);
  group.add(laneBatch.mesh);
  geometriesToDispose.push(laneBatch.geometry);
  materialsToDispose.push(laneBatch.material);

  // 4. 18 Tòa nhà (thân chính + mái sân thượng + bệ hiên nhảy được + dải cửa sổ sáng)
  const buildingHullBoxes: BoxSpec[] = [];
  const windowBandBoxes: BoxSpec[] = [];

  for (const b of CITY_BUILDINGS) {
    const baseY = SIDEWALK_HEIGHT;
    const centerY = baseY + b.height * 0.5;

    // Khối thân tòa nhà
    buildingHullBoxes.push({
      x: b.x,
      y: centerY,
      z: b.z,
      sx: b.width,
      sy: b.height,
      sz: b.depth,
      colorHex: b.colorHex
    });
    addFixedCuboid(b.x, centerY, b.z, b.width * 0.5, b.height * 0.5, b.depth * 0.5);

    // Khối mái / tum sân thượng tạo phom kiến trúc stylized
    const roofH = 1.1;
    const roofW = b.width * 0.68;
    const roofD = b.depth * 0.68;
    const roofY = baseY + b.height + roofH * 0.5;
    buildingHullBoxes.push({
      x: b.x,
      y: roofY,
      z: b.z,
      sx: roofW,
      sy: roofH,
      sz: roofD,
      colorHex: 0x334155
    });
    addFixedCuboid(b.x, roofY, b.z, roofW * 0.5, roofH * 0.5, roofD * 0.5);

    // Bệ hiên thấp phía trước một số tòa nhà (cao 1.1m) để thử nhảy leo bệ
    if (b.hasPorchStep) {
      const signZ = b.z < 0 ? 1 : -1;
      const porchD = 2.2;
      const porchW = Math.min(6, b.width * 0.5);
      const porchH = 1.05;
      const porchZ = b.z + signZ * (b.depth * 0.5 + porchD * 0.5);
      const porchY = baseY + porchH * 0.5;
      buildingHullBoxes.push({
        x: b.x,
        y: porchY,
        z: porchZ,
        sx: porchW,
        sy: porchH,
        sz: porchD,
        colorHex: 0x475569
      });
      addFixedCuboid(b.x, porchY, porchZ, porchW * 0.5, porchH * 0.5, porchD * 0.5);
    }

    // Dải cửa sổ ngang mỗi 3.6m chiều cao (nhô nhẹ 0.08m tránh z-fighting)
    for (let h = 3.2; h < b.height - 1.4; h += 3.6) {
      windowBandBoxes.push({
        x: b.x,
        y: baseY + h,
        z: b.z,
        sx: b.width + 0.14,
        sy: 1.15,
        sz: b.depth * 0.82,
        colorHex: b.accentHex
      });
      windowBandBoxes.push({
        x: b.x,
        y: baseY + h,
        z: b.z,
        sx: b.width * 0.82,
        sy: 1.15,
        sz: b.depth + 0.14,
        colorHex: b.accentHex
      });
    }
  }

  const buildingBatch = createColoredBoxInstances(
    buildingHullBoxes,
    { color: 0xffffff },
    enableShadows,
    enableShadows
  );
  const windowBatch = createColoredBoxInstances(
    windowBandBoxes,
    { color: 0xffffff, emissive: 0x1e293b },
    false,
    false
  );
  group.add(buildingBatch.mesh, windowBatch.mesh);
  geometriesToDispose.push(buildingBatch.geometry, windowBatch.geometry);
  materialsToDispose.push(buildingBatch.material, windowBatch.material);

  // 5. Đèn đường (36 cột đèn dọc theo mép vỉa hè các trục đường chính)
  const lampCoords: Array<{ readonly x: number; readonly z: number; readonly dirX: number }> = [];
  const streetSideOffsets = [-39, -25, 25, 39];
  const lampAlongPositions = [-74, -46, -14, 14, 46];

  for (const edgeX of streetSideOffsets) {
    const inwardDir = edgeX === -39 || edgeX === 25 ? 1 : -1;
    for (const lz of lampAlongPositions) {
      lampCoords.push({ x: edgeX, z: lz, dirX: inwardDir });
    }
  }
  // Thêm 16 đèn quanh Quảng trường & trục ngang để đủ 36 đèn cân đối
  const extraLampSpots: ReadonlyArray<{ readonly x: number; readonly z: number; readonly dirX: number }> = [
    { x: -24, z: -24, dirX: 1 },
    { x: 24, z: -24, dirX: -1 },
    { x: -24, z: 24, dirX: 1 },
    { x: 24, z: 24, dirX: -1 },
    { x: -78, z: -39, dirX: 1 },
    { x: -50, z: -39, dirX: 1 },
    { x: 50, z: -39, dirX: -1 },
    { x: 78, z: -39, dirX: -1 },
    { x: -78, z: 39, dirX: 1 },
    { x: -50, z: 39, dirX: 1 },
    { x: 50, z: 39, dirX: -1 },
    { x: 78, z: 39, dirX: -1 },
    { x: -81, z: -18, dirX: 1 },
    { x: -81, z: 18, dirX: 1 },
    { x: 81, z: -18, dirX: -1 },
    { x: 81, z: 18, dirX: -1 }
  ];
  for (const sp of extraLampSpots) {
    lampCoords.push(sp);
  }

  const poleBoxes: BoxSpec[] = [];
  const bulbBoxes: BoxSpec[] = [];
  const poleHeight = 5.4;

  for (const lamp of lampCoords) {
    const py = SIDEWALK_HEIGHT + poleHeight * 0.5;
    poleBoxes.push({
      x: lamp.x,
      y: py,
      z: lamp.z,
      sx: 0.22,
      sy: poleHeight,
      sz: 0.22,
      colorHex: 0x475569
    });
    // Tay vươn đèn
    poleBoxes.push({
      x: lamp.x + lamp.dirX * 0.55,
      y: SIDEWALK_HEIGHT + poleHeight - 0.1,
      z: lamp.z,
      sx: 1.3,
      sy: 0.16,
      sz: 0.18,
      colorHex: 0x64748b
    });
    // Bóng đèn phát sáng ấm
    bulbBoxes.push({
      x: lamp.x + lamp.dirX * 1.05,
      y: SIDEWALK_HEIGHT + poleHeight - 0.24,
      z: lamp.z,
      sx: 0.42,
      sy: 0.18,
      sz: 0.3,
      colorHex: 0xfef08a
    });

    addFixedCuboid(lamp.x, SIDEWALK_HEIGHT + 1.5, lamp.z, 0.16, 1.5, 0.16);
  }

  const poleBatch = createColoredBoxInstances(poleBoxes, { color: 0xffffff }, enableShadows, false);
  const bulbGeo = new THREE.BoxGeometry(1, 1, 1);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbBoxes.length);
  const bulbDummy = new THREE.Object3D();
  for (let i = 0; i < bulbBoxes.length; i += 1) {
    const b = bulbBoxes[i];
    if (!b) continue;
    bulbDummy.position.set(b.x, b.y, b.z);
    bulbDummy.scale.set(b.sx, b.sy, b.sz);
    bulbDummy.updateMatrix();
    bulbMesh.setMatrixAt(i, bulbDummy.matrix);
  }
  bulbMesh.instanceMatrix.needsUpdate = true;

  group.add(poleBatch.mesh, bulbMesh);
  geometriesToDispose.push(poleBatch.geometry, bulbGeo);
  materialsToDispose.push(poleBatch.material, bulbMat);

  // 6. Cây xanh đô thị stylized low-poly (40 cây quanh quảng trường & các dãy phố)
  const treeSpots: ReadonlyArray<{ readonly x: number; readonly z: number; readonly scale: number }> = [
    // Quanh Quảng trường Trung tâm
    { x: -20, z: -20, scale: 1.15 },
    { x: -8, z: -22, scale: 1.0 },
    { x: 8, z: -22, scale: 1.05 },
    { x: 20, z: -20, scale: 1.15 },
    { x: -20, z: 20, scale: 1.1 },
    { x: -8, z: 22, scale: 0.95 },
    { x: 8, z: 22, scale: 1.05 },
    { x: 20, z: 20, scale: 1.15 },
    { x: -22, z: -6, scale: 1.0 },
    { x: -22, z: 8, scale: 1.05 },
    { x: 22, z: -6, scale: 1.05 },
    { x: 22, z: 8, scale: 0.95 },
    // Dọc 8 lô phố ngoài (không đè lên bất kỳ tòa nhà nào)
    { x: -42, z: -76, scale: 1.1 },
    { x: -78, z: -43, scale: 1.0 },
    { x: -43, z: -43, scale: 1.2 },
    { x: -3, z: -77, scale: 1.05 },
    { x: 6, z: -77, scale: 0.95 },
    { x: -22, z: -43, scale: 1.1 },
    { x: 22, z: -43, scale: 1.0 },
    { x: 43, z: -43, scale: 1.15 },
    { x: 78, z: -77, scale: 1.05 },
    { x: 43, z: -76, scale: 0.95 },
    { x: -77, z: 2, scale: 1.1 },
    { x: -43, z: -21, scale: 1.0 },
    { x: -43, z: 22, scale: 1.15 },
    { x: 43, z: -22, scale: 1.05 },
    { x: 43, z: 21, scale: 1.1 },
    { x: 77, z: -2, scale: 0.95 },
    { x: -43, z: 43, scale: 1.1 },
    { x: -78, z: 77, scale: 1.2 },
    { x: -43, z: 77, scale: 0.95 },
    { x: -22, z: 77, scale: 1.05 },
    { x: 22, z: 77, scale: 1.1 },
    { x: -7, z: 43, scale: 1.0 },
    { x: 8, z: 43, scale: 0.95 },
    { x: 43, z: 43, scale: 1.15 },
    { x: 77, z: 44, scale: 1.05 },
    { x: 43, z: 77, scale: 1.0 },
    { x: -60, z: -78, scale: 1.05 },
    { x: 60, z: 78, scale: 1.1 }
  ];

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.3, 2.2, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  trunkMesh.castShadow = enableShadows;

  const crownGeo = new THREE.DodecahedronGeometry(1.75, 0);
  const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
  crownMesh.castShadow = enableShadows;
  crownMesh.receiveShadow = enableShadows;

  const treeDummy = new THREE.Object3D();
  const crownColor = new THREE.Color();
  const crownPalette = [0x22c55e, 0x16a34a, 0x4ade80, 0x10b981];

  for (let i = 0; i < treeSpots.length; i += 1) {
    const t = treeSpots[i];
    if (!t) continue;
    const trunkH = 2.2 * t.scale;
    treeDummy.position.set(t.x, SIDEWALK_HEIGHT + trunkH * 0.5, t.z);
    treeDummy.scale.set(t.scale, t.scale, t.scale);
    treeDummy.rotation.set(0, (i * 1.1) % (Math.PI * 2), 0);
    treeDummy.updateMatrix();
    trunkMesh.setMatrixAt(i, treeDummy.matrix);

    treeDummy.position.set(t.x, SIDEWALK_HEIGHT + trunkH + 1.1 * t.scale, t.z);
    treeDummy.scale.set(t.scale, t.scale * 1.12, t.scale);
    treeDummy.updateMatrix();
    crownMesh.setMatrixAt(i, treeDummy.matrix);

    crownColor.setHex(crownPalette[i % crownPalette.length] ?? 0x22c55e);
    crownMesh.setColorAt(i, crownColor);

    addFixedCuboid(t.x, SIDEWALK_HEIGHT + 1.2, t.z, 0.28 * t.scale, 1.2, 0.28 * t.scale);
  }

  trunkMesh.instanceMatrix.needsUpdate = true;
  crownMesh.instanceMatrix.needsUpdate = true;
  if (crownMesh.instanceColor) {
    crownMesh.instanceColor.needsUpdate = true;
  }

  group.add(trunkMesh, crownMesh);
  geometriesToDispose.push(trunkGeo, crownGeo);
  materialsToDispose.push(trunkMat, crownMat);

  // 7. Các điểm neo sáng trên mái tòa nhà cho Dạ Yến phóng móc đu dây (1 InstancedMesh)
  const anchorGeo = new THREE.OctahedronGeometry(0.65, 0);
  const anchorMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const anchorMesh = new THREE.InstancedMesh(anchorGeo, anchorMat, CITY_GRAPPLE_ANCHORS.length);
  const anchorDummy = new THREE.Object3D();
  for (let i = 0; i < CITY_GRAPPLE_ANCHORS.length; i += 1) {
    const a = CITY_GRAPPLE_ANCHORS[i]!;
    anchorDummy.position.set(a.x, a.y, a.z);
    anchorDummy.updateMatrix();
    anchorMesh.setMatrixAt(i, anchorDummy.matrix);
  }
  anchorMesh.instanceMatrix.needsUpdate = true;
  group.add(anchorMesh);
  geometriesToDispose.push(anchorGeo);
  materialsToDispose.push(anchorMat);

  return {
    group,
    summary: {
      districtSizeMeters: DISTRICT_SIZE_METERS,
      buildingsCount: CITY_BUILDINGS.length,
      streetlightsCount: lampCoords.length,
      treesCount: treeSpots.length
    },
    dispose(): void {
      for (const g of geometriesToDispose) {
        g.dispose();
      }
      for (const m of materialsToDispose) {
        m.dispose();
      }
    }
  };
}
