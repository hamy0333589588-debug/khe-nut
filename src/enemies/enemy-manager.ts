import * as THREE from 'three';
import { ENEMIES_DATA, parseHexColor, type EnemyArchetypeData, type EnemyTypeId } from '../data/game-data';
import type { SpatialTarget } from '../combat/combat-math';

export const MAX_ACTIVE_ENEMIES = 8;
const MAX_PROJECTILES = 16;

export type EnemyAiState = 'chase' | 'telegraph' | 'recover';

export interface ActiveEnemy extends SpatialTarget {
  readonly index: number;
  readonly type: EnemyTypeId;
  readonly archetype: EnemyArchetypeData;
  readonly group: THREE.Group;
  readonly hpFillMesh: THREE.Mesh;
  readonly telegraphMesh: THREE.Mesh;
  readonly telegraphMat: THREE.MeshBasicMaterial;
  readonly bodyMat: THREE.MeshLambertMaterial;
  x: number;
  y: number;
  z: number;
  alive: boolean;
  hp: number;
  maxHp: number;
  vx: number;
  vz: number;
  yaw: number;
  aiState: EnemyAiState;
  stateTimer: number;
  cooldownTimer: number;
  slowTimer: number;
  slowFactor: number;
  flashTimer: number;
  lockedMark: boolean;
  bossPhase: 1 | 2;
  bossAoeX: number;
  bossAoeZ: number;
  bossUsingAoe: boolean;
}

interface EnemyProjectile {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  radius: number;
  age: number;
  maxAge: number;
}

export interface EnemyUpdateEvents {
  readonly playerDamaged: number;
  readonly objectiveDamaged: number;
  readonly killedEnemies: Array<{ readonly id: string; readonly xp: number; readonly x: number; readonly y: number; readonly z: number }>;
  readonly runnerEscaped: boolean;
  readonly bossEnteredPhase2: boolean;
}

export interface StoneBarrierObstacle {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

/**
 * Quản lý quái vật (tối đa 8 con cùng lúc) và đạn bắn xa bằng Object Pool
 * để giữ FPS ổn định >= 30 trên iPhone X.
 */
export class EnemyManager {
  public readonly group = new THREE.Group();

  private readonly enemies: ActiveEnemy[] = [];
  private readonly projectiles: EnemyProjectile[] = [];
  private readonly projectileMesh: THREE.InstancedMesh;
  private readonly lockRing: THREE.Mesh;
  private readonly dummy = new THREE.Object3D();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private nextSpawnUid = 1;

  public constructor() {
    this.group.name = 'EnemyManager';

    // Vòng khóa mục tiêu màu vàng kim xoay dưới chân quái đang khóa
    const lockGeo = new THREE.RingGeometry(0.75, 0.96, 20);
    lockGeo.rotateX(-Math.PI / 2);
    const lockMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    this.geometries.push(lockGeo);
    this.materials.push(lockMat);
    this.lockRing = new THREE.Mesh(lockGeo, lockMat);
    this.lockRing.visible = false;
    this.group.add(this.lockRing);

    // Pool đạn bắn xa (1 InstancedMesh cho tối đa 16 viên đạn)
    const projGeo = new THREE.OctahedronGeometry(0.32, 0);
    const projMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    this.geometries.push(projGeo);
    this.materials.push(projMat);
    this.projectileMesh = new THREE.InstancedMesh(projGeo, projMat, MAX_PROJECTILES);
    this.projectileMesh.frustumCulled = false;
    this.group.add(this.projectileMesh);

    for (let i = 0; i < MAX_PROJECTILES; i += 1) {
      this.projectiles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vz: 0,
        damage: 16,
        radius: 0.42,
        age: 0,
        maxAge: 2.6
      });
      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.projectileMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.projectileMesh.instanceMatrix.needsUpdate = true;
  }

  public getEnemies(): readonly ActiveEnemy[] {
    return this.enemies;
  }

