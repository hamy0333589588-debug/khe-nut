export interface ControlSnapshot {
  readonly moveX: number;
  readonly moveZ: number;
  readonly magnitude: number;
  readonly jumpPressed: boolean;
  readonly lookDeltaYaw: number;
  readonly lookDeltaPitch: number;
}

/**
 * Chuẩn hóa tọa độ kéo ngón tay thành vector joystick [-1..1] có vùng chết (deadzone).
 */
export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = 0.08
): { readonly moveX: number; readonly moveZ: number; readonly magnitude: number; readonly clampedDx: number; readonly clampedDy: number } {
  const safeMax = Math.max(10, maxRadius);
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-4) {
    return { moveX: 0, moveZ: 0, magnitude: 0, clampedDx: 0, clampedDy: 0 };
  }

  const clampedDist = Math.min(dist, safeMax);
  const ux = dx / dist;
  const uy = dy / dist;
  const rawMag = clampedDist / safeMax;

  if (rawMag < deadzone) {
    return {
      moveX: 0,
      moveZ: 0,
      magnitude: 0,
      clampedDx: ux * clampedDist,
      clampedDy: uy * clampedDist
    };
  }

  const remappedMag = Math.min(1, (rawMag - deadzone) / (1 - deadzone));
  return {
    moveX: ux * remappedMag,
    moveZ: uy * remappedMag,
    magnitude: remappedMag,
    clampedDx: ux * clampedDist,
    clampedDy: uy * clampedDist
  };
}

/**
 * Giao diện điều khiển cảm ứng đa chạm cho Safari iPhone (Joystick trái + Vuốt camera phải + Nút Nhảy phải)
 * kèm điều khiển phụ bằng bàn phím WASD/Space và chuột trên máy tính.
 */
export class TouchAndDesktopControls {
  private readonly hudRoot: HTMLElement;
  private readonly joystickZone: HTMLElement;
  private readonly joystickBase: HTMLElement;
  private readonly joystickKnob: HTMLElement;
  private readonly jumpBtn: HTMLButtonElement;

  private joystickTouchId: number | null = null;
  private joystickOriginX = 0;
  private joystickOriginY = 0;
  private readonly joystickMaxRadius = 48;

  private cameraTouchId: number | null = null;
  private lastCamX = 0;
  private lastCamY = 0;

  private stickMoveX = 0;
  private stickMoveZ = 0;
  private stickMagnitude = 0;

  private pendingJump = false;
  private pendingLookYaw = 0;
  private pendingLookPitch = 0;

  // Hỗ trợ phụ trên máy tính (WASD + Chuột)
  private readonly keysDown = new Set<string>();
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  private readonly touchSensitivity = 0.0054;
  private readonly mouseSensitivity = 0.0042;

  public constructor(parent: HTMLElement, interactionLayer: HTMLElement) {
    this.hudRoot = document.createElement('div');
    this.hudRoot.className = 'controls-hud';
    this.hudRoot.innerHTML = `
      <div class="joystick-zone" id="joystick-zone" aria-label="Joystick di chuyển">
        <div class="joystick-base" id="joystick-base">
          <div class="joystick-knob" id="joystick-knob"></div>
        </div>
      </div>

      <div class="action-buttons-zone">
        <button type="button" class="jump-btn" id="btn-jump" aria-label="Nhảy">
          NHẢY
        </button>
      </div>
    `;
    parent.appendChild(this.hudRoot);

    const jZone = this.hudRoot.querySelector<HTMLElement>('#joystick-zone');
    const jBase = this.hudRoot.querySelector<HTMLElement>('#joystick-base');
    const jKnob = this.hudRoot.querySelector<HTMLElement>('#joystick-knob');
    const jmpBtn = this.hudRoot.querySelector<HTMLButtonElement>('#btn-jump');

    if (!jZone || !jBase || !jKnob || !jmpBtn) {
      throw new Error('Không thể khởi tạo giao diện điều khiển cảm ứng.');
    }

    this.joystickZone = jZone;
    this.joystickBase = jBase;
    this.joystickKnob = jKnob;
    this.jumpBtn = jmpBtn;

    this.bindJoystickEvents();
    this.bindJumpEvents();
    this.bindCameraSwipeEvents(interactionLayer);
    this.bindDesktopEvents(interactionLayer);
  }

