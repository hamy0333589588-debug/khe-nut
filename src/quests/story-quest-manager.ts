import * as THREE from 'three';
import { HEROES_DATA, STORY_QUESTS_BY_HERO, type HeroId, type StoryQuestData } from '../data/game-data';

export interface StoryHudPrompt {
  readonly objectiveText: string;
  readonly subText: string;
  readonly actionButtonLabel: string | null;
  readonly markerX: number;
  readonly markerZ: number;
}

interface NodeVisual {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  readonly x: number;
  readonly z: number;
  readonly orderOrIndex: number;
  readonly label: string;
  done: boolean;
}

/**
 * Quản lý chuỗi 5 nhiệm vụ cốt truyện từ JSON cho từng anh hùng
 * (Tiêu diệt, Giải cứu, Rượt đuổi, Giải đố, Phòng thủ, Hộ tống, Trùm).
 */
export class StoryQuestManager {
  public readonly group = new THREE.Group();

  private readonly beaconMesh: THREE.Mesh;
  private readonly nodesGroup = new THREE.Group();
  private readonly objectiveMesh: THREE.Group;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private heroId: HeroId = 'loi_vu';
  private questIndex = 0; // 0..4 = NV1..NV5, 5 = đã hoàn thành chuỗi anh hùng hiện tại
  private activeQuestStarted = false;
  private nodes: NodeVisual[] = [];
  private nextPuzzleStep = 1;
  private animTime = 0;

  // Trạng thái Phòng thủ & Hộ tống
  private objHp = 240;
  private objMaxHp = 240;
  private objX = 0;
  private objZ = 0;
  private defenseTimeLeft = 45;
  private spawnIntervalTimer = 0;

  public constructor(initialHeroId: HeroId = 'loi_vu', initialIndex = 0) {
    this.heroId = initialHeroId;
    const list = STORY_QUESTS_BY_HERO[this.heroId];
    this.questIndex = Math.min(list.length, Math.max(0, initialIndex));
    this.group.name = 'StoryQuestObjects';
    this.group.add(this.nodesGroup);

    const beaconGeo = new THREE.CylinderGeometry(0.35, 0.9, 18, 8, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.geometries.push(beaconGeo);
    this.materials.push(beaconMat);
    this.beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    this.beaconMesh.position.y = 9;
    this.beaconMesh.visible = false;
    this.group.add(this.beaconMesh);

    // Khối 3D dùng chung cho Trú ẩn (Phòng thủ) hoặc Xe tiếp tế (Hộ tống)
    this.objectiveMesh = new THREE.Group();
    const cartGeo = new THREE.BoxGeometry(2.2, 1.4, 3.0);
    const cartMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
    const crystalGeo = new THREE.OctahedronGeometry(0.65, 0);
    const crystalMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.geometries.push(cartGeo, crystalGeo);
    this.materials.push(cartMat, crystalMat);

    const body = new THREE.Mesh(cartGeo, cartMat);
    body.position.y = 0.85;
    const core = new THREE.Mesh(crystalGeo, crystalMat);
    core.position.y = 2.1;
    this.objectiveMesh.add(body, core);
    this.objectiveMesh.visible = false;
    this.group.add(this.objectiveMesh);
  }

  public getHeroId(): HeroId {
    return this.heroId;
  }

  public getQuestIndex(): number {
    return this.questIndex;
  }

  public getCurrentQuest(): StoryQuestData | null {
    const list = STORY_QUESTS_BY_HERO[this.heroId];
    return list[this.questIndex] ?? null;
  }

  public isActiveQuestStarted(): boolean {
    return this.activeQuestStarted;
  }

  public setHeroAndIndex(heroId: HeroId, index: number): void {
    this.heroId = heroId;
    const list = STORY_QUESTS_BY_HERO[this.heroId];
    this.questIndex = Math.min(list.length, Math.max(0, index));
    this.activeQuestStarted = false;
    this.clearNodes();
    this.beaconMesh.visible = false;
    this.objectiveMesh.visible = false;
  }

  public setQuestIndex(index: number): void {
    this.setHeroAndIndex(this.heroId, index);
  }

  private clearNodes(): void {
    for (const n of this.nodes) {
      this.nodesGroup.remove(n.mesh);
      n.mesh.geometry.dispose();
      n.mat.dispose();
    }
    this.nodes = [];
    this.nextPuzzleStep = 1;
    this.objectiveMesh.visible = false;
  }

  public startCurrentStoryQuest(): StoryQuestData | null {
    const q = this.getCurrentQuest();
    if (!q) return null;
    this.activeQuestStarted = true;
    this.clearNodes();

    if (q.type === 'rescue' && q.rescueNodes) {
      for (let i = 0; i < q.rescueNodes.length; i += 1) {
        const rn = q.rescueNodes[i]!;
        const geo = new THREE.BoxGeometry(2.0, 2.6, 2.0);
        const mat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, wireframe: true });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(rn.x, 1.4, rn.z);
        this.nodesGroup.add(mesh);
        this.nodes.push({
          mesh,
          mat,
          x: rn.x,
          z: rn.z,
          orderOrIndex: i + 1,
          label: rn.label,
          done: false
        });
      }
    } else if (q.type === 'puzzle' && q.puzzleNodes) {
      this.nextPuzzleStep = 1;
      for (const pn of q.puzzleNodes) {
        const geo = new THREE.CylinderGeometry(0.65, 0.85, 3.6, 6);
        const mat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(pn.x, 1.8, pn.z);
        this.nodesGroup.add(mesh);
        this.nodes.push({
          mesh,
          mat,
          x: pn.x,
          z: pn.z,
          orderOrIndex: pn.step ?? 1,
          label: pn.label,
          done: false
        });
      }
    } else if (q.type === 'defense') {
      this.objMaxHp = q.defenseMaxHp ?? 240;
      this.objHp = this.objMaxHp;
      this.objX = q.targetX;
      this.objZ = q.targetZ;
      this.defenseTimeLeft = q.defenseDurationSec ?? 45;
      this.spawnIntervalTimer = 0.2;
      this.objectiveMesh.position.set(this.objX, 0.16, this.objZ);
      this.objectiveMesh.visible = true;
    } else if (q.type === 'escort' && q.escortStart) {
      this.objMaxHp = q.escortMaxHp ?? 260;
      this.objHp = this.objMaxHp;
      this.objX = q.escortStart.x;
      this.objZ = q.escortStart.z;
      this.spawnIntervalTimer = 1.5;
      this.objectiveMesh.position.set(this.objX, 0.16, this.objZ);
      this.objectiveMesh.visible = true;
    }