  public getAliveCount(): number {
    let count = 0;
    for (const e of this.enemies) {
      if (e.alive) count += 1;
    }
    return count;
  }

  public clearAll(): void {
    for (const e of this.enemies) {
      this.group.remove(e.group);
      e.telegraphMat.dispose();
      e.bodyMat.dispose();
    }
    this.enemies.length = 0;
    this.lockRing.visible = false;

    for (let i = 0; i < MAX_PROJECTILES; i += 1) {
      const p = this.projectiles[i];
      if (p) p.active = false;
      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.projectileMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.projectileMesh.instanceMatrix.needsUpdate = true;
  }

  public spawnEnemy(type: EnemyTypeId, x: number, z: number): ActiveEnemy | null {
    if (this.getAliveCount() >= MAX_ACTIVE_ENEMIES) {
      return null;
    }

    const archetype = ENEMIES_DATA[type];
    const enemyGroup = new THREE.Group();
    enemyGroup.position.set(x, 0.16, z);

    const bodyColor = parseHexColor(archetype.colorHex);
    const accentColor = parseHexColor(archetype.accentHex);

    const bodyMat = new THREE.MeshLambertMaterial({ color: bodyColor });
    const accentMat = new THREE.MeshBasicMaterial({ color: accentColor });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e1b4b });
    this.materials.push(accentMat, darkMat);

    if (type === 'melee_rusher' || type === 'forest_ambusher') {
      const isAmbush = type === 'forest_ambusher';
      const torsoGeo = new THREE.BoxGeometry(isAmbush ? 0.78 : 0.86, isAmbush ? 0.82 : 1.05, isAmbush ? 0.92 : 0.62);
      const headGeo = new THREE.BoxGeometry(0.46, 0.42, 0.46);
      const eyeGeo = new THREE.BoxGeometry(0.36, 0.11, 0.08);
      const clawGeo = new THREE.BoxGeometry(0.2, 0.55, 0.35);
      this.geometries.push(torsoGeo, headGeo, eyeGeo, clawGeo);

      const torso = new THREE.Mesh(torsoGeo, bodyMat);
      torso.position.y = isAmbush ? 0.75 : 0.85;
      const head = new THREE.Mesh(headGeo, darkMat);
      head.position.set(0, isAmbush ? 1.28 : 1.56, isAmbush ? 0.25 : 0);
      const eye = new THREE.Mesh(eyeGeo, accentMat);
      eye.position.set(0, isAmbush ? 1.3 : 1.58, isAmbush ? 0.48 : 0.22);
      const leftClaw = new THREE.Mesh(clawGeo, accentMat);
      leftClaw.position.set(0.54, 0.78, 0.32);
      const rightClaw = new THREE.Mesh(clawGeo, accentMat);
      rightClaw.position.set(-0.54, 0.78, 0.32);
      enemyGroup.add(torso, head, eye, leftClaw, rightClaw);
    } else if (type === 'thief_runner') {
      const torsoGeo = new THREE.BoxGeometry(0.68, 0.9, 0.52);
      const headGeo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
      const packGeo = new THREE.OctahedronGeometry(0.36, 0);
      this.geometries.push(torsoGeo, headGeo, packGeo);

      const torso = new THREE.Mesh(torsoGeo, bodyMat);
      torso.position.y = 0.75;
      const head = new THREE.Mesh(headGeo, darkMat);
      head.position.y = 1.42;
      const pack = new THREE.Mesh(packGeo, accentMat);
      pack.position.set(0, 1.05, -0.38); // Lõi điện bị cướp sau lưng
      enemyGroup.add(torso, head, pack);
    } else if (type === 'boss_loi_quai' || type === 'boss_cu_thu' || type === 'boss_ung_co_gioi') {
      const isIce = type === 'boss_cu_thu';
      const isEagle = type === 'boss_ung_co_gioi';
      const torsoGeo = new THREE.BoxGeometry(isIce ? 1.95 : 1.65, isIce ? 2.2 : 2.0, isIce ? 1.35 : 1.15);
      const headGeo = new THREE.OctahedronGeometry(isIce ? 0.72 : 0.62, 0);
      const wingGeo = new THREE.BoxGeometry(isEagle ? 0.55 : 0.35, isEagle ? 2.2 : 1.75, 0.45);
      const coreGeo = new THREE.OctahedronGeometry(0.38, 0);
      this.geometries.push(torsoGeo, headGeo, wingGeo, coreGeo);

      const torso = new THREE.Mesh(torsoGeo, bodyMat);
      torso.position.y = isEagle ? 2.05 : 1.55;
      const head = new THREE.Mesh(headGeo, darkMat);
      head.position.y = isEagle ? 3.45 : 3.05;
      const leftWing = new THREE.Mesh(wingGeo, accentMat);
      leftWing.position.set(1.35, isEagle ? 2.4 : 1.9, -0.2);
      leftWing.rotation.z = isEagle ? -0.65 : -0.35;
      const rightWing = new THREE.Mesh(wingGeo, accentMat);
      rightWing.position.set(-1.35, isEagle ? 2.4 : 1.9, -0.2);
      rightWing.rotation.z = isEagle ? 0.65 : 0.35;
      const core = new THREE.Mesh(coreGeo, accentMat);
      core.position.set(0, isEagle ? 2.15 : 1.7, 0.72);
      enemyGroup.add(torso, head, leftWing, rightWing, core);
    } else {
      // Pháp Sư Hư Không bay lơ lửng nhẹ, có trượng & lõi sáng
      const robeGeo = new THREE.ConeGeometry(0.52, 1.35, 6);
      const headGeo = new THREE.OctahedronGeometry(0.34, 0);
      const orbGeo = new THREE.OctahedronGeometry(0.2, 0);
      this.geometries.push(robeGeo, headGeo, orbGeo);

      const robe = new THREE.Mesh(robeGeo, bodyMat);
      robe.position.y = 1.05;
      const head = new THREE.Mesh(headGeo, darkMat);
      head.position.y = 1.9;
      const orb = new THREE.Mesh(orbGeo, accentMat);
      orb.position.set(0.48, 1.35, 0.32);
      enemyGroup.add(robe, head, orb);
    }

