import * as THREE from 'three';
import type { HeroId } from '../data/game-data';

export type HeroMotionState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'attack1'
  | 'attack2'
  | 'attack3'
  | 'dodge'
  | 'air_dash'
  | 'skill_cast'
  | 'charge_jump';

export interface HeroAnimationInput {
  readonly dt: number;
  readonly state: HeroMotionState;
  readonly horizontalSpeed: number;
  readonly verticalVelocity: number;
  readonly facingYaw: number;
  readonly justLanded: boolean;
  readonly groundShadowY: number;
  readonly invulnerable?: boolean;
  readonly armorShieldActive?: boolean;
}

interface HeroRig {
  readonly group: THREE.Group;
  readonly hips: THREE.Group;
  readonly torso: THREE.Group;
  readonly head: THREE.Group;
  readonly scarf: THREE.Group | null;
  readonly leftArm: THREE.Group;
  readonly leftForearm: THREE.Group;
  readonly rightArm: THREE.Group;
  readonly rightForearm: THREE.Group;
  readonly leftLeg: THREE.Group;
  readonly leftShin: THREE.Group;
  readonly rightLeg: THREE.Group;
  readonly rightShin: THREE.Group;
  readonly baseHipsY: number;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Bộ hình khối & khớp diễn hoạt đa anh hùng (Lôi Vũ, Thạch Giáp, và mở rộng tiếp trong GĐ 4B/4C).
 */
export class HeroAvatar {
  public readonly root = new THREE.Group();
  public readonly blobShadow: THREE.Mesh;

  private readonly rigs: Record<HeroId, HeroRig>;
  private readonly armorAuraMesh: THREE.Mesh;
  private activeHeroId: HeroId = 'loi_vu';

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private cycleTime = 0;
  private idleTime = 0;
  private landSquash = 0;

  public constructor(initialHero: HeroId = 'loi_vu') {
    this.root.name = 'PlayerHeroAvatar';
    this.activeHeroId = initialHero;

    this.rigs = {
      loi_vu: this.buildLoiVuRig(),
      thach_giap: this.buildThachGiapRig(),
      da_yen: this.buildDaYenRig()
    };

    this.root.add(this.rigs.loi_vu.group, this.rigs.thach_giap.group, this.rigs.da_yen.group);

    // Vòng khiên khoáng thạch hổ phách hiển thị khi Thạch Giáp bật Giáp Nham
    const auraGeo = new THREE.RingGeometry(0.7, 0.95, 20);
    auraGeo.rotateX(-Math.PI / 2);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.geometries.push(auraGeo);
    this.materials.push(auraMat);
    this.armorAuraMesh = new THREE.Mesh(auraGeo, auraMat);
    this.armorAuraMesh.position.y = 0.08;
    this.armorAuraMesh.visible = false;
    this.root.add(this.armorAuraMesh);

    const shadowGeo = new THREE.CircleGeometry(0.5, 16);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x050814,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this.geometries.push(shadowGeo);
    this.materials.push(shadowMat);
    this.blobShadow = new THREE.Mesh(shadowGeo, shadowMat);

    this.setHero(initialHero);
  }

  private makeBox(
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    offsetY = 0,
    offsetZ = 0
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    this.geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, offsetY, offsetZ);
    mesh.castShadow = true;
    return mesh;
  }

