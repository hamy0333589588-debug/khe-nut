export type CombatButtonAction =
  | 'attack'
  | 'dodge'
  | 'jump'
  | 'lock'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'ult';

export interface ControlSnapshot {
  readonly moveX: number;
  readonly moveZ: number;
  readonly magnitude: number;
  readonly jumpPressed: boolean;
  readonly jumpHeld: boolean;
  readonly jumpReleased: boolean;
  readonly attackPressed: boolean;
  readonly dodgePressed: boolean;
  readonly lockPressed: boolean;
  readonly skill1Pressed: boolean;
  readonly skill2Pressed: boolean;
  readonly skill3Pressed: boolean;
  readonly ultPressed: boolean;
  readonly lookDeltaYaw: number;
  readonly lookDeltaPitch: number;
}

export interface AbilityButtonUiState {
  readonly cooldownLeft: number;
  readonly totalCooldown: number;
  readonly enoughEnergy: boolean;
  readonly activeHighlight?: boolean;
}

export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = 0.08
): {
  readonly moveX: number;
  readonly moveZ: number;
  readonly magnitude: number;
  readonly clampedDx: number;
  readonly clampedDy: number;
} {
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

interface ButtonElements {
  readonly btn: HTMLButtonElement;
  readonly cdEl: HTMLElement | null;
  readonly labelEl: HTMLElement | null;
}

/**
 * Điều khiển đa chạm iPhone (Joystick trái + Vuốt camera phải + 8 nút chiến đấu/hồi chiêu >= 44px)
 * kèm điều khiển phụ trên máy tính.
 */
export class TouchAndDesktopControls {
  private readonly hudRoot: HTMLElement;
  private readonly joystickZone: HTMLElement;
  private readonly joystickBase: HTMLElement;
  private readonly joystickKnob: HTMLElement;
  private readonly buttons = new Map<CombatButtonAction, ButtonElements>();

  private joystickTouchId: number | null = null;
  private joystickOriginX = 0;
  private joystickOriginY = 0;
  private readonly joystickMaxRadius = 46;

  private cameraTouchId: number | null = null;
  private lastCamX = 0;
  private lastCamY = 0;

  private stickMoveX = 0;
  private stickMoveZ = 0;
  private stickMagnitude = 0;

  private readonly pendingActions = new Set<CombatButtonAction>();
  private jumpIsHeld = false;
  private pendingJumpRelease = false;
  private pendingLookYaw = 0;
  private pendingLookPitch = 0;

  private readonly keysDown = new Set<string>();
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  private readonly touchSensitivity = 0.0054;
  private readonly mouseSensitivity = 0.0042;
  private readonly onFirstInteraction?: (() => void) | undefined;

  public constructor(
    parent: HTMLElement,
    interactionLayer: HTMLElement,
    onFirstInteraction?: () => void
  ) {
    this.onFirstInteraction = onFirstInteraction;
    this.hudRoot = document.createElement('div');
    this.hudRoot.className = 'controls-hud';
    this.hudRoot.innerHTML = `
      <div class="joystick-zone" id="joystick-zone" aria-label="Joystick di chuyển">
        <div class="joystick-base" id="joystick-base">
          <div class="joystick-knob" id="joystick-knob"></div>
        </div>
      </div>

      <div class="combat-cluster" aria-label="Cụm nút chiến đấu">
        <div class="skill-arc-row">
          <button type="button" class="cbtn cbtn-skill" data-action="skill1" aria-label="Tia Chớp Lướt">
            <span class="cbtn-title">Lướt</span>
            <span class="cbtn-sub">20E</span>
            <span class="cbtn-cd"></span>
          </button>
          <button type="button" class="cbtn cbtn-skill" data-action="skill2" aria-label="Xích Sét">
            <span class="cbtn-title">Xích</span>
            <span class="cbtn-sub">25E</span>
            <span class="cbtn-cd"></span>
          </button>
          <button type="button" class="cbtn cbtn-skill" data-action="skill3" aria-label="Lưới Điện">
            <span class="cbtn-title">Lưới</span>
            <span class="cbtn-sub">30E</span>
            <span class="cbtn-cd"></span>
          </button>
          <button type="button" class="cbtn cbtn-ult" data-action="ult" aria-label="Tuyệt chiêu Bão Sét">
            <span class="cbtn-title">BÃO</span>
            <span class="cbtn-sub">60E</span>
            <span class="cbtn-cd"></span>
          </button>
        </div>

        <div class="core-action-row">
          <button type="button" class="cbtn cbtn-lock" data-action="lock" aria-label="Khóa mục tiêu">
            <span class="cbtn-title">Khóa</span>
            <span class="cbtn-cd"></span>
          </button>
          <button type="button" class="cbtn cbtn-dodge" data-action="dodge" aria-label="Né hoặc Lướt trên không">
            <span class="cbtn-title">Né</span>
            <span class="cbtn-cd"></span>
          </button>
          <button type="button" class="cbtn cbtn-jump" data-action="jump" aria-label="Nhảy">
            <span class="cbtn-title">Nhảy</span>
            <span class="cbtn-cd"></span>
          </button>
          <button type="button" class="cbtn cbtn-attack" data-action="attack" aria-label="Đánh thường">
            <span class="cbtn-title">ĐÁNH</span>
          </button>
        </div>
      </div>
    `;
    parent.appendChild(this.hudRoot);

    const jZone = this.hudRoot.querySelector<HTMLElement>('#joystick-zone');
    const jBase = this.hudRoot.querySelector<HTMLElement>('#joystick-base');
    const jKnob = this.hudRoot.querySelector<HTMLElement>('#joystick-knob');
    if (!jZone || !jBase || !jKnob) {
      throw new Error('Không thể khởi tạo Joystick.');
    }

    this.joystickZone = jZone;
    this.joystickBase = jBase;
    this.joystickKnob = jKnob;

    const actionNames: CombatButtonAction[] = [
      'attack',
      'dodge',
      'jump',
      'lock',
      'skill1',
      'skill2',
      'skill3',
      'ult'
    ];
    for (const act of actionNames) {
      const btn = this.hudRoot.querySelector<HTMLButtonElement>(`[data-action="${act}"]`);
      if (!btn) continue;
      this.buttons.set(act, {
        btn,
        cdEl: btn.querySelector<HTMLElement>('.cbtn-cd'),
        labelEl: btn.querySelector<HTMLElement>('.cbtn-title')
      });
      this.bindActionButton(act, btn);
    }

    this.bindJoystickEvents();
    this.bindCameraSwipeEvents(interactionLayer);
    this.bindDesktopEvents(interactionLayer);
  }

  private notifyInteraction(): void {
    this.onFirstInteraction?.();
  }

  private bindActionButton(action: CombatButtonAction, btn: HTMLButtonElement): void {
    btn.addEventListener(
      'touchstart',
      (e: TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
        this.notifyInteraction();
        this.pendingActions.add(action);
        if (action === 'jump') {
          this.jumpIsHeld = true;
        }
        btn.classList.add('is-pressed');
      },
      { passive: false }
    );

    const release = (e: TouchEvent): void => {
      e.preventDefault();
      if (action === 'jump' && this.jumpIsHeld) {
        this.jumpIsHeld = false;
        this.pendingJumpRelease = true;
      }
      btn.classList.remove('is-pressed');
    };
    btn.addEventListener('touchend', release, { passive: false });
    btn.addEventListener('touchcancel', release, { passive: false });

    btn.addEventListener('mousedown', (e: MouseEvent) => {
      e.stopPropagation();
      this.notifyInteraction();
      this.pendingActions.add(action);
      if (action === 'jump') {
        this.jumpIsHeld = true;
      }
      btn.classList.add('is-pressed');
    });
    window.addEventListener('mouseup', () => {
      if (action === 'jump' && this.jumpIsHeld) {
        this.jumpIsHeld = false;
        this.pendingJumpRelease = true;
      }
      btn.classList.remove('is-pressed');
    });
  }

  private bindJoystickEvents(): void {
    this.joystickZone.addEventListener(
      'touchstart',
      (e: TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
        this.notifyInteraction();
        if (this.joystickTouchId !== null) return;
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

    const endJoystick = (e: TouchEvent): void => {
      if (this.joystickTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i += 1) {
        const t = e.changedTouches[i];
        if (t && t.identifier === this.joystickTouchId) {
          this.resetJoystick();
          break;
        }
      }
    };
    window.addEventListener('touchend', endJoystick, { passive: false });
    window.addEventListener('touchcancel', endJoystick, { passive: false });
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

  private bindCameraSwipeEvents(interactionLayer: HTMLElement): void {
    interactionLayer.addEventListener(
      'touchstart',
      (e: TouchEvent) => {
        e.preventDefault();
        this.notifyInteraction();
        if (this.cameraTouchId !== null) return;
        for (let i = 0; i < e.changedTouches.length; i += 1) {
          const t = e.changedTouches[i];
          if (!t || t.identifier === this.joystickTouchId) continue;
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

    const endCam = (e: TouchEvent): void => {
      if (this.cameraTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i += 1) {
        const t = e.changedTouches[i];
        if (t && t.identifier === this.cameraTouchId) {
          this.cameraTouchId = null;
          break;
        }
      }
    };
    window.addEventListener('touchend', endCam, { passive: false });
    window.addEventListener('touchcancel', endCam, { passive: false });
  }

  private bindDesktopEvents(interactionLayer: HTMLElement): void {
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      this.notifyInteraction();
      this.keysDown.add(e.code);
      if (e.repeat) return;
      if (e.code === 'Space') {
        this.pendingActions.add('jump');
        this.jumpIsHeld = true;
      }
      if (e.code === 'KeyJ' || e.code === 'KeyF') this.pendingActions.add('attack');
      if (e.code === 'ShiftLeft' || e.code === 'KeyK') this.pendingActions.add('dodge');
      if (e.code === 'KeyQ' || e.code === 'Tab') {
        e.preventDefault();
        this.pendingActions.add('lock');
      }
      if (e.code === 'Digit1') this.pendingActions.add('skill1');
      if (e.code === 'Digit2') this.pendingActions.add('skill2');
      if (e.code === 'Digit3') this.pendingActions.add('skill3');
      if (e.code === 'Digit4' || e.code === 'KeyR') this.pendingActions.add('ult');
    });

    window.addEventListener('keyup', (e: KeyboardEvent) => {
      this.keysDown.delete(e.code);
      if (e.code === 'Space' && this.jumpIsHeld) {
        this.jumpIsHeld = false;
        this.pendingJumpRelease = true;
      }
    });

    interactionLayer.addEventListener('mousedown', (e: MouseEvent) => {
      this.notifyInteraction();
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

  public setSkillLabels(
    skill1: string,
    skill2: string,
    skill3: string,
    ult: string,
    dodgeLabel: string
  ): void {
    const map: ReadonlyArray<readonly [CombatButtonAction, string]> = [
      ['skill1', skill1],
      ['skill2', skill2],
      ['skill3', skill3],
      ['ult', ult],
      ['dodge', dodgeLabel]
    ];
    for (const [act, text] of map) {
      const refs = this.buttons.get(act);
      if (refs?.labelEl) refs.labelEl.textContent = text;
    }
  }

  public setJumpChargeRatio(ratio: number): void {
    const refs = this.buttons.get('jump');
    if (!refs) return;
    refs.btn.classList.toggle('is-highlighted', ratio > 0.05);
    if (refs.labelEl) {
      refs.labelEl.textContent = ratio > 0.05 ? `${Math.round(ratio * 100)}%` : 'Nhảy';
    }
  }

  /**
   * Cập nhật thời gian hồi chiêu, trạng thái đủ năng lượng và chữ nút Né/Lướt trên không.
   */
  public updateButtonsUi(
    states: Partial<Record<CombatButtonAction, AbilityButtonUiState>>,
    isAirborne: boolean,
    isLockedOn: boolean,
    canAirDashHero = true,
    airActionLabel = 'Lướt K.'
  ): void {
    for (const [act, ui] of Object.entries(states) as Array<[CombatButtonAction, AbilityButtonUiState | undefined]>) {
      if (!ui) continue;
      const refs = this.buttons.get(act);
      if (!refs) continue;

      const onCd = ui.cooldownLeft > 0.05;
      refs.btn.classList.toggle('is-cooldown', onCd);
      refs.btn.classList.toggle('is-low-energy', !onCd && !ui.enoughEnergy);
      refs.btn.classList.toggle('is-highlighted', Boolean(ui.activeHighlight));

      if (refs.cdEl) {
        refs.cdEl.textContent = onCd ? `${ui.cooldownLeft.toFixed(1)}` : '';
      }
    }

    const dodgeRefs = this.buttons.get('dodge');
    if (dodgeRefs?.labelEl && canAirDashHero) {
      dodgeRefs.labelEl.textContent = isAirborne ? airActionLabel : 'Né';
    }
    const lockRefs = this.buttons.get('lock');
    if (lockRefs) {
      lockRefs.btn.classList.toggle('is-highlighted', isLockedOn);
    }
  }

  public resetAll(): void {
    this.resetJoystick();
    this.cameraTouchId = null;
    this.mouseDragging = false;
    this.keysDown.clear();
    this.pendingActions.clear();
    this.jumpIsHeld = false;
    this.pendingJumpRelease = false;
    this.pendingLookYaw = 0;
    this.pendingLookPitch = 0;
    for (const refs of this.buttons.values()) {
      refs.btn.classList.remove('is-pressed');
    }
  }

  public consumeSnapshot(): ControlSnapshot {
    let moveX = this.stickMoveX;
    let moveZ = this.stickMoveZ;
    let magnitude = this.stickMagnitude;

    if (magnitude === 0 && this.keysDown.size > 0) {
      let kx = 0;
      let kz = 0;
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kx -= 1;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kx += 1;
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) kz -= 1;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) kz += 1;

      const kLen = Math.hypot(kx, kz);
      if (kLen > 0) {
        const walkMod = this.keysDown.has('AltLeft');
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
      jumpPressed: this.pendingActions.has('jump'),
      jumpHeld: this.jumpIsHeld,
      jumpReleased: this.pendingJumpRelease,
      attackPressed: this.pendingActions.has('attack'),
      dodgePressed: this.pendingActions.has('dodge'),
      lockPressed: this.pendingActions.has('lock'),
      skill1Pressed: this.pendingActions.has('skill1'),
      skill2Pressed: this.pendingActions.has('skill2'),
      skill3Pressed: this.pendingActions.has('skill3'),
      ultPressed: this.pendingActions.has('ult'),
      lookDeltaYaw: this.pendingLookYaw,
      lookDeltaPitch: this.pendingLookPitch
    };

    this.pendingActions.clear();
    this.pendingJumpRelease = false;
    this.pendingLookYaw = 0;
    this.pendingLookPitch = 0;
    return snap;
  }

  public destroy(): void {
    this.hudRoot.remove();
  }
}
