import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';

export const MIN_CAMERA_PITCH = -0.18;
export const MAX_CAMERA_PITCH = 1.08;
export const DEFAULT_CAMERA_DISTANCE = 5.2;
export const MIN_CAMERA_DISTANCE = 0.85;
export const CAMERA_PROBE_RADIUS = 0.22;
export const CAMERA_WALL_PADDING = 0.14;

export function clampCameraPitch(pitch: number): number {
  return Math.max(MIN_CAMERA_PITCH, Math.min(MAX_CAMERA_PITCH, pitch));
}

/**
 * Camera góc nhìn thứ ba xoay mượt bằng vuốt cảm ứng bên phải và chống xuyên tường
 * bằng phép quét hình cầu (Sphere ShapeCast) trên thế giới vật lý Rapier.
 */
export class ThirdPersonCamera {
  public readonly camera: THREE.PerspectiveCamera;

  private yaw = 0; // Camera đặt phía +Z nhìn về hướng -Z (sau lưng nhân vật lúc khởi đầu)
  private pitch = 0.32;
  private currentDistance = DEFAULT_CAMERA_DISTANCE;
  private shakeIntensity = 0;

  private readonly pivotPos = new THREE.Vector3(0, 1.55, 8);
  private readonly targetPivot = new THREE.Vector3();
  private readonly desiredDir = { x: 0, y: 0, z: 0 };
  private readonly shapePos = { x: 0, y: 0, z: 0 };
  private readonly identityRot = { x: 0, y: 0, z: 0, w: 1 };
  private readonly probeShape: RAPIER.Ball;

  public constructor(rapier: typeof RAPIER, aspect: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.15, 280);
    this.probeShape = new rapier.Ball(CAMERA_PROBE_RADIUS);
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getPitch(): number {
    return this.pitch;
  }

  public applyLookDelta(deltaYaw: number, deltaPitch: number): void {
    this.yaw -= deltaYaw;
    this.pitch = clampCameraPitch(this.pitch + deltaPitch);
  }

  public addShake(intensity: number): void {
    this.shakeIntensity = Math.min(0.45, Math.max(this.shakeIntensity, intensity));
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public update(
    dt: number,
    feetX: number,
    feetY: number,
    feetZ: number,
    world: RAPIER.World,
    excludeCollider: RAPIER.Collider,
    excludeBody: RAPIER.RigidBody
  ): void {
    // Điểm ngắm đặt ngang vai/ngực trên của nhân vật
    this.targetPivot.set(feetX, feetY + 1.42, feetZ);
    const followBlend = 1 - Math.exp(-18 * dt);
    this.pivotPos.lerp(this.targetPivot, followBlend);

    // Vector đơn vị hướng từ nhân vật ra vị trí camera trên mặt cầu (yaw, pitch)
    const cosPitch = Math.cos(this.pitch);
    const dirX = Math.sin(this.yaw) * cosPitch;
    const dirY = Math.sin(this.pitch);
    const dirZ = Math.cos(this.yaw) * cosPitch;

    this.shapePos.x = this.pivotPos.x;
    this.shapePos.y = this.pivotPos.y;
    this.shapePos.z = this.pivotPos.z;

    this.desiredDir.x = dirX;
    this.desiredDir.y = dirY;
    this.desiredDir.z = dirZ;

    // Quét quả cầu bán kính 0.22m từ vai nhân vật ra vị trí camera để chặn mọi góc tường
    const hit = world.castShape(
      this.shapePos,
      this.identityRot,
      this.desiredDir,
      this.probeShape,
      0.02,
      DEFAULT_CAMERA_DISTANCE,
      true,
      undefined,
      undefined,
      excludeCollider,
      excludeBody
    );

    let allowedDistance = DEFAULT_CAMERA_DISTANCE;
    if (hit !== null) {
      allowedDistance = Math.max(MIN_CAMERA_DISTANCE, hit.time_of_impact - CAMERA_WALL_PADDING);
    }

    // Nếu bị tường chắn thì kéo camera vào ngay lập tức (0 độ trễ), khi thoáng thì trả ra êm ái
    if (allowedDistance < this.currentDistance) {
      this.currentDistance = allowedDistance;
    } else {
      this.currentDistance += (allowedDistance - this.currentDistance) * (1 - Math.exp(-9 * dt));
    }

    let camX = this.pivotPos.x + dirX * this.currentDistance;
    let camY = Math.max(0.28, this.pivotPos.y + dirY * this.currentDistance);
    let camZ = this.pivotPos.z + dirZ * this.currentDistance;

    if (this.shakeIntensity > 0.005) {
      camX += (Math.random() - 0.5) * this.shakeIntensity;
      camY += (Math.random() - 0.5) * this.shakeIntensity * 0.7;
      camZ += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-16 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.pivotPos.x, this.pivotPos.y + 0.08, this.pivotPos.z);
  }
}
