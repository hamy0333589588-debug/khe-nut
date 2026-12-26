import type RAPIER from '@dimforge/rapier3d-compat';
import type { HeroMotionState } from './hero-avatar';
import { HEROES_DATA, type HeroId } from '../data/game-data';

export const CAPSULE_HALF_HEIGHT = 0.54;
export const CAPSULE_RADIUS = 0.36;
export const CAPSULE_CENTER_OFFSET_Y = CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS; // 0.90m

export const RUN_STICK_THRESHOLD = 0.56;
export const GRAVITY = 21.5;
export const MAX_FALL_SPEED = -26.0;

export interface PlayerMoveInput {
  readonly moveX: number;
  readonly moveZ: number;
  readonly magnitude: number;
  readonly jumpPressed: boolean;
  readonly cameraYaw: number;
  /** Ghi đè hướng mặt khi đang khóa mục tiêu hoặc tung đòn */
  readonly overrideFacingYaw?: number | null;
  /** Khóa chuyển động thường khi đang tung chiêu / lướt */
  readonly lockNormalMovement?: boolean;
  /** Trạng thái diễn hoạt chiến đấu đang ưu tiên */
  readonly activeCombatPose?: HeroMotionState | null;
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
  readonly canAirDash: boolean;
}

export function lerpAngleShortest(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) {
    diff += Math.PI * 2;
  }
  return current + diff * Math.min(1, Math.max(0, t));
}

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
 * Bộ điều khiển Lôi Vũ trên Rapier: hỗ trợ đi, chạy, nhảy, né mặt đất và lướt trên không.
 */
export class PlayerController {
  public readonly body: RAPIER.RigidBody;
  public readonly collider: RAPIER.Collider;

  private readonly world: RAPIER.World;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly shadowRay: RAPIER.Ray;
  private readonly desiredDelta = { x: 0, y: 0, z: 0 };
  private readonly nextBodyPos = { x: 0, y: 0, z: 0 };

  private velX = 0;
  private velZ = 0;
  private verticalVelocity = 0;
  private facingYaw = Math.PI;
  private wasGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private airDashAvailable = false;
  private walkSpeed = HEROES_DATA.loi_vu.walkSpeed;
  private runSpeed = HEROES_DATA.loi_vu.runSpeed;
  private jumpVelocity = HEROES_DATA.loi_vu.jumpVelocity;

  // Xung lực lướt tạm thời (Né / Lướt trên không / Tia Chớp Lướt / Lunge combo)
  private impulseTimeLeft = 0;
  private impulseVelX = 0;
  private impulseVelY: number | null = null;
  private impulseVelZ = 0;

  public constructor(
    rapier: typeof RAPIER,
    world: RAPIER.World,
    spawnX = 0,
    spawnFeetY = 0.2,
    spawnZ = 22
  ) {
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

  public setHeroProfile(heroId: HeroId): void {
    const cfg = HEROES_DATA[heroId];
    this.walkSpeed = cfg.walkSpeed;
    this.runSpeed = cfg.runSpeed;
    this.jumpVelocity = cfg.jumpVelocity;
  }

  public triggerVerticalLaunch(velocityY: number): void {
    this.verticalVelocity = velocityY;
    this.wasGrounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.controller.disableSnapToGround();
  }

  public triggerGrappleLaunch(vx: number, vy: number, vz: number, durationSec: number): void {
    this.impulseVelX = vx;
    this.impulseVelY = vy;
    this.impulseVelZ = vz;
    this.impulseTimeLeft = durationSec;
    this.wasGrounded = false;
    this.coyoteTimer = 0;
    this.controller.disableSnapToGround();
    if (Math.hypot(vx, vz) > 0.1) {
      this.facingYaw = Math.atan2(vx, vz);
    }
  }

  public getFacingYaw(): number {
    return this.facingYaw;
  }

  public isGrounded(): boolean {
    return this.wasGrounded;
  }

  public canAirDash(): boolean {
    return !this.wasGrounded && this.airDashAvailable;
  }

  public consumeAirDash(): void {
    this.airDashAvailable = false;
  }

  public teleport(feetX: number, feetY: number, feetZ: number): void {
    this.velX = 0;
    this.velZ = 0;
    this.verticalVelocity = 0;
    this.impulseTimeLeft = 0;
    this.body.setNextKinematicTranslation({
      x: feetX,
      y: feetY + CAPSULE_CENTER_OFFSET_Y,
      z: feetZ
    });
    this.body.setTranslation(
      { x: feetX, y: feetY + CAPSULE_CENTER_OFFSET_Y, z: feetZ },
      true
    );
  }

  public triggerDashImpulse(
    dirX: number,
    dirZ: number,
    speed: number,
    durationSec: number,
    freezeGravity = false
  ): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    this.impulseVelX = (dirX / len) * speed;
    this.impulseVelZ = (dirZ / len) * speed;
    this.impulseVelY = freezeGravity ? 0.5 : null;
    this.impulseTimeLeft = durationSec;
    this.facingYaw = Math.atan2(dirX / len, dirZ / len);
  }

