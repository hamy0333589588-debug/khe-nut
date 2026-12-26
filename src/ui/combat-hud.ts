import * as THREE from 'three';
import { computeLevelFromXp, type KheNutSaveData } from '../save/save-system';

export interface CombatHudCallbacks {
  readonly onQuestAction: () => void;
  readonly onAdvanceDialogue: () => void;
  readonly onRetryWave: () => void;
  readonly onRestartQuest: () => void;
  readonly onToggleShake: (enabled: boolean) => void;
  readonly onToggleSound: (enabled: boolean) => void;
  readonly onExportSave: () => void;
  readonly onImportSaveText: (jsonText: string) => { readonly ok: boolean; readonly message: string };
  readonly onResetSave: () => void;
}

interface FloatingNumSlot {
  readonly el: HTMLElement;
  active: boolean;
  age: number;
  maxAge: number;
  worldX: number;
  worldY: number;
  worldZ: number;
}

const MAX_DAMAGE_NUMBERS = 16;

/**
 * HUD chiến đấu Lôi Vũ, bảng Nhiệm vụ, Hội thoại NPC, Số sát thương nổi (pooled),
 * Thua/Thắng nhiệm vụ và Hộp thoại Cài đặt + Xuất/Nhập file lưu.
 */
export class CombatHud {
  private readonly root: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly enFill: HTMLElement;
  private readonly enText: HTMLElement;
  private readonly levelText: HTMLElement;
  private readonly questTitleEl: HTMLElement;
  private readonly questSubEl: HTMLElement;
  private readonly questActionBtn: HTMLButtonElement;

  private readonly dialogueModal: HTMLElement;
  private readonly dialogueSpeakerEl: HTMLElement;
  private readonly dialogueTextEl: HTMLElement;
  private readonly dialogueNextBtn: HTMLButtonElement;

  private readonly outcomeModal: HTMLElement;
  private readonly outcomeTitleEl: HTMLElement;
  private readonly outcomeBodyEl: HTMLElement;
  private readonly outcomePrimaryBtn: HTMLButtonElement;
  private readonly outcomeSecondaryBtn: HTMLButtonElement;

  private readonly settingsModal: HTMLElement;
  private readonly shakeCheckbox: HTMLInputElement;
  private readonly soundCheckbox: HTMLInputElement;
  private readonly saveStatusEl: HTMLElement;
  private readonly importFileInput: HTMLInputElement;

  private readonly damageSlots: FloatingNumSlot[] = [];
  private readonly projVec = new THREE.Vector3();

  private outcomeMode: 'defeat' | 'victory' = 'defeat';