    return q;
  }

  public getObjectiveTarget(): { readonly x: number; readonly z: number } | null {
    const q = this.getCurrentQuest();
    if (!q || !this.activeQuestStarted) return null;
    if (q.type === 'defense' || q.type === 'escort') {
      return { x: this.objX, z: this.objZ };
    }
    return null;
  }

  public damageObjective(amount: number): boolean {
    if (amount <= 0) return false;
    this.objHp = Math.max(0, this.objHp - amount);
    return this.objHp <= 0;
  }

  public tickDefenseOrEscort(
    dt: number,
    px: number,
    pz: number
  ): { readonly completed: boolean; readonly spawnWaveNow: boolean } {
    const q = this.getCurrentQuest();
    if (!q || !this.activeQuestStarted) {
      return { completed: false, spawnWaveNow: false };
    }

    let spawnWaveNow = false;
    if (q.type === 'defense') {
      this.defenseTimeLeft = Math.max(0, this.defenseTimeLeft - dt);
      this.spawnIntervalTimer -= dt;
      if (this.spawnIntervalTimer <= 0 && this.defenseTimeLeft > 4) {
        this.spawnIntervalTimer = 11.0;
        spawnWaveNow = true;
      }
      return { completed: this.defenseTimeLeft <= 0, spawnWaveNow };
    }

    if (q.type === 'escort' && q.escortEnd) {
      const distPlayer = Math.hypot(px - this.objX, pz - this.objZ);
      // Xe tiến lên khi anh hùng đi hộ tống trong bán kính 15m
      if (distPlayer <= 15) {
        const dx = q.escortEnd.x - this.objX;
        const dz = q.escortEnd.z - this.objZ;
        const d = Math.hypot(dx, dz) || 1;
        const spd = q.escortSpeed ?? 3.4;
        const step = Math.min(d, spd * dt);
        this.objX += (dx / d) * step;
        this.objZ += (dz / d) * step;
        this.objectiveMesh.position.set(this.objX, 0.16, this.objZ);
      }

      this.spawnIntervalTimer -= dt;
      if (this.spawnIntervalTimer <= 0) {
        this.spawnIntervalTimer = 12.0;
        spawnWaveNow = true;
      }

      const distToEnd = Math.hypot(q.escortEnd.x - this.objX, q.escortEnd.z - this.objZ);
      return { completed: distToEnd <= 2.5, spawnWaveNow };
    }

    return { completed: false, spawnWaveNow: false };
  }

  public tryInteractNode(
    px: number,
    pz: number
  ):
    | { readonly kind: 'none' }
    | { readonly kind: 'rescue'; readonly label: string; readonly allDone: boolean }
    | { readonly kind: 'puzzle_ok'; readonly step: number; readonly allDone: boolean }
    | { readonly kind: 'puzzle_wrong'; readonly expectedStep: number } {
    const q = this.getCurrentQuest();
    if (!q || !this.activeQuestStarted) return { kind: 'none' };

    for (const node of this.nodes) {
      if (node.done) continue;
      if (Math.hypot(px - node.x, pz - node.z) <= 3.8) {
        if (q.type === 'rescue') {
          node.done = true;
          node.mat.color.setHex(0x4ade80);
          node.mesh.scale.set(0.4, 0.4, 0.4);
          const allDone = this.nodes.every((n) => n.done);
          return { kind: 'rescue', label: node.label, allDone };
        }
        if (q.type === 'puzzle') {
          if (node.orderOrIndex === this.nextPuzzleStep) {
            node.done = true;
            node.mat.color.setHex(0x38bdf8);
            this.nextPuzzleStep += 1;
            const allDone = this.nodes.every((n) => n.done);
            return { kind: 'puzzle_ok', step: node.orderOrIndex, allDone };
          }
          this.nextPuzzleStep = 1;
          for (const n of this.nodes) {
            n.done = false;
            n.mat.color.setHex(0xef4444);
          }
          return { kind: 'puzzle_wrong', expectedStep: 1 };
        }
      }
    }
    return { kind: 'none' };
  }

  public completeCurrentQuest(): number {
    this.clearNodes();
    this.activeQuestStarted = false;
    this.beaconMesh.visible = false;
    const list = STORY_QUESTS_BY_HERO[this.heroId];
    this.questIndex = Math.min(list.length, this.questIndex + 1);
    return this.questIndex;
  }

  public update(
    dt: number,
    px: number,
    pz: number,
    runnerPos: { readonly x: number; readonly z: number } | null
  ): StoryHudPrompt {
    this.animTime += dt;
    const heroName = HEROES_DATA[this.heroId].name;
    const q = this.getCurrentQuest();
    if (!q) {
      this.beaconMesh.visible = false;
      return {
        objectiveText: `Đã hoàn thành chuỗi cốt truyện ${heroName}!`,
        subText: 'Hãy đổi sang anh hùng khác tại Căn Cứ hoặc dùng Debug thử lại từng NV.',
        actionButtonLabel: null,
        markerX: px,
        markerZ: pz
      };
    }

    if (!this.activeQuestStarted) {
      this.beaconMesh.visible = true;
      this.beaconMesh.position.set(q.targetX, 9, q.targetZ);
      const dist = Math.round(Math.hypot(px - q.targetX, pz - q.targetZ));
      return {
        objectiveText: `NV ${q.order}/5 (${heroName}): ${q.title}`,
        subText: `Địa điểm: ${q.locationName} (cách ${dist} m) — Bấm Bắt đầu`,
        actionButtonLabel: 'Bắt đầu NV',
        markerX: q.targetX,
        markerZ: q.targetZ
      };
    }

    if (q.type === 'defense') {
      this.beaconMesh.visible = false;
      return {
        objectiveText: `NV ${q.order}/5: Bảo vệ dân (${Math.ceil(this.defenseTimeLeft)}s)`,
        subText: `Độ bền Trú ẩn: ${Math.ceil(this.objHp)}/${this.objMaxHp} HP`,
        actionButtonLabel: null,
        markerX: this.objX,
        markerZ: this.objZ
      };
    }

    if (q.type === 'escort' && q.escortEnd) {
      this.beaconMesh.visible = true;
      this.beaconMesh.position.set(q.escortEnd.x, 9, q.escortEnd.z);
      const remDist = Math.round(Math.hypot(q.escortEnd.x - this.objX, q.escortEnd.z - this.objZ));
      return {
        objectiveText: `NV ${q.order}/5: Hộ tống Xe Tiếp Tế (còn ${remDist}m)`,
        subText: `Máu Xe: ${Math.ceil(this.objHp)}/${this.objMaxHp} (Đi cạnh xe để xe chạy)`,
        actionButtonLabel: null,
        markerX: this.objX,
        markerZ: this.objZ
      };
    }

    if (q.type === 'rescue') {
      const remaining = this.nodes.filter((n) => !n.done);
      const nearest = remaining[0];
      const nearAny = remaining.find((n) => Math.hypot(px - n.x, pz - n.z) <= 3.8);
      if (nearest) {
        this.beaconMesh.visible = true;
        this.beaconMesh.position.set(nearest.x, 9, nearest.z);
      } else {
        this.beaconMesh.visible = false;
      }
      return {
        objectiveText: `NV ${q.order}/5: Giải cứu (${this.nodes.length - remaining.length}/${this.nodes.length})`,
        subText: nearAny
          ? `Bấm "Giải cứu" để cứu ${nearAny.label}!`
          : nearest
            ? `Tới chỗ ${nearest.label} (cách ${Math.round(Math.hypot(px - nearest.x, pz - nearest.z))} m)`
            : 'Đã cứu đủ!',
        actionButtonLabel: nearAny ? 'Giải cứu' : null,
        markerX: nearest ? nearest.x : q.targetX,
        markerZ: nearest ? nearest.z : q.targetZ
      };
    }

    if (q.type === 'chase') {
      const mx = runnerPos ? runnerPos.x : q.targetX;
      const mz = runnerPos ? runnerPos.z : q.targetZ;
      this.beaconMesh.visible = false;
      return {
        objectiveText: 'NV 3/5: Hạ Kẻ Cắp Lõi Điện',
        subText: `Đuổi theo và tiêu diệt trước khi nó tới Rừng (cách ${Math.round(Math.hypot(px - mx, pz - mz))} m)`,
        actionButtonLabel: null,
        markerX: mx,
        markerZ: mz
      };
    }

    if (q.type === 'puzzle') {
      const targetNode = this.nodes.find((n) => n.orderOrIndex === this.nextPuzzleStep);
      const nearAny = this.nodes.find((n) => !n.done && Math.hypot(px - n.x, pz - n.z) <= 3.8);
      if (targetNode) {
        this.beaconMesh.visible = true;
        this.beaconMesh.position.set(targetNode.x, 9, targetNode.z);
      } else {
        this.beaconMesh.visible = false;
      }
      return {
        objectiveText: `NV ${q.order}/5: Kích hoạt mốc ${this.nextPuzzleStep}/3`,
        subText: nearAny
          ? `Bấm kích hoạt ${nearAny.label} (thứ tự 1 → 2 → 3)`
          : targetNode
            ? `Đi tới ${targetNode.label} (cách ${Math.round(Math.hypot(px - targetNode.x, pz - targetNode.z))} m)`
            : 'Hoàn tất giải đố!',
        actionButtonLabel: nearAny ? `Kích hoạt ${nearAny.orderOrIndex}` : null,
        markerX: targetNode ? targetNode.x : q.targetX,
        markerZ: targetNode ? targetNode.z : q.targetZ
      };
    }

    this.beaconMesh.visible = false;
    return {
      objectiveText: `NV 5/5 (Trùm): ${q.title}`,
      subText: 'Né vòng đỏ báo đòn mạnh và hạ gục Trùm!',
      actionButtonLabel: null,
      markerX: q.targetX,
      markerZ: q.targetZ
    };
  }

  public dispose(): void {
    this.clearNodes();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
