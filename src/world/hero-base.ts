import * as THREE from 'three';

export const HERO_BASE_X = 16;
export const HERO_BASE_Z = 16;
export const HERO_BASE_INTERACT_RADIUS = 4.0;

/**
 * Trạm Căn Cứ Tân Cảng: nơi đổi anh hùng (Lôi Vũ / Thạch Giáp / ...) và nâng cấp cây kỹ năng.
 */
export class HeroBaseStation {
  public readonly group = new THREE.Group();

  private readonly beaconCrystal: THREE.Mesh;
  private readonly holoRing: THREE.Mesh;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private animTime = 0;

  public constructor() {
    this.group.name = 'HeroBaseStation';
    this.group.position.set(HERO_BASE_X, 0.16, HERO_BASE_Z);

    const padGeo = new THREE.CylinderGeometry(3.2, 3.5, 0.24, 16);
    const padMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const rimGeo = new THREE.RingGeometry(2.8, 3.25, 24);
    rimGeo.rotateX(-Math.PI / 2);
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide
    });
    const pillarGeo = new THREE.BoxGeometry(0.65, 2.2, 0.65);
    const pillarMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const crystalGeo = new THREE.OctahedronGeometry(0.45, 0);
    const crystalMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const holoGeo = new THREE.TorusGeometry(0.95, 0.08, 6, 18);
    const holoMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    this.geometries.push(padGeo, rimGeo, pillarGeo, crystalGeo, holoGeo);
    this.materials.push(padMat, rimMat, pillarMat, crystalMat, holoMat);

    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = 0.12;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = 0.26;
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(0, 1.1, -2.2);

    this.beaconCrystal = new THREE.Mesh(crystalGeo, crystalMat);
    this.beaconCrystal.position.set(0, 2.8, -2.2);
    this.holoRing = new THREE.Mesh(holoGeo, holoMat);
    this.holoRing.position.set(0, 2.8, -2.2);

    this.group.add(pad, rim, pillar, this.beaconCrystal, this.holoRing);
  }

  public isPlayerNear(px: number, pz: number): boolean {
    return Math.hypot(px - HERO_BASE_X, pz - HERO_BASE_Z) <= HERO_BASE_INTERACT_RADIUS;
  }

  public update(dt: number): void {
    this.animTime += dt;
    this.beaconCrystal.rotation.y += dt * 1.8;
    this.beaconCrystal.position.y = 2.8 + Math.sin(this.animTime * 2.8) * 0.14;
    this.holoRing.rotation.x += dt * 1.2;
    this.holoRing.rotation.y -= dt * 1.6;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
