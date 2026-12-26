import type RAPIER from '@dimforge/rapier3d-compat';
import type { HeroMotionState } from './hero-avatar';

export const CAPSULE_HALF_HEIGHT = 0.54;
export const CAPSULE_RADIUS = 0.36;
export const CAPSULE_CENTER_OFFSET_Y = CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS; // 0.90m

export const WALK_SPEED = 3.6;
export const RUN_SPEED = 8.4;
export const RUN_STICK_THRESHOLD = 0.56;
export const JUMP_VELOCITY = 8.0;
export const GRAVITY = 21.5;
export const MAX_FALL_SPEED = -26.0;

export interface PlayerMoveInput {
  /** Giá trị trục ngang joystick (-1 trái .. +1 phải) */
  readonly moveX: number;
  /** Giá trị trục dọc joystick (-1 tiến về trước .. +1 lùi về sau) */
  readonly moveZ: number;
  /** Độ lớn cần gạt (0 .. 1) */
  readonly magnitude: number;
  /** Người chơi vừa bấm nút Nhảy trong khung hình này */
  readonly jumpPressed: boolean;
  /** Góc hướng ngang hiện tại của camera (radian) */
  readonly cameraYaw: number;
}

export interface PlayerFrameOutput {
  readonly feetX: number;
  readonly feetY: number;
  readonly feetZ: number;
  readonly facingYaw: number;
  readonly horizontalSpeed: number;
  readonly verticalVelocity: number;
  readonly grounded: boolean;
  readonly justLanded: boolean;
  readonly motionState: HeroMotionState;
  readonly groundShadowY: number;
}

/**
 * Nội suy góc ngắn nhất tránh quay vòng 360 độ khi vượt qua -PI / +PI.
 */
export function lerpAngleShortest(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) {
    diff += Math.PI * 2;
  }
  return current + diff * Math.min(1, Math.max(0, t));
}

/**
 * Tính vector di chuyển trên mặt phẳng thế giới (X, Z) dựa trên góc xoay ngang của camera.
 */
export function computeWorldMoveDirection(
  moveX: number,
  moveZ: number,
  cameraYaw: number
): { readonly dirX: number; readonly dirZ: number } {
  const len = Math.hypot(moveX, moveZ);
  if (len < 1e-4) {
    return { dirX: 0, dirZ: 0 };
  }
  const nx = moveX / len;
  const nz = moveZ / len;

  // Camera nằm ở hướng offset (sin(yaw), cos(yaw)) so với nhân vật,
  // nên hướng tiến về phía trước màn hình (moveZ < 0) là (-sin(yaw), -cos(yaw)).
  const forwardX = -Math.sin(cameraYaw);
  const forwardZ = -Math.cos(cameraYaw);
  const rightX = Math.cos(cameraYaw);
  const rightZ = -Math.sin(cameraYaw);

  const forwardAmount = -nz;
  const dirX = rightX * nx + forwardX * forwardAmount;
  const dirZ = rightZ * nx + forwardZ * forwardAmount;
  const outLen = Math.hypot(dirX, dirZ) || 1;

  return {
    dirX: dirX / outLen,
    dirZ: dirZ / outLen
  };
}

/**
 * Bộ điều khiển nhân vật bằng KinematicCharacterController của Rapier.
 * Đảm bảo leo vỉa hè mượt, va chạm tường/tòa nhà chuẩn và không bao giờ lọt xuống đất.
 */
export class PlayerController {
  public readonly body: RAPIER.RigidBody;
  public readonly collider: RAPIER.Collider;

  private readonly rapier: typeof RAPIER;
  private readonly world: RAPIER.World;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly shadowRay: RAPIER.Ray;
  private readonly desiredDelta = { x: 0, y: 0, z: 0 };
  private readonly nextBodyPos = { x: 0, y: 0, z: 0 };

  private velX = 0;
  private velZ = 0;
  private verticalVelocity = 0;
  private facingYaw = Math.PI; // Ban đầu quay mặt về phía Đài kỷ niệm Quảng trường (-Z)
  private wasGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;

  public constructor(
    rapier: typeof RAPIER,
    world: RAPIER.World,
    spawnX = 0,
    spawnFeetY = 0.2,
    spawnZ = 8
  ) {
    this.rapier = rapier;
    this.world = world;

    const bodyDesc = rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(
      spawnX,
      spawnFeetY + CAPSULE_CENTER_OFFSET_Y,
      spawnZ
    );
    this.body = world.createRigidBody(bodyDesc);

    const colliderDesc = rapier.ColliderDesc.capsule(CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS);
    this.collider = world.createCollider(colliderDesc, this.body);

    this.controller = world.createCharacterController(0.03);
    this.controller.enableAutostep(0.28, 0.18, false);
    this.controller.enableSnapToGround(0.24);
    this.controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((55 * Math.PI) / 180);

    this.shadowRay = new rapier.Ray({ x: spawnX, y: spawnFeetY + 0.5, z: spawnZ }, { x: 0, y: -1, z: 0 });
  }