  public step(rawDt: number, input: PlayerMoveInput): PlayerFrameOutput {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (input.jumpPressed && !input.lockNormalMovement) {
      this.jumpBufferTimer = 0.14;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    const clampedMag = Math.min(1, Math.max(0, input.magnitude));
    const isMovingStick = clampedMag >= 0.08 && !input.lockNormalMovement;
    const isRunIntent = clampedMag >= RUN_STICK_THRESHOLD;

    let targetVelX = 0;
    let targetVelZ = 0;

    if (isMovingStick) {
      const { dirX, dirZ } = computeWorldMoveDirection(input.moveX, input.moveZ, input.cameraYaw);
      const targetSpeed = isRunIntent
        ? this.walkSpeed + ((clampedMag - RUN_STICK_THRESHOLD) / (1 - RUN_STICK_THRESHOLD)) * (this.runSpeed - this.walkSpeed)
        : (clampedMag / RUN_STICK_THRESHOLD) * this.walkSpeed;

      targetVelX = dirX * targetSpeed;
      targetVelZ = dirZ * targetSpeed;

      if (input.overrideFacingYaw === undefined || input.overrideFacingYaw === null) {
        const targetYaw = Math.atan2(dirX, dirZ);
        this.facingYaw = lerpAngleShortest(this.facingYaw, targetYaw, 1 - Math.exp(-15 * dt));
      }
    }

    if (input.overrideFacingYaw !== undefined && input.overrideFacingYaw !== null) {
      this.facingYaw = lerpAngleShortest(this.facingYaw, input.overrideFacingYaw, 1 - Math.exp(-20 * dt));
    }

    if (this.impulseTimeLeft > 0) {
      this.impulseTimeLeft = Math.max(0, this.impulseTimeLeft - dt);
      this.velX = this.impulseVelX;
      this.velZ = this.impulseVelZ;
      if (this.impulseVelY !== null) {
        this.verticalVelocity = this.impulseVelY;
      } else {
        this.verticalVelocity = Math.max(MAX_FALL_SPEED, this.verticalVelocity - GRAVITY * dt);
      }
    } else {
      const accelRate = this.wasGrounded ? 19 : 8.0;
      const blend = 1 - Math.exp(-accelRate * dt);
      this.velX += (targetVelX - this.velX) * blend;
      this.velZ += (targetVelZ - this.velZ) * blend;

      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.verticalVelocity = this.jumpVelocity;
        this.jumpBufferTimer = 0;
        this.coyoteTimer = 0;
        this.wasGrounded = false;
        this.airDashAvailable = true;
      } else {
        this.verticalVelocity = Math.max(MAX_FALL_SPEED, this.verticalVelocity - GRAVITY * dt);
      }
    }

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
    const minX = currentPos.z < -100 ? -149.2 : -99.2;
    const maxX = currentPos.z < -100 ? 149.2 : 99.2;
    this.nextBodyPos.x = Math.max(minX, Math.min(maxX, currentPos.x + corrected.x));
    this.nextBodyPos.y = currentPos.y + corrected.y;
    this.nextBodyPos.z = Math.max(-399.2, Math.min(99.2, currentPos.z + corrected.z));

    if (this.nextBodyPos.y < CAPSULE_CENTER_OFFSET_Y) {
      this.nextBodyPos.y = CAPSULE_CENTER_OFFSET_Y;
    }

    this.body.setNextKinematicTranslation(this.nextBodyPos);
    this.world.step();

    const justLanded = !this.wasGrounded && grounded && this.verticalVelocity < -2.2;

    if (grounded) {
      this.verticalVelocity = -0.5;
      this.coyoteTimer = 0.12;
      this.airDashAvailable = true;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      if (this.verticalVelocity > 0 && corrected.y < this.desiredDelta.y * 0.35) {
        this.verticalVelocity = 0;
      }
    }
    this.wasGrounded = grounded;

    const feetX = this.nextBodyPos.x;
    const feetY = this.nextBodyPos.y - CAPSULE_CENTER_OFFSET_Y;
    const feetZ = this.nextBodyPos.z;
    const horizontalSpeed = Math.hypot(corrected.x / dt, corrected.z / dt);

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
    if (input.activeCombatPose) {
      motionState = input.activeCombatPose;
    } else if (!grounded) {
      motionState = this.verticalVelocity > 0.35 ? 'jump' : 'fall';
    } else if (isMovingStick && horizontalSpeed > 0.25) {
      motionState = isRunIntent && horizontalSpeed > this.walkSpeed * 1.05 ? 'run' : 'walk';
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
      groundShadowY: Math.max(0, groundShadowY),
      canAirDash: this.canAirDash()
    };
  }

  public dispose(): void {
    this.controller.free();
  }
}
