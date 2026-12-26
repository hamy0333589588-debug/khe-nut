import * as THREE from 'three';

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
  | 'skill_cast';

export interface HeroAnimationInput {
  readonly dt: number;
  readonly state: HeroMotionState;
  readonly horizontalSpeed: number;
  readonly verticalVelocity: number;
  readonly facingYaw: number;
  readonly justLanded: boolean;
  readonly groundShadowY: number;
  readonly invulnerable?: boolean;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Nhân vật Lôi Vũ (Hệ Điện — Tốc độ):
 * Áo khoác khí động học xanh lam điện, giáp vai hồ quang trắng bạc, lõi ngực phát sáng,
 * kính phi công điện quang và chuỗi diễn hoạt chiến đấu mượt mà.
 */
export class HeroAvatar {
  public readonly root = new THREE.Group();
  public readonly blobShadow: THREE.Mesh;

  private readonly hips = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly scarf = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly leftForearm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly rightForearm = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly leftShin = new THREE.Group();
  private readonly rightLeg = new THREE.Group();
  private readonly rightShin = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private cycleTime = 0;
  private idleTime = 0;
  private landSquash = 0;

  public constructor() {
    this.root.name = 'Hero_LoiVu';

    const jacketMat = new THREE.MeshLambertMaterial({ color: 0x0ea5e9 }); // Xanh lam điện
    const suitDarkMat = new THREE.MeshLambertMaterial({ color: 0x0f172a }); // Quần/giáp tối
    const shoulderArcMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }); // Giáp vai trắng bạc
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xfdba74 });
    const arcGlowMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc }); // Hồ quang phát sáng
    const scarfMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
    this.materials.push(jacketMat, suitDarkMat, shoulderArcMat, skinMat, arcGlowMat, scarfMat);

    const makeBox = (
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      offsetY = 0,
      offsetZ = 0
    ): THREE.Mesh => {
      const geo = new THREE.BoxGeometry(w, h, d);
      this.geometries.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, offsetY, offsetZ);
      mesh.castShadow = true;
      return mesh;
    };

    // Hông
    this.hips.position.set(0, 0.92, 0);
    this.root.add(this.hips);
    this.hips.add(makeBox(0.38, 0.18, 0.24, suitDarkMat, 0, 0));

    // Thân trên áo khoác khí động học & Lõi hồ quang
    this.torso.position.set(0, 0.08, 0);
    this.hips.add(this.torso);

    this.torso.add(makeBox(0.46, 0.5, 0.28, jacketMat, 0.26, 0));
    this.torso.add(makeBox(0.16, 0.16, 0.05, arcGlowMat, 0.3, 0.145));
    this.torso.add(makeBox(0.42, 0.07, 0.27, arcGlowMat, 0.04, 0));

    // Giáp vai hồ quang trắng bạc + viền phát sáng
    this.torso.add(makeBox(0.17, 0.13, 0.26, shoulderArcMat, 0.49, 0));
    const leftPad = makeBox(0.18, 0.11, 0.25, shoulderArcMat, 0.51, 0);
    leftPad.position.x = 0.29;
    leftPad.rotation.z = -0.18;
    const rightPad = makeBox(0.18, 0.11, 0.25, shoulderArcMat, 0.51, 0);
    rightPad.position.x = -0.29;
    rightPad.rotation.z = 0.18;
    this.torso.add(leftPad, rightPad);

    // Dải khăn khí động học sau lưng
    this.scarf.position.set(0, 0.48, -0.14);
    const scarfMain = makeBox(0.3, 0.58, 0.05, scarfMat, -0.26, -0.04);
    const scarfTip = makeBox(0.18, 0.16, 0.055, arcGlowMat, -0.52, -0.04);
    this.scarf.add(scarfMain, scarfTip);
    this.torso.add(this.scarf);

    // Đầu tóc dựng xanh đen & Kính điện quang
    this.head.position.set(0, 0.55, 0);
    this.head.add(makeBox(0.28, 0.3, 0.28, skinMat, 0.16, 0));
    this.head.add(makeBox(0.31, 0.13, 0.31, suitDarkMat, 0.28, -0.01));
    this.head.add(makeBox(0.14, 0.09, 0.24, jacketMat, 0.35, -0.03)); // Mào tóc khí động học
    this.head.add(makeBox(0.27, 0.09, 0.05, arcGlowMat, 0.18, 0.138));
    this.torso.add(this.head);

    // Tay trái & Tay phải có găng tay điện
    this.leftArm.position.set(0.31, 0.45, 0);
    this.leftArm.add(makeBox(0.14, 0.28, 0.14, jacketMat, -0.13, 0));
    this.leftForearm.position.set(0, -0.26, 0);
    this.leftForearm.add(makeBox(0.13, 0.26, 0.13, suitDarkMat, -0.13, 0));
    this.leftForearm.add(makeBox(0.145, 0.07, 0.145, arcGlowMat, -0.22, 0));
    this.leftArm.add(this.leftForearm);
    this.torso.add(this.leftArm);

    this.rightArm.position.set(-0.31, 0.45, 0);
    this.rightArm.add(makeBox(0.14, 0.28, 0.14, jacketMat, -0.13, 0));
    this.rightForearm.position.set(0, -0.26, 0);
    this.rightForearm.add(makeBox(0.13, 0.26, 0.13, suitDarkMat, -0.13, 0));
    this.rightForearm.add(makeBox(0.145, 0.07, 0.145, arcGlowMat, -0.22, 0));
    this.rightArm.add(this.rightForearm);
    this.torso.add(this.rightArm);

    // Chân & Giày tốc độ trắng-xanh
    this.leftLeg.position.set(0.12, -0.04, 0);
    this.leftLeg.add(makeBox(0.16, 0.42, 0.16, suitDarkMat, -0.2, 0));
    this.leftShin.position.set(0, -0.42, 0);
    this.leftShin.add(makeBox(0.14, 0.42, 0.15, jacketMat, -0.2, 0));
    this.leftShin.add(makeBox(0.16, 0.1, 0.24, shoulderArcMat, -0.41, 0.04));
    this.leftLeg.add(this.leftShin);
    this.hips.add(this.leftLeg);

    this.rightLeg.position.set(-0.12, -0.04, 0);
    this.rightLeg.add(makeBox(0.16, 0.42, 0.16, suitDarkMat, -0.2, 0));
    this.rightShin.position.set(0, -0.42, 0);
    this.rightShin.add(makeBox(0.14, 0.42, 0.15, jacketMat, -0.2, 0));
    this.rightShin.add(makeBox(0.16, 0.1, 0.24, shoulderArcMat, -0.41, 0.04));
    this.rightLeg.add(this.rightShin);
    this.hips.add(this.rightLeg);

    // Bóng tròn dưới chân
    const shadowGeo = new THREE.CircleGeometry(0.46, 16);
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
  }

  public setCastShadow(enabled: boolean): void {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = enabled;
      }
    });
  }

  public update(input: HeroAnimationInput): void {
    const { dt, state, horizontalSpeed, facingYaw, justLanded, groundShadowY, invulnerable } = input;
    this.root.rotation.y = facingYaw;

    // Nhấp nháy nhẹ khi có khung hình bất tử (i-frames) lúc Né
    this.root.visible = !invulnerable || Math.floor(this.idleTime * 28) % 2 === 0;

    if (justLanded) {
      this.landSquash = 0.14;
    }
    this.landSquash = damp(this.landSquash, 0, 14, dt);
    this.idleTime += dt;

    let targetHipsY = 0.92 - this.landSquash;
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
    let targetLeftArmZ = 0.08;
    let targetRightArmZ = -0.08;
    let targetLeftForearmX = -0.18;
    let targetRightForearmX = -0.18;

    if (state === 'idle') {
      const breath = Math.sin(this.idleTime * 2.5);
      targetHipsY += breath * 0.015;
      targetTorsoLeanX = breath * 0.02 + this.landSquash * 0.8;
      targetHeadPitch = -breath * 0.025;
      targetLeftArmZ = 0.1 + breath * 0.02;
      targetRightArmZ = -0.1 - breath * 0.02;
      targetLeftForearmX = -0.25;
      targetRightForearmX = -0.25;
    } else if (state === 'walk' || state === 'run') {
      const isRun = state === 'run';
      const freq = isRun ? 11.2 : 7.0;
      const stride = isRun ? 0.92 : 0.48;
      const speedFactor = Math.min(1.25, Math.max(0.45, horizontalSpeed / (isRun ? 9.0 : 4.0)));

      this.cycleTime += dt * freq * speedFactor;
      const s = Math.sin(this.cycleTime);
      const c = Math.cos(this.cycleTime);
      targetHipsY += Math.abs(s) * (isRun ? 0.068 : 0.028);
      targetTorsoLeanX = isRun ? 0.26 : 0.08;
      targetTorsoTwistY = -s * (isRun ? 0.18 : 0.08);
      targetHeadPitch = isRun ? -0.14 : -0.03;
      targetScarfPitch = (isRun ? 0.88 : 0.38) + Math.abs(c) * 0.16;

      targetLeftLegX = -s * stride;
      targetRightLegX = s * stride;
      targetLeftShinX = Math.max(0.05, s * stride * (isRun ? 1.25 : 0.85));
      targetRightShinX = Math.max(0.05, -s * stride * (isRun ? 1.25 : 0.85));

      const armSwing = isRun ? 0.86 : 0.42;
      targetLeftArmX = s * armSwing;
      targetRightArmX = -s * armSwing;
      targetLeftArmZ = isRun ? 0.16 : 0.08;
      targetRightArmZ = isRun ? -0.16 : -0.08;
      targetLeftForearmX = isRun ? -0.82 - Math.max(0, -s) * 0.35 : -0.32;
      targetRightForearmX = isRun ? -0.82 - Math.max(0, s) * 0.35 : -0.32;
    } else if (state === 'jump') {
      targetHipsY = 0.96;
      targetTorsoLeanX = 0.12;
      targetHeadPitch = -0.14;
      targetScarfPitch = 0.95;
      targetLeftLegX = -0.68;
      targetLeftShinX = 0.92;
      targetRightLegX = 0.36;
      targetRightShinX = 0.25;
      targetLeftArmX = -0.75;
      targetRightArmX = -0.55;
      targetLeftArmZ = 0.26;
      targetRightArmZ = -0.26;
      targetLeftForearmX = -0.55;
      targetRightForearmX = -0.55;
    } else if (state === 'fall') {
      targetHipsY = 0.94;
      targetTorsoLeanX = 0.08;
      targetHeadPitch = 0.12;
      targetScarfPitch = 1.15 + Math.sin(this.idleTime * 12) * 0.08;
      targetLeftLegX = -0.32;
      targetLeftShinX = 0.52;
      targetRightLegX = -0.12;
      targetRightShinX = 0.38;
      targetLeftArmX = -0.35;
      targetRightArmX = -0.35;
      targetLeftArmZ = 0.45;
      targetRightArmZ = -0.45;
      targetLeftForearmX = -0.42;
      targetRightForearmX = -0.42;
    } else if (state === 'attack1') {
      // Đòn 1: Chém chớp tay phải vươn tới
      targetTorsoLeanX = 0.32;
      targetTorsoTwistY = 0.58;
      targetScarfPitch = 0.85;
      targetRightArmX = -1.42;
      targetRightArmZ = -0.28;
      targetRightForearmX = -0.15;
      targetLeftArmX = 0.55;
      targetLeftForearmX = -0.6;
      targetLeftLegX = -0.42;
      targetRightLegX = 0.36;
    } else if (state === 'attack2') {
      // Đòn 2: Đạp sét xoay quét trái
      targetTorsoLeanX = 0.26;
      targetTorsoTwistY = -0.68;
      targetScarfPitch = 0.98;
      targetLeftArmX = -1.48;
      targetLeftArmZ = 0.42;
      targetLeftForearmX = -0.12;
      targetRightArmX = 0.48;
      targetLeftLegX = 0.32;
      targetRightLegX = -0.45;
      targetRightShinX = 0.55;
    } else if (state === 'attack3') {
      // Đòn 3: Xung kích hai tay đẩy luồng sét mạnh
      targetHipsY = 0.86;
      targetTorsoLeanX = 0.42;
      targetTorsoTwistY = 0;
      targetScarfPitch = 1.25;
      targetLeftArmX = -1.45;
      targetRightArmX = -1.45;
      targetLeftArmZ = 0.12;
      targetRightArmZ = -0.12;
      targetLeftForearmX = -0.08;
      targetRightForearmX = -0.08;
      targetLeftLegX = -0.58;
      targetLeftShinX = 0.65;
      targetRightLegX = 0.48;
    } else if (state === 'dodge' || state === 'air_dash') {
      // Lướt ngang thân khí động học
      targetHipsY = state === 'air_dash' ? 0.98 : 0.82;
      targetTorsoLeanX = 0.58;
      targetHeadPitch = -0.28;
      targetScarfPitch = 1.35;
      targetLeftArmX = 0.85;
      targetRightArmX = 0.85;
      targetLeftLegX = 0.35;
      targetRightLegX = -0.55;
      targetRightShinX = 0.82;
    } else {
      // skill_cast: giơ tay phóng sấm sét
      targetHipsY = 0.96;
      targetTorsoLeanX = -0.12;
      targetScarfPitch = 1.1;
      targetLeftArmX = -1.85;
      targetRightArmX = -1.85;
      targetLeftArmZ = 0.35;
      targetRightArmZ = -0.35;
    }

    const blendSpeed = state.startsWith('attack') || state === 'dodge' || state === 'air_dash' ? 24 : 16;
    this.hips.position.y = damp(this.hips.position.y, targetHipsY, blendSpeed, dt);
    this.torso.rotation.x = damp(this.torso.rotation.x, targetTorsoLeanX, blendSpeed, dt);
    this.torso.rotation.y = damp(this.torso.rotation.y, targetTorsoTwistY, blendSpeed, dt);
    this.head.rotation.x = damp(this.head.rotation.x, targetHeadPitch, blendSpeed, dt);
    this.scarf.rotation.x = damp(this.scarf.rotation.x, targetScarfPitch, 14, dt);

    this.leftLeg.rotation.x = damp(this.leftLeg.rotation.x, targetLeftLegX, blendSpeed, dt);
    this.rightLeg.rotation.x = damp(this.rightLeg.rotation.x, targetRightLegX, blendSpeed, dt);
    this.leftShin.rotation.x = damp(this.leftShin.rotation.x, targetLeftShinX, blendSpeed, dt);
    this.rightShin.rotation.x = damp(this.rightShin.rotation.x, targetRightShinX, blendSpeed, dt);

    this.leftArm.rotation.x = damp(this.leftArm.rotation.x, targetLeftArmX, blendSpeed, dt);
    this.rightArm.rotation.x = damp(this.rightArm.rotation.x, targetRightArmX, blendSpeed, dt);
    this.leftArm.rotation.z = damp(this.leftArm.rotation.z, targetLeftArmZ, blendSpeed, dt);
    this.rightArm.rotation.z = damp(this.rightArm.rotation.z, targetRightArmZ, blendSpeed, dt);
    this.leftForearm.rotation.x = damp(this.leftForearm.rotation.x, targetLeftForearmX, blendSpeed, dt);
    this.rightForearm.rotation.x = damp(this.rightForearm.rotation.x, targetRightForearmX, blendSpeed, dt);

    const heightAboveGround = Math.max(0, this.root.position.y - groundShadowY);
    const shadowScale = Math.max(0.45, 1 - heightAboveGround * 0.16);
    this.blobShadow.position.set(this.root.position.x, groundShadowY + 0.02, this.root.position.z);
    this.blobShadow.scale.set(shadowScale, 1, shadowScale);
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
