import * as THREE from 'three';

interface RingEffect {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
}

interface BoltEffect {
  readonly line: THREE.Line;
  readonly material: THREE.LineBasicMaterial;
  readonly positions: Float32Array;
  active: boolean;
  age: number;
  maxAge: number;
}

interface SparkState {
  active: boolean;
  age: number;
  maxAge: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
}

const MAX_RINGS = 12;
const MAX_BOLTS = 16;
const MAX_SPARKS = 48;

/**
 * Hệ thống hiệu ứng điện & vòng tròn cảnh báo dùng Object Pooling + 1 InstancedMesh duy nhất
 * để giữ Draw calls thấp tối đa trên iPhone X.
 */
export class ElectricVfxPool {
  public readonly group = new THREE.Group();

  private readonly rings: RingEffect[] = [];
  private readonly bolts: BoltEffect[] = [];
  private readonly sparks: SparkState[] = [];
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparkDummy = new THREE.Object3D();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  public constructor() {
    this.group.name = 'ElectricVfxPool';

    const ringGeo = new THREE.RingGeometry(0.68, 1.0, 20);
    ringGeo.rotateX(-Math.PI / 2);
    this.geometries.push(ringGeo);

    for (let i = 0; i < MAX_RINGS; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      this.materials.push(mat);
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({
        mesh,
        material: mat,
        active: false,
        age: 0,
        maxAge: 0.4,
        startScale: 0.5,
        endScale: 3.0
      });
    }

    for (let i = 0; i < MAX_BOLTS; i += 1) {
      const positions = new Float32Array(5 * 3); // 5 điểm gấp khúc tạo tia sét
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.geometries.push(geo);

      const mat = new THREE.LineBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0
      });
      this.materials.push(mat);

      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.group.add(line);
      this.bolts.push({
        line,
        material: mat,
        positions,
        active: false,
        age: 0,
        maxAge: 0.22
      });
    }

    const sparkGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    this.geometries.push(sparkGeo);
    this.materials.push(sparkMat);
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.sparkMesh.frustumCulled = false;
    this.group.add(this.sparkMesh);

    for (let i = 0; i < MAX_SPARKS; i += 1) {
      this.sparks.push({
        active: false,
        age: 0,
        maxAge: 0.35,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0
      });
      this.sparkDummy.position.set(0, -50, 0);
      this.sparkDummy.scale.set(0, 0, 0);
      this.sparkDummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.sparkDummy.matrix);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  public spawnRing(
    x: number,
    y: number,
    z: number,
    startScale: number,
    endScale: number,
    durationSec: number,
    colorHex = 0x38bdf8
  ): void {
    const slot = this.rings.find((r) => !r.active) ?? this.rings[0];
    if (!slot) return;
    slot.active = true;
    slot.age = 0;
    slot.maxAge = Math.max(0.08, durationSec);
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.material.color.setHex(colorHex);
    slot.material.opacity = 0.85;
    slot.mesh.position.set(x, y + 0.06, z);
    slot.mesh.scale.set(startScale, 1, startScale);
    slot.mesh.visible = true;
  }

  public spawnLightningBolt(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    colorHex = 0x7dd3fc,
    durationSec = 0.22
  ): void {
    const slot = this.bolts.find((b) => !b.active) ?? this.bolts[0];
    if (!slot) return;

    slot.active = true;
    slot.age = 0;
    slot.maxAge = durationSec;
    slot.material.color.setHex(colorHex);
    slot.material.opacity = 1;

    const p = slot.positions;
    for (let i = 0; i < 5; i += 1) {
      const t = i / 4;
      const jitter = i === 0 || i === 4 ? 0 : 0.48;
      p[i * 3] = x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter;
      p[i * 3 + 1] = y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter * 0.8;
      p[i * 3 + 2] = z1 + (z2 - z1) * t + (Math.random() - 0.5) * jitter;
    }

    const attr = slot.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    slot.line.visible = true;
  }

  public spawnSparks(x: number, y: number, z: number, count = 8, speed = 5.5): void {
    let spawned = 0;
    for (let i = 0; i < MAX_SPARKS && spawned < count; i += 1) {
      const s = this.sparks[i];
      if (!s || s.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.5 + Math.random() * 0.7);
      s.active = true;
      s.age = 0;
      s.maxAge = 0.24 + Math.random() * 0.16;
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = Math.cos(angle) * spd;
      s.vy = 2.0 + Math.random() * 4.0;
      s.vz = Math.sin(angle) * spd;
      s.scale = 0.8 + Math.random() * 0.8;
      spawned += 1;
    }
  }

  public update(dt: number): void {
    for (const r of this.rings) {
      if (!r.active) continue;
      r.age += dt;
      const t = Math.min(1, r.age / r.maxAge);
      const scale = r.startScale + (r.endScale - r.startScale) * t;
      r.mesh.scale.set(scale, 1, scale);
      r.material.opacity = (1 - t) * 0.85;
      if (r.age >= r.maxAge) {
        r.active = false;
        r.mesh.visible = false;
      }
    }

    for (const b of this.bolts) {
      if (!b.active) continue;
      b.age += dt;
      const t = Math.min(1, b.age / b.maxAge);
      b.material.opacity = 1 - t;
      if (b.age >= b.maxAge) {
        b.active = false;
        b.line.visible = false;
      }
    }

    let anySparkUpdated = false;
    for (let i = 0; i < MAX_SPARKS; i += 1) {
      const s = this.sparks[i];
      if (!s || !s.active) continue;
      anySparkUpdated = true;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        this.sparkDummy.position.set(0, -50, 0);
        this.sparkDummy.scale.set(0, 0, 0);
      } else {
        s.vy -= 14 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        const shrink = s.scale * (1 - s.age / s.maxAge);
        this.sparkDummy.position.set(s.x, s.y, s.z);
        this.sparkDummy.scale.set(shrink, shrink, shrink);
      }
      this.sparkDummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.sparkDummy.matrix);
    }
    if (anySparkUpdated) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
