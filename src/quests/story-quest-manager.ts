import * as THREE from 'three';
import { LOI_VU_STORY_QUESTS, type StoryQuestData } from '../data/game-data';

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
 * Quản lý các nhiệm vụ cốt truyện từ file JSON (Giải cứu, Rượt đuổi, Giải đố, Trùm).
 */
export class StoryQuestManager {
  public readonly group = new THREE.Group();

  private readonly beaconMesh: THREE.Mesh;
  private readonly nodesGroup = new THREE.Group();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private questIndex = 0; // 0..4 = NV1..NV5, 5 = hoàn thành chuỗi Lôi Vũ
  private activeQuestStarted = false;
  private nodes: NodeVisual[] = [];
  private nextPuzzleStep = 1;
  private animTime = 0;

  public constructor(initialIndex = 0) {
    this.questIndex = Math.min(LOI_VU_STORY_QUESTS.length, Math.max(0, initialIndex));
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
  }

  public getQuestIndex(): number {
    return this.questIndex;
  }

  public getCurrentQuest(): StoryQuestData | null {
    return LOI_VU_STORY_QUESTS[this.questIndex] ?? null;
  }

  public isActiveQuestStarted(): boolean {
    return this.activeQuestStarted;
  }

  public setQuestIndex(index: number): void {
    this.questIndex = Math.min(LOI_VU_STORY_QUESTS.length, Math.max(0, index));
    this.activeQuestStarted = false;
    this.clearNodes();
    this.beaconMesh.visible = false;
  }

  private clearNodes(): void {
    for (const n of this.nodes) {
      this.nodesGroup.remove(n.mesh);
      n.mesh.geometry.dispose();
      n.mat.dispose();
    }
    this.nodes = [];
    this.nextPuzzleStep = 1;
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
    }

    return q;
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
          // Bấm sai thứ tự -> đặt lại sạch để không bị kẹt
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
    this.questIndex = Math.min(LOI_VU_STORY_QUESTS.length, this.questIndex + 1);
    return this.questIndex;
  }

  public update(
    dt: number,
    px: number,
    pz: number,
    runnerPos: { readonly x: number; readonly z: number } | null
  ): StoryHudPrompt {
    this.animTime += dt;
    const q = this.getCurrentQuest();
    if (!q) {
      this.beaconMesh.visible = false;
      return {
        objectiveText: 'Đã hoàn thành chuỗi cốt truyện Lôi Vũ!',
        subText: 'Bạn có thể khám phá tự do hoặc dùng Debug để chơi lại từng nhiệm vụ.',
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
        objectiveText: `NV ${q.order}/5 (Lôi Vũ): ${q.title}`,
        subText: `Địa điểm: ${q.locationName} (cách ${dist} m) — Bấm Bắt đầu`,
        actionButtonLabel: 'Bắt đầu NV',
        markerX: q.targetX,
        markerZ: q.targetZ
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
        objectiveText: `NV 2/5: Giải cứu kỹ sư (${this.nodes.length - remaining.length}/${this.nodes.length})`,
        subText: nearAny
          ? `Bấm "Giải cứu" để mở lồng cho ${nearAny.label}!`
          : nearest
            ? `Tới lồng ${nearest.label} (cách ${Math.round(Math.hypot(px - nearest.x, pz - nearest.z))} m)`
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
        subText: `Đuổi theo và tiêu diệt trước khi nó chạy tới Rừng (cách ${Math.round(Math.hypot(px - mx, pz - mz))} m)`,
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
        objectiveText: `NV 4/5: Kích hoạt Trụ Sét ${this.nextPuzzleStep}/3`,
        subText: nearAny
          ? `Bấm để kích hoạt ${nearAny.label} (đúng thứ tự 1 → 2 → 3)`
          : targetNode
            ? `Đi tới ${targetNode.label} (cách ${Math.round(Math.hypot(px - targetNode.x, pz - targetNode.z))} m)`
            : 'Hoàn tất giải đố!',
        actionButtonLabel: nearAny ? `Kích hoạt Trụ ${nearAny.orderOrIndex}` : null,
        markerX: targetNode ? targetNode.x : q.targetX,
        markerZ: targetNode ? targetNode.z : q.targetZ
      };
    }

    // boss
    this.beaconMesh.visible = false;
    return {
      objectiveText: 'NV 5/5 (Trùm): Lôi Quái Hư Không',
      subText: 'Né các vòng sét đỏ và hạ gục Lôi Quái Hư Không!',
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