    // Thanh máu gọn trên đầu quái
    const hpBgGeo = new THREE.PlaneGeometry(1.1, 0.14);
    const hpBgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide });
    const hpFillGeo = new THREE.PlaneGeometry(1.04, 0.09);
    const hpFillMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });
    this.geometries.push(hpBgGeo, hpFillGeo);
    this.materials.push(hpBgMat, hpFillMat);

    const hpBg = new THREE.Mesh(hpBgGeo, hpBgMat);
    hpBg.position.set(0, 2.35, 0);
    const hpFill = new THREE.Mesh(hpFillGeo, hpFillMat);
    hpFill.position.set(0, 2.35, 0.01);
    enemyGroup.add(hpBg, hpFill);

    // Vòng cảnh báo đỏ dưới chân / hướng bắn trước khi quái ra đòn
    const teleGeo =
      type === 'melee_rusher' ||
      type === 'forest_ambusher' ||
      type === 'thief_runner' ||
      type === 'boss_loi_quai' ||
      type === 'boss_cu_thu' ||
      type === 'boss_ung_co_gioi'
        ? new THREE.RingGeometry(0.2, archetype.hitRadius ?? 2.2, 24)
        : new THREE.PlaneGeometry(0.24, 12.0);
    teleGeo.rotateX(-Math.PI / 2);
    if (type === 'ranged_caster') {
      teleGeo.translate(0, 0, 6.0);
    }
    this.geometries.push(teleGeo);

    const telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const telegraphMesh = new THREE.Mesh(teleGeo, telegraphMat);
    telegraphMesh.position.y = 0.08;
    telegraphMesh.visible = false;
    enemyGroup.add(telegraphMesh);

    this.group.add(enemyGroup);

    const id = `enemy_${this.nextSpawnUid++}`;
    const enemy: ActiveEnemy = {
      id,
      index: this.enemies.length,
      type,
      archetype,
      group: enemyGroup,
      hpFillMesh: hpFill,
      telegraphMesh,
      telegraphMat,
      bodyMat,
      x,
      y: 0.16,
      z,
      alive: true,
      hp: archetype.maxHp,
      maxHp: archetype.maxHp,
      vx: 0,
      vz: 0,
      yaw: 0,
      aiState: 'chase',
      stateTimer: 0,
      cooldownTimer: 0.6 + Math.random() * 0.5,
      slowTimer: 0,
      slowFactor: 1,
      flashTimer: 0,
      lockedMark: false,
      bossPhase: 1,
      bossAoeX: x,
      bossAoeZ: z,
      bossUsingAoe: false
    };
    this.enemies.push(enemy);
    return enemy;
  }

  public getActiveBossSnapshot(): {
    readonly name: string;
    readonly hp: number;
    readonly maxHp: number;
    readonly phase: 1 | 2;
  } | null {
    const boss = this.enemies.find(
      (e) =>
        e.alive &&
        (e.type === 'boss_loi_quai' || e.type === 'boss_cu_thu' || e.type === 'boss_ung_co_gioi')
    );
    if (!boss) return null;
    return {
      name: boss.archetype.name,
      hp: boss.hp,
      maxHp: boss.maxHp,
      phase: boss.bossPhase
    };
  }

  public setBossToPhase2(): void {
    const boss = this.enemies.find(
      (e) =>
        e.alive &&
        (e.type === 'boss_loi_quai' || e.type === 'boss_cu_thu' || e.type === 'boss_ung_co_gioi')
    );
    if (!boss) return;
    boss.bossPhase = 2;
    boss.hp = Math.round(boss.maxHp * 0.5);
    const ratio = boss.hp / boss.maxHp;
    boss.hpFillMesh.scale.x = Math.max(0.001, ratio);
    boss.hpFillMesh.position.x = -(1 - ratio) * 0.52;
  }

  public applyDamage(
    enemy: ActiveEnemy,
    damage: number,
    knockbackX = 0,
    knockbackZ = 0
  ): { readonly dealt: number; readonly killed: boolean } {
    if (!enemy.alive) {
      return { dealt: 0, killed: false };
    }
    const dealt = Math.max(1, Math.round(damage));
    enemy.hp = Math.max(0, enemy.hp - dealt);
    enemy.flashTimer = 0.12;
    enemy.vx += knockbackX;
    enemy.vz += knockbackZ;

    const ratio = enemy.hp / enemy.maxHp;
    enemy.hpFillMesh.scale.x = Math.max(0.001, ratio);
    enemy.hpFillMesh.position.x = -(1 - ratio) * 0.52;

    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.group.visible = false;
      enemy.telegraphMesh.visible = false;
      return { dealt, killed: true };
    }
    return { dealt, killed: false };
  }

  public applySlow(enemy: ActiveEnemy, slowFactor: number, durationSec: number): void {
    if (!enemy.alive) return;
    enemy.slowFactor = Math.min(enemy.slowFactor, slowFactor);
    enemy.slowTimer = Math.max(enemy.slowTimer, durationSec);
  }

  private spawnProjectile(x: number, y: number, z: number, dirX: number, dirZ: number, damage: number, speed: number): void {
    const slot = this.projectiles.find((p) => !p.active) ?? this.projectiles[0];
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = dirX * speed;
    slot.vz = dirZ * speed;
    slot.damage = damage;
    slot.age = 0;
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerInvulnerable: boolean,
    cameraYaw: number,
    lockedTargetId: string | null,
    barrier: StoneBarrierObstacle | null = null,
    objectiveTarget: { readonly x: number; readonly z: number } | null = null
  ): EnemyUpdateEvents {
    let playerDamaged = 0;
    let objectiveDamaged = 0;
    const killedEnemies: EnemyUpdateEvents['killedEnemies'] = [];
    let runnerEscaped = false;
    let bossEnteredPhase2 = false;

    let lockedEnemy: ActiveEnemy | null = null;

    for (const e of this.enemies) {
      if (!e.alive) continue;

      if (e.id === lockedTargetId) {
        lockedEnemy = e;
      }

      // Nhấp nháy trắng khi trúng đòn
      if (e.flashTimer > 0) {
        e.flashTimer = Math.max(0, e.flashTimer - dt);
        e.bodyMat.emissive.setHex(e.flashTimer > 0 ? 0x94a3b8 : 0x000000);
      }

      if (e.slowTimer > 0) {
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.slowTimer <= 0) {
          e.slowFactor = 1;
        }
      }

      // Thanh máu luôn hướng về camera
      e.hpFillMesh.parent?.children.forEach((child) => {
        if (child === e.hpFillMesh || child.position.y > 2.2) {
          child.rotation.y = cameraYaw - e.yaw;
        }
      });

      let targetX = playerX;
      let targetZ = playerZ;
      let targetingObjective = false;
      if (objectiveTarget) {
        const dp = Math.hypot(playerX - e.x, playerZ - e.z);
        const doj = Math.hypot(objectiveTarget.x - e.x, objectiveTarget.z - e.z);
        if (doj < dp * 0.9 || dp > 9) {
          targetX = objectiveTarget.x;
          targetZ = objectiveTarget.z;
          targetingObjective = true;
        }
      }

      const dx = targetX - e.x;
      const dz = targetZ - e.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const dirX = dx / dist;
      const dirZ = dz / dist;

      // Giảm dần lực đẩy lùi
      e.vx *= Math.exp(-9 * dt);
      e.vz *= Math.exp(-9 * dt);

      e.cooldownTimer = Math.max(0, e.cooldownTimer - dt);

      if ((e.type === 'boss_loi_quai' || e.type === 'boss_cu_thu' || e.type === 'boss_ung_co_gioi') && e.bossPhase === 1 && e.hp <= e.maxHp * 0.5) {
        e.bossPhase = 2;
        bossEnteredPhase2 = true;
      }

      if (e.aiState === 'chase') {
        e.yaw = Math.atan2(dirX, dirZ);
        e.telegraphMesh.visible = false;

        if (e.type === 'thief_runner') {
          // Kẻ Cắp Lõi Điện chạy trốn dọc trục đường về phía cổng Bắc (z = -155)
          const runSpeed = e.archetype.moveSpeed * e.slowFactor;
          const weaveX = Math.sin(e.z * 0.15) * 2.2;
          const tx = weaveX - e.x;
          const tz = -155 - e.z;
          const tLen = Math.hypot(tx, tz) || 1;
          e.yaw = Math.atan2(tx / tLen, tz / tLen);
          e.x += ((tx / tLen) * runSpeed + e.vx) * dt;
          e.z += ((tz / tLen) * runSpeed + e.vz) * dt;
          if (e.z <= -152) {
            runnerEscaped = true;
          }
        } else {
          const isBoss = e.type === 'boss_loi_quai' || e.type === 'boss_cu_thu' || e.type === 'boss_ung_co_gioi';
          const speed = e.archetype.moveSpeed * e.slowFactor * (isBoss && e.bossPhase === 2 ? 1.25 : 1);
          let moveFactor = 0;

          if (e.type === 'melee_rusher' || e.type === 'forest_ambusher') {
            if (dist > e.archetype.attackRange * 0.85) {
              moveFactor = 1;
            } else if (e.cooldownTimer <= 0) {
              e.aiState = 'telegraph';
              e.stateTimer = e.archetype.telegraphDuration;
              e.telegraphMesh.visible = true;
            }
          } else if (isBoss) {
            if (dist > 6.5) moveFactor = 1;
            if (e.cooldownTimer <= 0 && dist <= e.archetype.attackRange) {
              e.aiState = 'telegraph';
              e.bossUsingAoe = e.bossPhase === 2 || dist <= 5.5;
              e.stateTimer = e.bossUsingAoe ? 1.0 : 0.72;
              e.bossAoeX = playerX;
              e.bossAoeZ = playerZ;
              e.telegraphMesh.position.set(
                e.bossUsingAoe ? e.bossAoeX - e.x : 0,
                0.08,
                e.bossUsingAoe ? e.bossAoeZ - e.z : 0
              );
              e.telegraphMesh.visible = true;
            }
          } else {
            const minD = e.archetype.preferredMinDist ?? 7.5;
            const maxD = e.archetype.preferredMaxDist ?? 13.5;
            if (dist < minD) {
              moveFactor = -0.75;
            } else if (dist > maxD) {
              moveFactor = 1.0;
            }
            if (dist <= e.archetype.attackRange && e.cooldownTimer <= 0) {
              e.aiState = 'telegraph';
              e.stateTimer = e.archetype.telegraphDuration;
              e.telegraphMesh.visible = true;
            }
          }

          let sepX = 0;
          let sepZ = 0;
          for (const other of this.enemies) {
            if (other === e || !other.alive) continue;
            const sx = e.x - other.x;
            const sz = e.z - other.z;
            const sd = Math.hypot(sx, sz);
            if (sd > 0.01 && sd < 1.5) {
              const push = (1.5 - sd) * 2.2;
              sepX += (sx / sd) * push;
              sepZ += (sz / sd) * push;
            }
          }

          e.x += (dirX * speed * moveFactor + e.vx + sepX) * dt;
          e.z += (dirZ * speed * moveFactor + e.vz + sepZ) * dt;
        }
      } else if (e.aiState === 'telegraph') {
        e.stateTimer -= dt;
        const progress = 1 - Math.max(0, e.stateTimer / e.archetype.telegraphDuration);
        e.telegraphMat.opacity = 0.25 + progress * 0.65;

        if (e.type === 'ranged_caster') {
          // Theo dõi hướng mục tiêu trong nửa đầu báo đòn, khóa hướng ở nửa cuối để người chơi né được
          if (progress < 0.55) {
            e.yaw = Math.atan2(dirX, dirZ);
          }
        }

        e.x += e.vx * dt;
        e.z += e.vz * dt;

        if (e.stateTimer <= 0) {
          e.telegraphMesh.visible = false;
          e.cooldownTimer = e.archetype.attackCooldown;
          e.aiState = 'recover';
          e.stateTimer = 0.28;

          if (e.type === 'melee_rusher' || e.type === 'forest_ambusher') {
            const hitR = e.archetype.hitRadius ?? 2.25;
            if (dist <= hitR) {
              if (targetingObjective) {
                objectiveDamaged += e.archetype.damage;
              } else if (Math.abs(playerY - e.y) < 2.2 && !playerInvulnerable) {
                playerDamaged += e.archetype.damage;
              }
            }
          } else if (e.type === 'boss_loi_quai' || e.type === 'boss_cu_thu' || e.type === 'boss_ung_co_gioi') {
            if (e.bossUsingAoe) {
              const aoeDist = Math.hypot(playerX - e.bossAoeX, playerZ - e.bossAoeZ);
              if (aoeDist <= (e.archetype.hitRadius ?? 5.5) && !playerInvulnerable) {
                playerDamaged += e.archetype.damage + (e.bossPhase === 2 ? 6 : 0);
              }
            } else {
              const shotDirX = Math.sin(e.yaw);
              const shotDirZ = Math.cos(e.yaw);
              this.spawnProjectile(
                e.x + shotDirX * 1.1,
                1.4,
                e.z + shotDirZ * 1.1,
                shotDirX,
                shotDirZ,
                e.archetype.damage,
                e.archetype.projectileSpeed ?? 15.0
              );
            }
            e.telegraphMesh.position.set(0, 0.08, 0);
          } else {
            const shotDirX = Math.sin(e.yaw);
            const shotDirZ = Math.cos(e.yaw);
            this.spawnProjectile(
              e.x + shotDirX * 0.7,
              1.15,
              e.z + shotDirZ * 0.7,
              shotDirX,
              shotDirZ,
              e.archetype.damage,
              e.archetype.projectileSpeed ?? 13.5
            );
          }
        }
      } else {
        // recover
        e.stateTimer -= dt;
        e.x += e.vx * dt;
        e.z += e.vz * dt;
        if (e.stateTimer <= 0) {
          e.aiState = 'chase';
        }
      }

      // Giữ quái trong khu vực Quảng trường & đẩy ra nếu chạm Tường Đá của Thạch Giáp
      if (barrier) {
        const bx = e.x - barrier.x;
        const bz = e.z - barrier.z;
        const bDist = Math.hypot(bx, bz) || 0.01;
        if (bDist < barrier.radius) {
          e.x = barrier.x + (bx / bDist) * barrier.radius;
          e.z = barrier.z + (bz / bDist) * barrier.radius;
        }
      }
      e.x = Math.max(-145, Math.min(145, e.x));
      e.z = Math.max(-395, Math.min(95, e.z));

      e.group.position.set(e.x, e.y, e.z);
      e.group.rotation.y = e.yaw;
    }

    // Cập nhật vòng khóa mục tiêu
    if (lockedEnemy && lockedEnemy.alive) {
      this.lockRing.visible = true;
      this.lockRing.position.set(lockedEnemy.x, lockedEnemy.y + 0.09, lockedEnemy.z);
      this.lockRing.rotation.z += dt * 3.0;
    } else {
      this.lockRing.visible = false;
    }

    // Cập nhật đạn bắn xa của quái
    let projDirty = false;
    for (let i = 0; i < MAX_PROJECTILES; i += 1) {
      const p = this.projectiles[i];
      if (!p || !p.active) continue;
      projDirty = true;
      p.age += dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;

      const hitDist = Math.hypot(p.x - playerX, p.z - playerZ);
      const hitPlayer = hitDist <= p.radius + 0.42 && playerY < 1.85;
      const hitBarrier =
        barrier !== null && Math.hypot(p.x - barrier.x, p.z - barrier.z) <= barrier.radius;

      if (hitBarrier) {
        p.active = false;
        this.dummy.position.set(0, -50, 0);
        this.dummy.scale.set(0, 0, 0);
      } else if (hitPlayer) {
        if (!playerInvulnerable) {
          playerDamaged += p.damage;
        }
        p.active = false;
        this.dummy.position.set(0, -50, 0);
        this.dummy.scale.set(0, 0, 0);
      } else if (p.age >= p.maxAge || Math.abs(p.x) > 45 || Math.abs(p.z) > 45) {
        p.active = false;
        this.dummy.position.set(0, -50, 0);
        this.dummy.scale.set(0, 0, 0);
      } else {
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.rotation.set(p.age * 6, p.age * 8, 0);
        this.dummy.scale.set(1, 1, 1);
      }
      this.dummy.updateMatrix();
      this.projectileMesh.setMatrixAt(i, this.dummy.matrix);
    }

    if (projDirty) {
      this.projectileMesh.instanceMatrix.needsUpdate = true;
    }

    return { playerDamaged, objectiveDamaged, killedEnemies, runnerEscaped, bossEnteredPhase2 };
  }

  public dispose(): void {
    this.clearAll();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