  public step(rawDt: number, input: PlayerMoveInput): PlayerFrameOutput {
    // Khóa dt tối đa 0.05s để dù Safari khựng nhẹ nhân vật cũng không bao giờ xuyên qua sàn
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (input.jumpPressed) {
      this.jumpBufferTimer = 0.14;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    const clampedMag = Math.min(1, Math.max(0, input.magnitude));
    const isMovingStick = clampedMag >= 0.08;
    const isRunIntent = clampedMag >= RUN_STICK_THRESHOLD;

    let targetVelX = 0;
    let targetVelZ = 0;

    if (isMovingStick) {
      const { dirX, dirZ } = computeWorldMoveDirection(input.moveX, input.moveZ, input.cameraYaw);
      const targetSpeed = isRunIntent
        ? WALK_SPEED + ((clampedMag - RUN_STICK_THRESHOLD) / (1 - RUN_STICK_THRESHOLD)) * (RUN_SPEED - WALK_SPEED)
        : (clampedMag / RUN_STICK_THRESHOLD) * WALK_SPEED;

      targetVelX = dirX * targetSpeed;
      targetVelZ = dirZ * targetSpeed;

      const targetYaw = Math.atan2(dirX, dirZ);
      this.facingYaw = lerpAngleShortest(this.facingYaw, targetYaw, 1 - Math.exp(-14 * dt));
    }

    const accelRate = this.wasGrounded ? 18 : 7.5;
    const blend = 1 - Math.exp(-accelRate * dt);
    this.velX += (targetVelX - this.velX) * blend;
    this.velZ += (targetVelZ - this.velZ) * blend;

    // Nhảy với Coyote Time & Jump Buffer cho cảm ứng nhạy mượt
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.verticalVelocity = JUMP_VELOCITY;
      this.jumpBufferTimer = 0;
      this.coyoteTimer = 0;
      this.wasGrounded = false;
    } else {
      this.verticalVelocity = Math.max(MAX_FALL_SPEED, this.verticalVelocity - GRAVITY * dt);
    }

    // Khi đang bật nhảy bay lên thì tắt snapToGround để không bị hút dính lại mặt đất
    if (this.verticalVelocity > 0.1) {
      this.controller.disableSnapToGround();
    } else {
      this.controller.enableSnapToGround(0.24);
    }

    this.desiredDelta.x = this.velX * dt;
    this.desiredDelta.y = this.verticalVelocity * dt;
    this.desiredDelta.z = this.velZ * dt;

    this.controller.computeColliderMovement(this.collider, this.desiredDelta);
    const corrected = this.controller.computedMovement();
    const grounded = this.controller.computedGrounded() && this.verticalVelocity <= 0.15;

    const currentPos = this.body.translation();
    this.nextBodyPos.x = Math.max(-99.2, Math.min(99.2, currentPos.x + corrected.x));
    this.nextBodyPos.y = currentPos.y + corrected.y;
    this.nextBodyPos.z = Math.max(-99.2, Math.min(99.2, currentPos.z + corrected.z));

    // Chốt bảo vệ an toàn cuối cùng chống lọt xuống dưới mặt nền (y = 0)
    if (this.nextBodyPos.y < CAPSULE_CENTER_OFFSET_Y) {
      this.nextBodyPos.y = CAPSULE_CENTER_OFFSET_Y;
    }

    this.body.setNextKinematicTranslation(this.nextBodyPos);
    this.world.step();

    const justLanded = !this.wasGrounded && grounded && this.verticalVelocity < -2.2;

    if (grounded) {
      this.verticalVelocity = -0.5;
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      // Nếu nhảy đập đầu vào trần/mái hiên thì triệt tiêu vận tốc bay lên
      if (this.verticalVelocity > 0 && corrected.y < this.desiredDelta.y * 0.35) {
        this.verticalVelocity = 0;
      }
    }
    this.wasGrounded = grounded;

    const feetX = this.nextBodyPos.x;
    const feetY = this.nextBodyPos.y - CAPSULE_CENTER_OFFSET_Y;
    const feetZ = this.nextBodyPos.z;
    const horizontalSpeed = Math.hypot(corrected.x / dt, corrected.z / dt);

    // Dò độ cao mặt đất ngay dưới chân cho vòng bóng tròn
    this.shadowRay.origin.x = feetX;
    this.shadowRay.origin.y = feetY + 0.5;
    this.shadowRay.origin.z = feetZ;
    const shadowHit = this.world.castRay(
      this.shadowRay,
      20,
      true,
      undefined,
      undefined,
      this.collider,
      this.body
    );
    const groundShadowY = shadowHit ? feetY + 0.5 - shadowHit.timeOfImpact : 0;

    let motionState: HeroMotionState = 'idle';
    if (!grounded) {
      motionState = this.verticalVelocity > 0.35 ? 'jump' : 'fall';
    } else if (isMovingStick && horizontalSpeed > 0.25) {
      motionState = isRunIntent && horizontalSpeed > WALK_SPEED * 1.05 ? 'run' : 'walk';
    }

    return {
      feetX,
      feetY,
      feetZ,
      facingYaw: this.facingYaw,
      horizontalSpeed,
      verticalVelocity: this.verticalVelocity,
      grounded,
      justLanded,
      motionState,
      groundShadowY: Math.max(0, groundShadowY)
    };
  }

  public dispose(): void {
    this.rapier;
    this.controller.free();
  }
}