  private bindJoystickEvents(): void {
    this.joystickZone.addEventListener(
      'touchstart',
      (e: TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.joystickTouchId !== null) {
          return;
        }
        const touch = e.changedTouches[0];
        if (!touch) return;

        this.joystickTouchId = touch.identifier;
        const rect = this.joystickBase.getBoundingClientRect();
        this.joystickOriginX = rect.left + rect.width * 0.5;
        this.joystickOriginY = rect.top + rect.height * 0.5;
        this.joystickBase.classList.add('is-active');
        this.updateStickFromPoint(touch.clientX, touch.clientY);
      },
      { passive: false }
    );

    window.addEventListener(
      'touchmove',
      (e: TouchEvent) => {
        if (this.joystickTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i += 1) {
          const t = e.changedTouches[i];
          if (t && t.identifier === this.joystickTouchId) {
            this.updateStickFromPoint(t.clientX, t.clientY);
            break;
          }
        }
      },
      { passive: false }
    );

    const endJoystickTouch = (e: TouchEvent): void => {
      if (this.joystickTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i += 1) {
        const t = e.changedTouches[i];
        if (t && t.identifier === this.joystickTouchId) {
          this.resetJoystick();
          break;
        }
      }
    };

    window.addEventListener('touchend', endJoystickTouch, { passive: false });
    window.addEventListener('touchcancel', endJoystickTouch, { passive: false });
  }

  private updateStickFromPoint(clientX: number, clientY: number): void {
    const dx = clientX - this.joystickOriginX;
    const dy = clientY - this.joystickOriginY;
    const vec = computeJoystickVector(dx, dy, this.joystickMaxRadius);

    this.stickMoveX = vec.moveX;
    this.stickMoveZ = vec.moveZ;
    this.stickMagnitude = vec.magnitude;
    this.joystickKnob.style.transform = `translate3d(${vec.clampedDx.toFixed(1)}px, ${vec.clampedDy.toFixed(1)}px, 0)`;
    this.joystickBase.classList.toggle('is-running', vec.magnitude >= 0.56);
  }

  private resetJoystick(): void {
    this.joystickTouchId = null;
    this.stickMoveX = 0;
    this.stickMoveZ = 0;
    this.stickMagnitude = 0;
    this.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
    this.joystickBase.classList.remove('is-active', 'is-running');
  }

  private bindJumpEvents(): void {
    this.jumpBtn.addEventListener(
      'touchstart',
      (e: TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
        this.pendingJump = true;
        this.jumpBtn.classList.add('is-pressed');
      },
      { passive: false }
    );

    const releaseBtn = (e: TouchEvent): void => {
      e.preventDefault();
      this.jumpBtn.classList.remove('is-pressed');
    };
    this.jumpBtn.addEventListener('touchend', releaseBtn, { passive: false });
    this.jumpBtn.addEventListener('touchcancel', releaseBtn, { passive: false });

    // Hỗ trợ click chuột vào nút Nhảy trên máy tính
    this.jumpBtn.addEventListener('mousedown', (e: MouseEvent) => {
      e.stopPropagation();
      this.pendingJump = true;
      this.jumpBtn.classList.add('is-pressed');
    });
    window.addEventListener('mouseup', () => {
      this.jumpBtn.classList.remove('is-pressed');
    });
  }

  private bindCameraSwipeEvents(interactionLayer: HTMLElement): void {
    interactionLayer.addEventListener(
      'touchstart',
      (e: TouchEvent) => {
        e.preventDefault();
        if (this.cameraTouchId !== null) {
          return;
        }
        for (let i = 0; i < e.changedTouches.length; i += 1) {
          const t = e.changedTouches[i];
          if (!t || t.identifier === this.joystickTouchId) {
            continue;
          }
          // Ưu tiên nửa phải hoặc vùng trống ngoài joystick cho xoay camera
          this.cameraTouchId = t.identifier;
          this.lastCamX = t.clientX;
          this.lastCamY = t.clientY;
          break;
        }
      },
      { passive: false }
    );

    window.addEventListener(
      'touchmove',
      (e: TouchEvent) => {
        if (this.cameraTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i += 1) {
          const t = e.changedTouches[i];
          if (t && t.identifier === this.cameraTouchId) {
            const dx = t.clientX - this.lastCamX;
            const dy = t.clientY - this.lastCamY;
            this.lastCamX = t.clientX;
            this.lastCamY = t.clientY;
            this.pendingLookYaw += dx * this.touchSensitivity;
            this.pendingLookPitch += dy * this.touchSensitivity;
            break;
          }
        }
      },
      { passive: false }
    );

    const endCameraTouch = (e: TouchEvent): void => {
      if (this.cameraTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i += 1) {
        const t = e.changedTouches[i];
        if (t && t.identifier === this.cameraTouchId) {
          this.cameraTouchId = null;
          break;
        }
      }
    };

    window.addEventListener('touchend', endCameraTouch, { passive: false });
    window.addEventListener('touchcancel', endCameraTouch, { passive: false });
  }

  private bindDesktopEvents(interactionLayer: HTMLElement): void {
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      this.keysDown.add(e.code);
      if (e.code === 'Space' && !e.repeat) {
        this.pendingJump = true;
      }
    });

    window.addEventListener('keyup', (e: KeyboardEvent) => {
      this.keysDown.delete(e.code);
    });

    interactionLayer.addEventListener('mousedown', (e: MouseEvent) => {
      if (e.button !== 0 && e.button !== 2) return;
      this.mouseDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });

    window.addEventListener('mousemove', (e: MouseEvent) => {
      if (!this.mouseDragging) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.pendingLookYaw += dx * this.mouseSensitivity;
      this.pendingLookPitch += dy * this.mouseSensitivity;
    });

    window.addEventListener('mouseup', () => {
      this.mouseDragging = false;
    });

    window.addEventListener('blur', () => {
      this.resetAll();
    });
  }

  public resetAll(): void {
    this.resetJoystick();
    this.cameraTouchId = null;
    this.mouseDragging = false;
    this.keysDown.clear();
    this.pendingJump = false;
    this.pendingLookYaw = 0;
    this.pendingLookPitch = 0;
    this.jumpBtn.classList.remove('is-pressed');
  }

  public consumeSnapshot(): ControlSnapshot {
    let moveX = this.stickMoveX;
    let moveZ = this.stickMoveZ;
    let magnitude = this.stickMagnitude;

    // Nếu không kéo joystick cảm ứng, kiểm tra phím WASD / Mũi tên trên máy tính
    if (magnitude === 0 && this.keysDown.size > 0) {
      let kx = 0;
      let kz = 0;
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kx -= 1;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kx += 1;
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) kz -= 1;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) kz += 1;

      const kLen = Math.hypot(kx, kz);
      if (kLen > 0) {
        const walkMod =
          this.keysDown.has('ShiftLeft') ||
          this.keysDown.has('ShiftRight') ||
          this.keysDown.has('AltLeft');
        const speedMag = walkMod ? 0.45 : 1.0;
        moveX = (kx / kLen) * speedMag;
        moveZ = (kz / kLen) * speedMag;
        magnitude = speedMag;
      }
    }

    const snap: ControlSnapshot = {
      moveX,
      moveZ,
      magnitude,
      jumpPressed: this.pendingJump,
      lookDeltaYaw: this.pendingLookYaw,
      lookDeltaPitch: this.pendingLookPitch
    };

    this.pendingJump = false;
    this.pendingLookYaw = 0;
    this.pendingLookPitch = 0;
    return snap;
  }

  public destroy(): void {
    this.hudRoot.remove();
  }
}
