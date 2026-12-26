import * as THREE from 'three';
import { FIRST_RIFT_QUEST, type EnemyTypeId } from '../data/game-data';
import type { FirstRiftQuestPhase } from '../save/save-system';

export interface QuestPromptInfo {
  readonly objectiveText: string;
  readonly subText: string;
  readonly actionButtonLabel: string | null;
}

/**
 * Quản lý nhiệm vụ "Khe Nứt Đầu Tiên":
 * 1. Nói chuyện với Bác Tư
 * 2. Đến Quảng trường Trung tâm
 * 3. Đánh 3 đợt quái (thua chơi lại từ đợt hiện tại)
 * 4. Đóng Khe Nứt
 * 5. Nhận thưởng
 */
export class FirstRiftQuestController {
  public readonly group = new THREE.Group();

  private phase: FirstRiftQuestPhase;
  private currentWave: number;

  private readonly npcMarker: THREE.Mesh;
  private readonly riftCore: THREE.Mesh;
  private readonly riftRing: THREE.Mesh;
  private readonly riftBeam: THREE.Mesh;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private animTime = 0;

  public constructor(initialPhase: FirstRiftQuestPhase, initialWave: number) {
    this.phase = initialPhase;
    this.currentWave = Math.min(3, Math.max(1, initialWave));
    this.group.name = 'FirstRiftQuestObjects';

    // Dựng NPC Bác Tư (áo bảo hộ vàng nghệ + mũ công nhân) tại điểm khởi đầu
    const npcGroup = new THREE.Group();
    npcGroup.position.set(FIRST_RIFT_QUEST.npc.x, 0.16, FIRST_RIFT_QUEST.npc.z);

    const npcCoatMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
    const npcPantsMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const npcSkinMat = new THREE.MeshLambertMaterial({ color: 0xfdba74 });
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    this.materials.push(npcCoatMat, npcPantsMat, npcSkinMat, markerMat);

    const legGeo = new THREE.BoxGeometry(0.36, 0.78, 0.24);
    const bodyGeo = new THREE.BoxGeometry(0.48, 0.62, 0.3);
    const headGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const hatGeo = new THREE.BoxGeometry(0.36, 0.12, 0.36);
    const markerGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.geometries.push(legGeo, bodyGeo, headGeo, hatGeo, markerGeo);

    const legs = new THREE.Mesh(legGeo, npcPantsMat);
    legs.position.y = 0.39;
    const body = new THREE.Mesh(bodyGeo, npcCoatMat);
    body.position.y = 1.09;
    const head = new THREE.Mesh(headGeo, npcSkinMat);
    head.position.y = 1.56;
    const hat = new THREE.Mesh(hatGeo, markerMat);
    hat.position.y = 1.76;

    this.npcMarker = new THREE.Mesh(markerGeo, markerMat);
    this.npcMarker.position.y = 2.35;

    npcGroup.add(legs, body, head, hat, this.npcMarker);
    this.group.add(npcGroup);

    // Dựng Khe Nứt giữa Quảng trường Trung tâm
    const riftGroup = new THREE.Group();
    riftGroup.position.set(FIRST_RIFT_QUEST.rift.x, 0.16, FIRST_RIFT_QUEST.rift.z);

    const coreGeo = new THREE.OctahedronGeometry(1.15, 0);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
    const ringGeo = new THREE.TorusGeometry(1.75, 0.14, 6, 18);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const beamGeo = new THREE.CylinderGeometry(0.45, 1.3, 18, 8, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.geometries.push(coreGeo, ringGeo, beamGeo);
    this.materials.push(coreMat, ringMat, beamMat);

    this.riftCore = new THREE.Mesh(coreGeo, coreMat);
    this.riftCore.position.y = 2.0;
    this.riftRing = new THREE.Mesh(ringGeo, ringMat);
    this.riftRing.position.y = 2.0;
    this.riftBeam = new THREE.Mesh(beamGeo, beamMat);
    this.riftBeam.position.y = 9.0;

    riftGroup.add(this.riftCore, this.riftRing, this.riftBeam);
    this.group.add(riftGroup);

    this.syncVisualVisibility();
  }

  public getPhase(): FirstRiftQuestPhase {
    return this.phase;
  }

  public getCurrentWave(): number {
    return this.currentWave;
  }

  public setState(phase: FirstRiftQuestPhase, wave: number): void {
    this.phase = phase;
    this.currentWave = Math.min(3, Math.max(1, wave));
    this.syncVisualVisibility();
  }

  public advanceToGoPlaza(): void {
    this.phase = 'go_plaza';
    this.currentWave = 1;
    this.syncVisualVisibility();
  }

  public startWaves(): Array<{ readonly type: EnemyTypeId; readonly x: number; readonly z: number }> {
    this.phase = 'combat_waves';
    this.syncVisualVisibility();
    return this.buildWaveSpawns(this.currentWave);
  }

  public advanceNextWave():
    | { readonly finishedAllWaves: false; readonly spawns: Array<{ readonly type: EnemyTypeId; readonly x: number; readonly z: number }> }
    | { readonly finishedAllWaves: true } {
    if (this.currentWave < FIRST_RIFT_QUEST.waves.length) {
      this.currentWave += 1;
      this.syncVisualVisibility();
      return {
        finishedAllWaves: false,
        spawns: this.buildWaveSpawns(this.currentWave)
      };
    }
    this.phase = 'close_rift';
    this.syncVisualVisibility();
    return { finishedAllWaves: true };
  }

  public completeQuest(): void {
    this.phase = 'completed';
    this.syncVisualVisibility();
  }

  public restartQuest(): void {
    this.phase = 'talk_npc';
    this.currentWave = 1;
    this.syncVisualVisibility();
  }

  public buildWaveSpawns(waveNumber: number): Array<{ readonly type: EnemyTypeId; readonly x: number; readonly z: number }> {
    const waveCfg = FIRST_RIFT_QUEST.waves.find((w) => w.wave === waveNumber) ?? FIRST_RIFT_QUEST.waves[0];
    if (!waveCfg) return [];

    const out: Array<{ readonly type: EnemyTypeId; readonly x: number; readonly z: number }> = [];
    const total = waveCfg.spawns.reduce((acc, s) => acc + s.count, 0);
    let idx = 0;

    for (const entry of waveCfg.spawns) {
      for (let c = 0; c < entry.count; c += 1) {
        const angle = (idx / Math.max(1, total)) * Math.PI * 2 + 0.35;
        const radius = entry.type === 'ranged_caster' ? 11.5 : 7.5;
        out.push({
          type: entry.type,
          x: FIRST_RIFT_QUEST.rift.x + Math.cos(angle) * radius,
          z: FIRST_RIFT_QUEST.rift.z + Math.sin(angle) * radius
        });
        idx += 1;
      }
    }
    return out;
  }

  private syncVisualVisibility(): void {
    this.npcMarker.visible = this.phase === 'talk_npc';
    const riftOpen = this.phase !== 'completed';
    this.riftCore.visible = riftOpen;
    this.riftRing.visible = riftOpen;
    this.riftBeam.visible = this.phase === 'go_plaza' || this.phase === 'close_rift';
  }

  public update(dt: number, playerX: number, playerZ: number, aliveEnemies: number): QuestPromptInfo {
    this.animTime += dt;

    if (this.npcMarker.visible) {
      this.npcMarker.position.y = 2.35 + Math.sin(this.animTime * 4) * 0.16;
      this.npcMarker.rotation.y += dt * 2.2;
    }

    if (this.riftCore.visible) {
      this.riftCore.rotation.y += dt * 1.8;
      this.riftCore.rotation.x += dt * 0.9;
      this.riftRing.rotation.z -= dt * 1.4;
      this.riftRing.rotation.y = Math.sin(this.animTime * 1.1) * 0.35;
    }

    const distToNpc = Math.hypot(playerX - FIRST_RIFT_QUEST.npc.x, playerZ - FIRST_RIFT_QUEST.npc.z);
    const distToRift = Math.hypot(playerX - FIRST_RIFT_QUEST.rift.x, playerZ - FIRST_RIFT_QUEST.rift.z);

    if (this.phase === 'talk_npc') {
      return {
        objectiveText: 'Nhiệm vụ: Nói chuyện với Bác Tư',
        subText:
          distToNpc <= FIRST_RIFT_QUEST.npc.interactRadius
            ? 'Bấm nút "Nói chuyện" để nhận tin khẩn!'
            : `Đi tới điểm đánh dấu vàng (cách ${Math.round(distToNpc)} m)`,
        actionButtonLabel: distToNpc <= FIRST_RIFT_QUEST.npc.interactRadius ? 'Nói chuyện' : null
      };
    }

    if (this.phase === 'go_plaza') {
      return {
        objectiveText: 'Nhiệm vụ: Tiến vào Quảng trường Trung tâm',
        subText: `Chạy tới Khe Nứt tím phía trước (cách ${Math.round(distToRift)} m)`,
        actionButtonLabel: null
      };
    }

    if (this.phase === 'combat_waves') {
      const waveCfg = FIRST_RIFT_QUEST.waves[this.currentWave - 1];
      return {
        objectiveText: waveCfg ? waveCfg.label : `Đợt ${this.currentWave}/3`,
        subText: `Tiêu diệt quái còn lại: ${aliveEnemies} con`,
        actionButtonLabel: null
      };
    }

    if (this.phase === 'close_rift') {
      return {
        objectiveText: 'Nhiệm vụ: Đóng Khe Nứt',
        subText:
          distToRift <= FIRST_RIFT_QUEST.rift.closeRadius
            ? 'Bấm "Đóng Khe Nứt" để phong ấn!'
            : `Lại gần tâm Khe Nứt tím (cách ${Math.round(distToRift)} m)`,
        actionButtonLabel: distToRift <= FIRST_RIFT_QUEST.rift.closeRadius ? 'Đóng Khe Nứt' : null
      };
    }

    return {
      objectiveText: 'Đã hoàn thành: Khe Nứt Đầu Tiên',
      subText: 'Tân Cảng tạm thời an toàn! Bạn có thể khám phá tự do.',
      actionButtonLabel: null
    };
  }

  public isPlayerArrivedAtPlaza(playerX: number, playerZ: number): boolean {
    const dist = Math.hypot(playerX - FIRST_RIFT_QUEST.rift.x, playerZ - FIRST_RIFT_QUEST.rift.z);
    return dist <= FIRST_RIFT_QUEST.rift.arrivalRadius;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
