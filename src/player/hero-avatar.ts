import * as THREE from 'three';

export type HeroMotionState = 'idle' | 'walk' | 'run' | 'jump' | 'fall';

export interface HeroAnimationInput {
  readonly dt: number;
  readonly state: HeroMotionState;
  readonly horizontalSpeed: number;
  readonly verticalVelocity: number;
  readonly facingYaw: number;
  readonly justLanded: boolean;
  readonly groundShadowY: number;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Nhân vật siêu anh hùng tạm (Giai đoạn 2) phong cách stylized low-poly,
 * có bộ khớp phân cấp để diễn hoạt mượt các trạng thái: Đứng, Đi, Chạy, Nhảy, Rơi & Tiếp đất.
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
    this.root.name = 'PrototypeHero';

    const suitMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
    const armorMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xfdba74 });
    const accentMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const scarfMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
    this.materials.push(suitMat, armorMat, skinMat, accentMat, visorMat, scarfMat);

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

    // Hông cách mặt đất 0.92m
    this.hips.position.set(0, 0.92, 0);
    this.root.add(this.hips);

    const pelvisMesh = makeBox(0.38, 0.18, 0.24, armorMat, 0, 0);
    this.hips.add(pelvisMesh);

    // Thân trên & Lõi năng lượng trước ngực
    this.torso.position.set(0, 0.08, 0);
    this.hips.add(this.torso);

    const chestMesh = makeBox(0.46, 0.5, 0.28, suitMat, 0.26, 0);
    const coreEmblem = makeBox(0.16, 0.16, 0.05, accentMat, 0.3, 0.145);
    const beltMesh = makeBox(0.42, 0.07, 0.27, accentMat, 0.04, 0);
    this.torso.add(chestMesh, coreEmblem, beltMesh);

    // Khăn choàng năng lượng ngắn sau lưng (bay lên khi chạy/nhảy)
    this.scarf.position.set(0, 0.48, -0.14);
    const scarfWing = makeBox(0.34, 0.52, 0.05, scarfMat, -0.24, -0.04);
    this.scarf.add(scarfWing);
    this.torso.add(this.scarf);

    // Đầu & Kính phi công / Visor sáng rõ để phân biệt mặt trước
    this.head.position.set(0, 0.55, 0);
    const headMesh = makeBox(0.28, 0.3, 0.28, skinMat, 0.16, 0);
    const helmetTop = makeBox(0.31, 0.14, 0.31, armorMat, 0.27, -0.01);
    const visorMesh = makeBox(0.26, 0.09, 0.05, visorMat, 0.18, 0.135);
    this.head.add(headMesh, helmetTop, visorMesh);
    this.torso.add(this.head);

    // Tay trái & Tay phải (khớp vai + khớp khuỷu)
    this.leftArm.position.set(0.31, 0.46, 0);
    this.leftArm.add(makeBox(0.14, 0.3, 0.14, suitMat, -0.13, 0));
    this.leftForearm.position.set(0, -0.28, 0);
    this.leftForearm.add(makeBox(0.13, 0.28, 0.13, armorMat, -0.13, 0));
    this.leftArm.add(this.leftForearm);
    this.torso.add(this.leftArm);

    this.rightArm.position.set(-0.31, 0.46, 0);
    this.rightArm.add(makeBox(0.14, 0.3, 0.14, suitMat, -0.13, 0));
    this.rightForearm.position.set(0, -0.28, 0);
    this.rightForearm.add(makeBox(0.13, 0.28, 0.13, armorMat, -0.13, 0));
    this.rightArm.add(this.rightForearm);
    this.torso.add(this.rightArm);

    // Chân trái & Chân phải (khớp đùi + khớp gối + giày)
    this.leftLeg.position.set(0.12, -0.04, 0);
    this.leftLeg.add(makeBox(0.16, 0.42, 0.16, armorMat, -0.2, 0));
    this.leftShin.position.set(0, -0.42, 0);
    this.leftShin.add(makeBox(0.14, 0.42, 0.15, suitMat, -0.2, 0));
    this.leftShin.add(makeBox(0.16, 0.1, 0.24, accentMat, -0.41, 0.04));
    this.leftLeg.add(this.leftShin);
    this.hips.add(this.leftLeg);

    this.rightLeg.position.set(-0.12, -0.04, 0);
    this.rightLeg.add(makeBox(0.16, 0.42, 0.16, armorMat, -0.2, 0));
    this.rightShin.position.set(0, -0.42, 0);
    this.rightShin.add(makeBox(0.14, 0.42, 0.15, suitMat, -0.2, 0));
    this.rightShin.add(makeBox(0.16, 0.1, 0.24, accentMat, -0.41, 0.04));
    this.rightLeg.add(this.rightShin);
    this.hips.add(this.rightLeg);

    // Vòng bóng mềm dưới chân (giúp căn điểm tiếp đất chuẩn xác cả ở mức đồ họa Thấp)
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
    const { dt, state, horizontalSpeed, facingYaw, justLanded, groundShadowY } = input;
    this.root.rotation.y = facingYaw;

    if (justLanded) {
      this.landSquash = 0.14;
    }
    this.landSquash = damp(this.landSquash, 0, 14, dt);
    this.idleTime += dt;

    let targetHipsY = 0.92 - this.landSquash;
    let targetTorsoLeanX = 0;
    let targetTorsoTwistY = 0;
    let targetHeadPitch = 0;
    let targetScarfPitch = 0.14;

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
      const breath = Math.sin(this.idleTime * 2.4);
      targetHipsY += breath * 0.015;
      targetTorsoLeanX = breath * 0.02 + this.landSquash * 0.8;
      targetHeadPitch = -breath * 0.025;
      targetLeftArmZ = 0.1 + breath * 0.02;
      targetRightArmZ = -0.1 - breath * 0.02;
      targetLeftForearmX = -0.22;
      targetRightForearmX = -0.22;
      targetLeftShinX = this.landSquash * 2.2;
      targetRightShinX = this.landSquash * 2.2;
      targetLeftLegX = -this.landSquash * 1.1;
      targetRightLegX = -this.landSquash * 1.1;
    } else if (state === 'walk' || state === 'run') {
      const isRun = state === 'run';
      const freq = isRun ? 10.5 : 6.8;
      const stride = isRun ? 0.88 : 0.48;
      const speedFactor = Math.min(1.2, Math.max(0.45, horizontalSpeed / (isRun ? 8.2 : 3.5)));

      this.cycleTime += dt * freq * speedFactor;
      const s = Math.sin(this.cycleTime);
      const c = Math.cos(this.cycleTime);
      const bounce = Math.abs(s) * (isRun ? 0.065 : 0.028);

      targetHipsY += bounce;
      targetTorsoLeanX = isRun ? 0.22 : 0.07;
      targetTorsoTwistY = -s * (isRun ? 0.16 : 0.08);
      targetHeadPitch = isRun ? -0.12 : -0.03;
      targetScarfPitch = (isRun ? 0.78 : 0.36) + Math.abs(c) * 0.14;

      // Trong hệ tọa độ nhân vật hướng mặt về +Z: xoay trục X âm đưa đùi về trước, X dương gập gối về sau
      targetLeftLegX = -s * stride;
      targetRightLegX = s * stride;
      targetLeftShinX = Math.max(0.05, s * stride * (isRun ? 1.25 : 0.85));
      targetRightShinX = Math.max(0.05, -s * stride * (isRun ? 1.25 : 0.85));

      // Tay đánh ngược pha với chân
      const armSwing = isRun ? 0.82 : 0.42;
      targetLeftArmX = s * armSwing;
      targetRightArmX = -s * armSwing;
      targetLeftArmZ = isRun ? 0.14 : 0.08;
      targetRightArmZ = isRun ? -0.14 : -0.08;
      targetLeftForearmX = isRun ? -0.75 - Math.max(0, -s) * 0.35 : -0.32;
      targetRightForearmX = isRun ? -0.75 - Math.max(0, s) * 0.35 : -0.32;
    } else if (state === 'jump') {
      targetHipsY = 0.96;
      targetTorsoLeanX = 0.12;
      targetHeadPitch = -0.14;
      targetScarfPitch = 0.95;

      // Một chân co cao lấy đà, một chân duỗi phía sau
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
    } else {
      // state === 'fall'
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
    }

    const blendSpeed = 16;
    this.hips.position.y = damp(this.hips.position.y, targetHipsY, blendSpeed, dt);
    this.torso.rotation.x = damp(this.torso.rotation.x, targetTorsoLeanX, blendSpeed, dt);
    this.torso.rotation.y = damp(this.torso.rotation.y, targetTorsoTwistY, blendSpeed, dt);
    this.head.rotation.x = damp(this.head.rotation.x, targetHeadPitch, blendSpeed, dt);
    this.scarf.rotation.x = damp(this.scarf.rotation.x, targetScarfPitch, 12, dt);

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

    // Cập nhật vị trí & độ thu nhỏ của bóng tròn dưới chân theo độ cao so với mặt đất
    const heightAboveGround = Math.max(0, this.root.position.y - groundShadowY);
    const shadowScale = Math.max(0.45, 1 - heightAboveGround * 0.16);
    this.blobShadow.position.set(this.root.position.x, groundShadowY + 0.02, this.root.position.z);
    this.blobShadow.scale.set(shadowScale, 1, shadowScale);
  }

  public dispose(): void {
    for (const g of this.geometries) {
      g.dispose();
    }
    for (const m of this.materials) {
      m.dispose();
    }
  }
}