  private buildLoiVuRig(): HeroRig {
    const group = new THREE.Group();
    const hips = new THREE.Group();
    const torso = new THREE.Group();
    const head = new THREE.Group();
    const scarf = new THREE.Group();
    const leftArm = new THREE.Group();
    const leftForearm = new THREE.Group();
    const rightArm = new THREE.Group();
    const rightForearm = new THREE.Group();
    const leftLeg = new THREE.Group();
    const leftShin = new THREE.Group();
    const rightLeg = new THREE.Group();
    const rightShin = new THREE.Group();

    const jacketMat = new THREE.MeshLambertMaterial({ color: 0x0ea5e9 });
    const suitDarkMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
    const shoulderArcMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xfdba74 });
    const arcGlowMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    const scarfMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
    this.materials.push(jacketMat, suitDarkMat, shoulderArcMat, skinMat, arcGlowMat, scarfMat);

    hips.position.set(0, 0.92, 0);
    group.add(hips);
    hips.add(this.makeBox(0.38, 0.18, 0.24, suitDarkMat, 0, 0));

    torso.position.set(0, 0.08, 0);
    hips.add(torso);
    torso.add(this.makeBox(0.46, 0.5, 0.28, jacketMat, 0.26, 0));
    torso.add(this.makeBox(0.16, 0.16, 0.05, arcGlowMat, 0.3, 0.145));
    torso.add(this.makeBox(0.42, 0.07, 0.27, arcGlowMat, 0.04, 0));

    const leftPad = this.makeBox(0.18, 0.11, 0.25, shoulderArcMat, 0.51, 0);
    leftPad.position.x = 0.29;
    leftPad.rotation.z = -0.18;
    const rightPad = this.makeBox(0.18, 0.11, 0.25, shoulderArcMat, 0.51, 0);
    rightPad.position.x = -0.29;
    rightPad.rotation.z = 0.18;
    torso.add(leftPad, rightPad);

    scarf.position.set(0, 0.48, -0.14);
    scarf.add(
      this.makeBox(0.3, 0.58, 0.05, scarfMat, -0.26, -0.04),
      this.makeBox(0.18, 0.16, 0.055, arcGlowMat, -0.52, -0.04)
    );
    torso.add(scarf);

    head.position.set(0, 0.55, 0);
    head.add(
      this.makeBox(0.28, 0.3, 0.28, skinMat, 0.16, 0),
      this.makeBox(0.31, 0.13, 0.31, suitDarkMat, 0.28, -0.01),
      this.makeBox(0.14, 0.09, 0.24, jacketMat, 0.35, -0.03),
      this.makeBox(0.27, 0.09, 0.05, arcGlowMat, 0.18, 0.138)
    );
    torso.add(head);

    leftArm.position.set(0.31, 0.45, 0);
    leftArm.add(this.makeBox(0.14, 0.28, 0.14, jacketMat, -0.13, 0));
    leftForearm.position.set(0, -0.26, 0);
    leftForearm.add(
      this.makeBox(0.13, 0.26, 0.13, suitDarkMat, -0.13, 0),
      this.makeBox(0.145, 0.07, 0.145, arcGlowMat, -0.22, 0)
    );
    leftArm.add(leftForearm);
    torso.add(leftArm);

    rightArm.position.set(-0.31, 0.45, 0);
    rightArm.add(this.makeBox(0.14, 0.28, 0.14, jacketMat, -0.13, 0));
    rightForearm.position.set(0, -0.26, 0);
    rightForearm.add(
      this.makeBox(0.13, 0.26, 0.13, suitDarkMat, -0.13, 0),
      this.makeBox(0.145, 0.07, 0.145, arcGlowMat, -0.22, 0)
    );
    rightArm.add(rightForearm);
    torso.add(rightArm);

    leftLeg.position.set(0.12, -0.04, 0);
    leftLeg.add(this.makeBox(0.16, 0.42, 0.16, suitDarkMat, -0.2, 0));
    leftShin.position.set(0, -0.42, 0);
    leftShin.add(
      this.makeBox(0.14, 0.42, 0.15, jacketMat, -0.2, 0),
      this.makeBox(0.16, 0.1, 0.24, shoulderArcMat, -0.41, 0.04)
    );
    leftLeg.add(leftShin);
    hips.add(leftLeg);

    rightLeg.position.set(-0.12, -0.04, 0);
    rightLeg.add(this.makeBox(0.16, 0.42, 0.16, suitDarkMat, -0.2, 0));
    rightShin.position.set(0, -0.42, 0);
    rightShin.add(
      this.makeBox(0.14, 0.42, 0.15, jacketMat, -0.2, 0),
      this.makeBox(0.16, 0.1, 0.24, shoulderArcMat, -0.41, 0.04)
    );
    rightLeg.add(rightShin);
    hips.add(rightLeg);

    return {
      group,
      hips,
      torso,
      head,
      scarf,
      leftArm,
      leftForearm,
      rightArm,
      rightForearm,
      leftLeg,
      leftShin,
      rightLeg,
      rightShin,
      baseHipsY: 0.92
    };
  }

  /**
   * Thạch Giáp: Hộ pháp vạm vỡ, giáp đá bazan xám đen, mạch khoáng thạch vàng hổ phách và găng đá khổng lồ.
   */
  private buildThachGiapRig(): HeroRig {
    const group = new THREE.Group();
    const hips = new THREE.Group();
    const torso = new THREE.Group();
    const head = new THREE.Group();
    const leftArm = new THREE.Group();
    const leftForearm = new THREE.Group();
    const rightArm = new THREE.Group();
    const rightForearm = new THREE.Group();
    const leftLeg = new THREE.Group();
    const leftShin = new THREE.Group();
    const rightLeg = new THREE.Group();
    const rightShin = new THREE.Group();

    const basaltMat = new THREE.MeshLambertMaterial({ color: 0x334155 }); // Đá bazan
    const rockDarkMat = new THREE.MeshLambertMaterial({ color: 0x1e293b }); // Giáp nền sẫm
    const stoneTrimMat = new THREE.MeshLambertMaterial({ color: 0x64748b }); // Đá xám sáng
    const amberGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b }); // Mạch khoáng thạch hổ phách
    this.materials.push(basaltMat, rockDarkMat, stoneTrimMat, amberGlowMat);

    hips.position.set(0, 0.96, 0);
    group.add(hips);
    hips.add(this.makeBox(0.52, 0.22, 0.34, rockDarkMat, 0, 0));

    torso.position.set(0, 0.1, 0);
    hips.add(torso);
    torso.add(
      this.makeBox(0.68, 0.58, 0.4, basaltMat, 0.3, 0),
      this.makeBox(0.24, 0.22, 0.06, amberGlowMat, 0.33, 0.2),
      this.makeBox(0.56, 0.09, 0.39, amberGlowMat, 0.04, 0)
    );

    // Khối vai đá khổng lồ
    const leftShoulder = this.makeBox(0.28, 0.22, 0.34, stoneTrimMat, 0.55, 0);
    leftShoulder.position.x = 0.42;
    leftShoulder.rotation.z = -0.15;
    const rightShoulder = this.makeBox(0.28, 0.22, 0.34, stoneTrimMat, 0.55, 0);
    rightShoulder.position.x = -0.42;
    rightShoulder.rotation.z = 0.15;
    torso.add(leftShoulder, rightShoulder);

    // Mũ giáp đá bazan với khe mắt hổ phách
    head.position.set(0, 0.62, 0);
    head.add(
      this.makeBox(0.32, 0.32, 0.32, basaltMat, 0.16, 0),
      this.makeBox(0.36, 0.14, 0.35, stoneTrimMat, 0.28, 0),
      this.makeBox(0.26, 0.08, 0.05, amberGlowMat, 0.18, 0.155)
    );
    torso.add(head);

    // Cánh tay & Găng tay đá khổng lồ
    leftArm.position.set(0.45, 0.48, 0);
    leftArm.add(this.makeBox(0.22, 0.3, 0.22, basaltMat, -0.14, 0));
    leftForearm.position.set(0, -0.28, 0);
    leftForearm.add(
      this.makeBox(0.26, 0.34, 0.26, stoneTrimMat, -0.16, 0),
      this.makeBox(0.27, 0.08, 0.27, amberGlowMat, -0.24, 0)
    );
    leftArm.add(leftForearm);
    torso.add(leftArm);

    rightArm.position.set(-0.45, 0.48, 0);
    rightArm.add(this.makeBox(0.22, 0.3, 0.22, basaltMat, -0.14, 0));
    rightForearm.position.set(0, -0.28, 0);
    rightForearm.add(
      this.makeBox(0.26, 0.34, 0.26, stoneTrimMat, -0.16, 0),
      this.makeBox(0.27, 0.08, 0.27, amberGlowMat, -0.24, 0)
    );
    rightArm.add(rightForearm);
    torso.add(rightArm);

    // Chân trụ vững chắc
    leftLeg.position.set(0.17, -0.04, 0);
    leftLeg.add(this.makeBox(0.22, 0.44, 0.22, rockDarkMat, -0.22, 0));
    leftShin.position.set(0, -0.44, 0);
    leftShin.add(
      this.makeBox(0.23, 0.44, 0.24, basaltMat, -0.22, 0),
      this.makeBox(0.24, 0.12, 0.3, stoneTrimMat, -0.42, 0.04)
    );
    leftLeg.add(leftShin);
    hips.add(leftLeg);

    rightLeg.position.set(-0.17, -0.04, 0);
    rightLeg.add(this.makeBox(0.22, 0.44, 0.22, rockDarkMat, -0.22, 0));
    rightShin.position.set(0, -0.44, 0);
    rightShin.add(
      this.makeBox(0.23, 0.44, 0.24, basaltMat, -0.22, 0),
      this.makeBox(0.24, 0.12, 0.3, stoneTrimMat, -0.42, 0.04)
    );
    rightLeg.add(rightShin);
    hips.add(rightLeg);

    return {
      group,
      hips,
      torso,
      head,
      scarf: null,
      leftArm,
      leftForearm,
      rightArm,
      rightForearm,
      leftLeg,
      leftShin,
      rightLeg,
      rightShin,
      baseHipsY: 0.96
    };
  }

  /**
   * Dạ Yến: Cô thợ sửa cáp treo khu phố cũ — áo bảo hộ vàng nghệ, kính phi công trên trán,
   * hai móc từ tính đeo hai bên hông & cổ tay.
   */
  private buildDaYenRig(): HeroRig {
    const group = new THREE.Group();
    const hips = new THREE.Group();
    const torso = new THREE.Group();
    const head = new THREE.Group();
    const scarf = new THREE.Group();
    const leftArm = new THREE.Group();
    const leftForearm = new THREE.Group();
    const rightArm = new THREE.Group();
    const rightForearm = new THREE.Group();
    const leftLeg = new THREE.Group();
    const leftShin = new THREE.Group();
    const rightLeg = new THREE.Group();
    const rightShin = new THREE.Group();

    const vestMat = new THREE.MeshLambertMaterial({ color: 0xeab308 }); // Vàng nghệ bảo hộ
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x1e293b }); // Quần bảo hộ sẫm
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xfdba74 });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0x292524 });
    const goggleMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 }); // Kính phi công
    const magnetMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 }); // Hai móc từ tính
    this.materials.push(vestMat, pantsMat, skinMat, hairMat, goggleMat, magnetMat);

    hips.position.set(0, 0.9, 0);
    group.add(hips);
    hips.add(this.makeBox(0.36, 0.16, 0.22, pantsMat, 0, 0));

    // Hai móc từ tính dự phòng đeo hai bên hông
    const leftHipHook = this.makeBox(0.12, 0.22, 0.16, magnetMat, 0.02, 0);
    leftHipHook.position.x = 0.24;
    const rightHipHook = this.makeBox(0.12, 0.22, 0.16, magnetMat, 0.02, 0);
    rightHipHook.position.x = -0.24;
    hips.add(leftHipHook, rightHipHook);

    torso.position.set(0, 0.08, 0);
    hips.add(torso);
    torso.add(
      this.makeBox(0.42, 0.48, 0.26, vestMat, 0.25, 0),
      this.makeBox(0.44, 0.08, 0.28, pantsMat, 0.26, 0), // Dây đai bảo hộ
      this.makeBox(0.14, 0.14, 0.05, goggleMat, 0.3, 0.135)
    );

    // Dải dây cáp nhỏ sau lưng
    scarf.position.set(0, 0.46, -0.14);
    scarf.add(this.makeBox(0.18, 0.44, 0.05, pantsMat, -0.2, -0.04));
    torso.add(scarf);

    // Đầu + Tóc buộc cao + Kính phi công trên trán
    head.position.set(0, 0.52, 0);
    head.add(
      this.makeBox(0.26, 0.28, 0.26, skinMat, 0.15, 0),
      this.makeBox(0.29, 0.14, 0.29, hairMat, 0.25, -0.01),
      this.makeBox(0.12, 0.18, 0.12, hairMat, 0.26, -0.18), // Đuôi tóc
      this.makeBox(0.28, 0.09, 0.07, goggleMat, 0.26, 0.135) // Kính phi công trên trán
    );
    torso.add(head);

    // Hai tay gắn móc từ tính đôi
    leftArm.position.set(0.28, 0.44, 0);
    leftArm.add(this.makeBox(0.13, 0.26, 0.13, vestMat, -0.12, 0));
    leftForearm.position.set(0, -0.24, 0);
    leftForearm.add(
      this.makeBox(0.12, 0.25, 0.12, pantsMat, -0.12, 0),
      this.makeBox(0.15, 0.1, 0.18, magnetMat, -0.24, 0.03)
    );
    leftArm.add(leftForearm);
    torso.add(leftArm);

    rightArm.position.set(-0.28, 0.44, 0);
    rightArm.add(this.makeBox(0.13, 0.26, 0.13, vestMat, -0.12, 0));
    rightForearm.position.set(0, -0.24, 0);
    rightForearm.add(
      this.makeBox(0.12, 0.25, 0.12, pantsMat, -0.12, 0),
      this.makeBox(0.15, 0.1, 0.18, magnetMat, -0.24, 0.03)
    );
    rightArm.add(rightForearm);
    torso.add(rightArm);

    leftLeg.position.set(0.11, -0.04, 0);
    leftLeg.add(this.makeBox(0.15, 0.4, 0.15, pantsMat, -0.2, 0));
    leftShin.position.set(0, -0.4, 0);
    leftShin.add(
      this.makeBox(0.14, 0.4, 0.14, pantsMat, -0.2, 0),
      this.makeBox(0.15, 0.1, 0.22, vestMat, -0.4, 0.04)
    );
    leftLeg.add(leftShin);
    hips.add(leftLeg);

    rightLeg.position.set(-0.11, -0.04, 0);
    rightLeg.add(this.makeBox(0.15, 0.4, 0.15, pantsMat, -0.2, 0));
    rightShin.position.set(0, -0.4, 0);
    rightShin.add(
      this.makeBox(0.14, 0.4, 0.14, pantsMat, -0.2, 0),
      this.makeBox(0.15, 0.1, 0.22, vestMat, -0.4, 0.04)
    );
    rightLeg.add(rightShin);
    hips.add(rightLeg);

    return {
      group,
      hips,
      torso,
      head,
      scarf,
      leftArm,
      leftForearm,
      rightArm,
      rightForearm,
      leftLeg,
      leftShin,
      rightLeg,
      rightShin,
      baseHipsY: 0.9
    };
  }

  public setHero(heroId: HeroId): void {
    this.activeHeroId = heroId;
    this.rigs.loi_vu.group.visible = heroId === 'loi_vu';
    this.rigs.thach_giap.group.visible = heroId === 'thach_giap';
    this.rigs.da_yen.group.visible = heroId === 'da_yen';
    this.blobShadow.scale.setScalar(heroId === 'thach_giap' ? 1.28 : 1.0);
  }

  public setCastShadow(enabled: boolean): void {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj !== this.armorAuraMesh && obj !== this.blobShadow) {
        obj.castShadow = enabled;
      }
    });
  }

  public update(input: HeroAnimationInput): void {
    const {
      dt,
      state,
      horizontalSpeed,
      facingYaw,
      justLanded,
      groundShadowY,
      invulnerable,
      armorShieldActive
    } = input;

    this.root.rotation.y = facingYaw;
    this.root.visible = !invulnerable || Math.floor(this.idleTime * 28) % 2 === 0;
    this.armorAuraMesh.visible = Boolean(armorShieldActive);
    if (this.armorAuraMesh.visible) {
      this.armorAuraMesh.rotation.z += dt * 2.2;
    }

    if (justLanded) {
      this.landSquash = 0.16;
    }
    this.landSquash = damp(this.landSquash, 0, 14, dt);
    this.idleTime += dt;

    const rig = this.rigs[this.activeHeroId];
    let targetHipsY = rig.baseHipsY - this.landSquash;
    let targetTorsoLeanX = 0;
    let targetTorsoTwistY = 0;
    let targetHeadPitch = 0;
    let targetScarfPitch = 0.16;

    let targetLeftLegX = 0;
    let targetRightLegX = 0;
    let targetLeftShinX = 0.06;
    let targetRightShinX = 0.06;

    let targetLeftArmX = 0;
    let targetRightArmX = 0;
    let targetLeftArmZ = 0.1;
    let targetRightArmZ = -0.1;
    let targetLeftForearmX = -0.22;
    let targetRightForearmX = -0.22;

    if (state === 'idle') {
      const breath = Math.sin(this.idleTime * 2.4);
      targetHipsY += breath * 0.014;
      targetTorsoLeanX = breath * 0.02 + this.landSquash * 0.8;
      targetHeadPitch = -breath * 0.02;
    } else if (state === 'charge_jump') {
      // Thạch Giáp hạ thấp trọng tâm tụ lực nhảy siêu cao
      targetHipsY = rig.baseHipsY - 0.24;
      targetTorsoLeanX = 0.35;
      targetLeftLegX = -0.65;
      targetRightLegX = -0.65;
      targetLeftShinX = 1.05;
      targetRightShinX = 1.05;
      targetLeftArmX = 0.55;
      targetRightArmX = 0.55;
      targetLeftArmZ = 0.25;
      targetRightArmZ = -0.25;
    } else if (state === 'walk' || state === 'run') {
      const isRun = state === 'run';
      const freq = isRun ? 10.6 : 6.8;
      const stride = isRun ? 0.88 : 0.46;
      const speedFactor = Math.min(1.25, Math.max(0.45, horizontalSpeed / (isRun ? 8.5 : 3.8)));

      this.cycleTime += dt * freq * speedFactor;
      const s = Math.sin(this.cycleTime);
      const c = Math.cos(this.cycleTime);
      targetHipsY += Math.abs(s) * (isRun ? 0.06 : 0.026);
      targetTorsoLeanX = isRun ? 0.22 : 0.08;
      targetTorsoTwistY = -s * (isRun ? 0.16 : 0.08);
      targetHeadPitch = isRun ? -0.12 : -0.03;
      targetScarfPitch = (isRun ? 0.88 : 0.38) + Math.abs(c) * 0.16;

      targetLeftLegX = -s * stride;
      targetRightLegX = s * stride;
      targetLeftShinX = Math.max(0.05, s * stride * (isRun ? 1.2 : 0.85));
      targetRightShinX = Math.max(0.05, -s * stride * (isRun ? 1.2 : 0.85));

      const armSwing = isRun ? 0.82 : 0.4;
      targetLeftArmX = s * armSwing;
      targetRightArmX = -s * armSwing;
      targetLeftForearmX = isRun ? -0.78 : -0.32;
      targetRightForearmX = isRun ? -0.78 : -0.32;
    } else if (state === 'jump') {
      targetHipsY = rig.baseHipsY + 0.04;
      targetTorsoLeanX = 0.12;
      targetScarfPitch = 0.95;
      targetLeftLegX = -0.68;
      targetLeftShinX = 0.92;
      targetRightLegX = 0.36;
      targetLeftArmX = -0.75;
      targetRightArmX = -0.55;
    } else if (state === 'fall') {
      targetTorsoLeanX = 0.08;
      targetScarfPitch = 1.15;
      targetLeftLegX = -0.32;
      targetLeftShinX = 0.52;
      targetRightLegX = -0.12;
      targetLeftArmX = -0.35;
      targetRightArmX = -0.35;
      targetLeftArmZ = 0.42;
      targetRightArmZ = -0.42;
    } else if (state === 'attack1') {
      targetTorsoLeanX = 0.32;
      targetTorsoTwistY = 0.58;
      targetRightArmX = -1.45;
      targetRightArmZ = -0.24;
      targetLeftArmX = 0.55;
      targetLeftLegX = -0.4;
      targetRightLegX = 0.35;
    } else if (state === 'attack2') {
      targetTorsoLeanX = 0.26;
      targetTorsoTwistY = -0.68;
      targetLeftArmX = -1.48;
      targetLeftArmZ = 0.38;
      targetRightArmX = 0.48;
      targetLeftLegX = 0.32;
      targetRightLegX = -0.42;
    } else if (state === 'attack3') {
      targetHipsY = rig.baseHipsY - 0.1;
      targetTorsoLeanX = 0.45;
      targetLeftArmX = -1.48;
      targetRightArmX = -1.48;
      targetLeftLegX = -0.55;
      targetLeftShinX = 0.65;
      targetRightLegX = 0.45;
    } else if (state === 'dodge' || state === 'air_dash') {
      targetHipsY = rig.baseHipsY - 0.1;
      targetTorsoLeanX = 0.58;
      targetScarfPitch = 1.35;
      targetLeftArmX = 0.85;
      targetRightArmX = 0.85;
      targetRightLegX = -0.55;
      targetRightShinX = 0.82;
    } else {
      targetTorsoLeanX = -0.12;
      targetScarfPitch = 1.1;
      targetLeftArmX = -1.85;
      targetRightArmX = -1.85;
      targetLeftArmZ = 0.35;
      targetRightArmZ = -0.35;
    }

    const blendSpeed = state.startsWith('attack') || state === 'dodge' || state === 'air_dash' ? 24 : 16;
    rig.hips.position.y = damp(rig.hips.position.y, targetHipsY, blendSpeed, dt);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, targetTorsoLeanX, blendSpeed, dt);
    rig.torso.rotation.y = damp(rig.torso.rotation.y, targetTorsoTwistY, blendSpeed, dt);
    rig.head.rotation.x = damp(rig.head.rotation.x, targetHeadPitch, blendSpeed, dt);
    if (rig.scarf) {
      rig.scarf.rotation.x = damp(rig.scarf.rotation.x, targetScarfPitch, 14, dt);
    }

    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, targetLeftLegX, blendSpeed, dt);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, targetRightLegX, blendSpeed, dt);
    rig.leftShin.rotation.x = damp(rig.leftShin.rotation.x, targetLeftShinX, blendSpeed, dt);
    rig.rightShin.rotation.x = damp(rig.rightShin.rotation.x, targetRightShinX, blendSpeed, dt);

    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, targetLeftArmX, blendSpeed, dt);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, targetRightArmX, blendSpeed, dt);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, targetLeftArmZ, blendSpeed, dt);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, targetRightArmZ, blendSpeed, dt);
    rig.leftForearm.rotation.x = damp(rig.leftForearm.rotation.x, targetLeftForearmX, blendSpeed, dt);
    rig.rightForearm.rotation.x = damp(rig.rightForearm.rotation.x, targetRightForearmX, blendSpeed, dt);

    const heightAboveGround = Math.max(0, this.root.position.y - groundShadowY);
    const shadowScale = (this.activeHeroId === 'thach_giap' ? 1.28 : 1.0) * Math.max(0.45, 1 - heightAboveGround * 0.14);
    this.blobShadow.position.set(this.root.position.x, groundShadowY + 0.02, this.root.position.z);
    this.blobShadow.scale.set(shadowScale, 1, shadowScale);
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