  public constructor(parent: HTMLElement, callbacks: CombatHudCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'combat-hud-layer';
    this.root.innerHTML = `
      <div class="hero-bars-card">
        <div class="hero-header-row">
          <span class="hero-badge">LÔI VŨ</span>
          <span class="hero-level" id="hud-level">Cấp 1 • 0/100 XP</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill bar-hp" id="hud-hp-fill"></div>
          <span class="bar-label" id="hud-hp-text">160 / 160</span>
        </div>
        <div class="bar-track bar-track-sm">
          <div class="bar-fill bar-en" id="hud-en-fill"></div>
          <span class="bar-label" id="hud-en-text">100 / 100</span>
        </div>
      </div>

      <div class="quest-tracker-card">
        <div class="quest-title" id="hud-quest-title">Nhiệm vụ: Nói chuyện với Bác Tư</div>
        <div class="quest-sub" id="hud-quest-sub">...</div>
        <button type="button" class="quest-action-btn is-hidden" id="hud-quest-action">Nói chuyện</button>
      </div>

      <button type="button" class="settings-gear-btn" id="btn-open-settings" aria-label="Cài đặt và Lưu game">
        Lưu / Cài đặt
      </button>

      <div class="damage-layer" id="damage-layer"></div>

      <!-- Hộp thoại NPC -->
      <div class="modal-backdrop is-hidden" id="dialogue-modal">
        <div class="modal-card">
          <div class="modal-title" id="dialogue-speaker">Bác Tư</div>
          <p class="modal-body" id="dialogue-text"></p>
          <div class="modal-actions">
            <button type="button" class="modal-btn modal-btn-primary" id="dialogue-next">Tiếp tục</button>
          </div>
        </div>
      </div>

      <!-- Bảng Thua / Hoàn thành nhiệm vụ -->
      <div class="modal-backdrop is-hidden" id="outcome-modal">
        <div class="modal-card">
          <div class="modal-title" id="outcome-title">Kết quả</div>
          <p class="modal-body" id="outcome-body"></p>
          <div class="modal-actions">
            <button type="button" class="modal-btn modal-btn-primary" id="outcome-primary">Tiếp tục</button>
            <button type="button" class="modal-btn is-hidden" id="outcome-secondary">Chơi lại nhiệm vụ</button>
          </div>
        </div>
      </div>

      <!-- Hộp thoại Cài đặt & Xuất/Nhập file lưu -->
      <div class="modal-backdrop is-hidden" id="settings-modal">
        <div class="modal-card">
          <div class="modal-title">Cài đặt & Lưu Game</div>
          <label class="toggle-row">
            <span>Rung camera khi tung đòn</span>
            <input type="checkbox" id="chk-shake" checked />
          </label>
          <label class="toggle-row">
            <span>Âm thanh hiệu ứng</span>
            <input type="checkbox" id="chk-sound" checked />
          </label>
          <div class="save-actions-grid">
            <button type="button" class="modal-btn modal-btn-primary" id="btn-export-save">Xuất file lưu (.json)</button>
            <button type="button" class="modal-btn" id="btn-import-save">Nhập file lưu (.json)</button>
            <button type="button" class="modal-btn modal-btn-danger" id="btn-reset-save">Chơi lại từ đầu</button>
          </div>
          <input type="file" id="input-import-save" accept=".json,application/json" style="display:none" />
          <div class="save-status-msg" id="save-status-msg">Tự động lưu đang bật.</div>
          <div class="modal-actions">
            <button type="button" class="modal-btn" id="btn-close-settings">Đóng</button>
          </div>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.hpFill = this.must('#hud-hp-fill');
    this.hpText = this.must('#hud-hp-text');
    this.enFill = this.must('#hud-en-fill');
    this.enText = this.must('#hud-en-text');
    this.levelText = this.must('#hud-level');
    this.questTitleEl = this.must('#hud-quest-title');
    this.questSubEl = this.must('#hud-quest-sub');
    this.questActionBtn = this.must<HTMLButtonElement>('#hud-quest-action');

    this.dialogueModal = this.must('#dialogue-modal');
    this.dialogueSpeakerEl = this.must('#dialogue-speaker');
    this.dialogueTextEl = this.must('#dialogue-text');
    this.dialogueNextBtn = this.must<HTMLButtonElement>('#dialogue-next');

    this.outcomeModal = this.must('#outcome-modal');
    this.outcomeTitleEl = this.must('#outcome-title');
    this.outcomeBodyEl = this.must('#outcome-body');
    this.outcomePrimaryBtn = this.must<HTMLButtonElement>('#outcome-primary');
    this.outcomeSecondaryBtn = this.must<HTMLButtonElement>('#outcome-secondary');

    this.settingsModal = this.must('#settings-modal');
    this.shakeCheckbox = this.must<HTMLInputElement>('#chk-shake');
    this.soundCheckbox = this.must<HTMLInputElement>('#chk-sound');
    this.saveStatusEl = this.must('#save-status-msg');
    this.importFileInput = this.must<HTMLInputElement>('#input-import-save');

    const damageLayer = this.must('#damage-layer');
    for (let i = 0; i < MAX_DAMAGE_NUMBERS; i += 1) {
      const el = document.createElement('div');
      el.className = 'dmg-num is-hidden';
      damageLayer.appendChild(el);
      this.damageSlots.push({
        el,
        active: false,
        age: 0,
        maxAge: 0.75,
        worldX: 0,
        worldY: 0,
        worldZ: 0
      });
    }

    const bindTap = (el: HTMLElement, fn: () => void): void => {
      el.addEventListener(
        'touchstart',
        (e: TouchEvent) => {
          e.preventDefault();
          e.stopPropagation();
          fn();
        },
        { passive: false }
      );
      el.addEventListener('click', (e: MouseEvent) => {
        if ((e as PointerEvent).pointerType === 'touch') return;
        e.stopPropagation();
        fn();
      });
    };

    bindTap(this.questActionBtn, callbacks.onQuestAction);
    bindTap(this.dialogueNextBtn, callbacks.onAdvanceDialogue);

    bindTap(this.outcomePrimaryBtn, () => {
      if (this.outcomeMode === 'defeat') {
        callbacks.onRetryWave();
      } else {
        this.outcomeModal.classList.add('is-hidden');
      }
    });
    bindTap(this.outcomeSecondaryBtn, () => {
      this.outcomeModal.classList.add('is-hidden');
      callbacks.onRestartQuest();
    });

    const openSettingsBtn = this.must('#btn-open-settings');
    const closeSettingsBtn = this.must('#btn-close-settings');
    const exportBtn = this.must('#btn-export-save');
    const importBtn = this.must('#btn-import-save');
    const resetBtn = this.must('#btn-reset-save');

    bindTap(openSettingsBtn, () => {
      this.settingsModal.classList.remove('is-hidden');
    });
    bindTap(closeSettingsBtn, () => {
      this.settingsModal.classList.add('is-hidden');
    });
    bindTap(exportBtn, () => {
      callbacks.onExportSave();
      this.saveStatusEl.textContent = 'Đã xuất file lưu khe-nut-save.json!';
    });
    bindTap(importBtn, () => {
      this.importFileInput.value = '';
      this.importFileInput.click();
    });
    bindTap(resetBtn, () => {
      callbacks.onResetSave();
      this.settingsModal.classList.add('is-hidden');
    });

    this.shakeCheckbox.addEventListener('change', () => {
      callbacks.onToggleShake(this.shakeCheckbox.checked);
    });
    this.soundCheckbox.addEventListener('change', () => {
      callbacks.onToggleSound(this.soundCheckbox.checked);
    });

    this.importFileInput.addEventListener('change', () => {
      const file = this.importFileInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const res = callbacks.onImportSaveText(text);
        this.saveStatusEl.textContent = res.message;
        if (res.ok) {
          window.setTimeout(() => this.settingsModal.classList.add('is-hidden'), 700);
        }
      };
      reader.readAsText(file);
    });
  }

  private must<T extends HTMLElement = HTMLElement>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) throw new Error(`Thiếu phần tử HUD: ${selector}`);
    return el;
  }

  public syncSettings(save: KheNutSaveData): void {
    this.shakeCheckbox.checked = save.settings.cameraShakeEnabled;
    this.soundCheckbox.checked = save.settings.soundEnabled;
  }

  public updateHeroBars(hp: number, maxHp: number, energy: number, maxEnergy: number, xp: number): void {
    const hpPct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
    const enPct = Math.max(0, Math.min(100, (energy / Math.max(1, maxEnergy)) * 100));
    this.hpFill.style.width = `${hpPct.toFixed(1)}%`;
    this.hpText.textContent = `${Math.ceil(hp)} / ${maxHp}`;
    this.enFill.style.width = `${enPct.toFixed(1)}%`;
    this.enText.textContent = `${Math.floor(energy)} / ${maxEnergy}`;

    const lvl = computeLevelFromXp(xp);
    this.levelText.textContent = `Cấp ${lvl.level} • ${lvl.currentLevelXp}/${lvl.nextLevelXp} XP`;
  }

  public updateQuestTracker(title: string, sub: string, actionLabel: string | null): void {
    this.questTitleEl.textContent = title;
    this.questSubEl.textContent = sub;
    if (actionLabel) {
      this.questActionBtn.textContent = actionLabel;
      this.questActionBtn.classList.remove('is-hidden');
    } else {
      this.questActionBtn.classList.add('is-hidden');
    }
  }

  public showDialogue(speaker: string, line: string, isLastLine: boolean): void {
    this.dialogueSpeakerEl.textContent = speaker;
    this.dialogueTextEl.textContent = line;
    this.dialogueNextBtn.textContent = isLastLine ? 'Nhận nhiệm vụ' : 'Tiếp tục';
    this.dialogueModal.classList.remove('is-hidden');
  }

  public hideDialogue(): void {
    this.dialogueModal.classList.add('is-hidden');
  }

  public showDefeatModal(currentWave: number): void {
    this.outcomeMode = 'defeat';
    this.outcomeTitleEl.textContent = 'Lôi Vũ đã gục ngã!';
    this.outcomeBodyEl.textContent = `Đừng lo, tiến trình đã được giữ nguyên. Bạn sẽ hồi đầy sinh lực và đánh lại ngay từ Đợt ${currentWave}/3.`;
    this.outcomePrimaryBtn.textContent = `Thử lại từ Đợt ${currentWave}`;
    this.outcomeSecondaryBtn.classList.add('is-hidden');
    this.outcomeModal.classList.remove('is-hidden');
  }

  public showVictoryModal(xpEarned: number, shardsEarned: number, rewardTitle: string): void {
    this.outcomeMode = 'victory';
    this.outcomeTitleEl.textContent = 'Hoàn thành: Khe Nứt Đầu Tiên!';
    this.outcomeBodyEl.textContent = `Bạn đã đóng thành công Khe Nứt tại Quảng trường Tân Cảng! Thưởng: +${xpEarned} XP, +${shardsEarned} Mảnh Nâng Cấp và danh hiệu "${rewardTitle}".`;
    this.outcomePrimaryBtn.textContent = 'Khám phá tự do';
    this.outcomeSecondaryBtn.classList.remove('is-hidden');
    this.outcomeModal.classList.remove('is-hidden');
  }

  public hideOutcomeModal(): void {
    this.outcomeModal.classList.add('is-hidden');
  }

  public isModalOpen(): boolean {
    return (
      !this.dialogueModal.classList.contains('is-hidden') ||
      !this.outcomeModal.classList.contains('is-hidden') ||
      !this.settingsModal.classList.contains('is-hidden')
    );
  }

  public spawnDamageNumber(
    worldX: number,
    worldY: number,
    worldZ: number,
    amount: number,
    kind: 'normal' | 'skill' | 'hurt'
  ): void {
    const slot = this.damageSlots.find((s) => !s.active) ?? this.damageSlots[0];
    if (!slot) return;
    slot.active = true;
    slot.age = 0;
    slot.maxAge = 0.72;
    slot.worldX = worldX + (Math.random() - 0.5) * 0.5;
    slot.worldY = worldY + 1.8;
    slot.worldZ = worldZ + (Math.random() - 0.5) * 0.5;
    slot.el.textContent = kind === 'hurt' ? `-${amount}` : `${amount}`;
    slot.el.className = `dmg-num dmg-${kind}`;
  }

  public updateDamageNumbers(dt: number, camera: THREE.Camera, width: number, height: number): void {
    for (const slot of this.damageSlots) {
      if (!slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.maxAge) {
        slot.active = false;
        slot.el.className = 'dmg-num is-hidden';
        continue;
      }
      slot.worldY += dt * 1.35;
      this.projVec.set(slot.worldX, slot.worldY, slot.worldZ).project(camera);
      if (this.projVec.z > 1) {
        slot.el.style.opacity = '0';
        continue;
      }
      const sx = (this.projVec.x * 0.5 + 0.5) * width;
      const sy = (-this.projVec.y * 0.5 + 0.5) * height;
      const alpha = Math.max(0, 1 - slot.age / slot.maxAge);
      slot.el.style.opacity = `${alpha.toFixed(2)}`;
      slot.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
    }
  }

  public destroy(): void {
    this.root.remove();
  }
}
