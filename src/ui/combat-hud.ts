import * as THREE from 'three';
import { HEROES_DATA, UPGRADES_DATA, type HeroId } from '../data/game-data';
import {
  computeEffectiveHeroStats,
  computeLevelFromXp,
  getNextUpgradeCost,
  type KheNutSaveData,
  type UpgradeBranchId
} from '../save/save-system';

export interface CombatHudCallbacks {
  readonly onQuestAction: () => void;
  readonly onOpenBase: () => void;
  readonly onSelectHero: (heroId: HeroId) => void;
  readonly onUpgradeHero: (heroId: HeroId, branch: UpgradeBranchId) => void;
  readonly onAdvanceDialogue: () => void;
  readonly onSkipDialogue: () => void;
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
  private readonly heroBadgeEl: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly enFill: HTMLElement;
  private readonly enText: HTMLElement;
  private readonly levelText: HTMLElement;
  private readonly questTitleEl: HTMLElement;
  private readonly questSubEl: HTMLElement;
  private readonly questActionBtn: HTMLButtonElement;
  private readonly baseActionBtn: HTMLButtonElement;

  private readonly baseModal: HTMLElement;
  private readonly baseShardsEl: HTMLElement;
  private readonly baseHeroListEl: HTMLElement;
  private readonly baseStatusEl: HTMLElement;
  private readonly callbacks: CombatHudCallbacks;

  private readonly dialogueModal: HTMLElement;
  private readonly dialogueSpeakerEl: HTMLElement;
  private readonly dialogueTextEl: HTMLElement;
  private readonly dialogueNextBtn: HTMLButtonElement;
  private readonly dialogueSkipBtn: HTMLButtonElement;

  private readonly bossBarCard: HTMLElement;
  private readonly bossNameEl: HTMLElement;
  private readonly bossPhaseEl: HTMLElement;
  private readonly bossFillEl: HTMLElement;
  private readonly bossHpTextEl: HTMLElement;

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
  private readonly toastEl: HTMLElement;
  private toastTimer = 0;

  private readonly damageSlots: FloatingNumSlot[] = [];
  private readonly projVec = new THREE.Vector3();

  private outcomeMode: 'defeat' | 'victory' = 'defeat';

  public constructor(parent: HTMLElement, callbacks: CombatHudCallbacks) {
    this.callbacks = callbacks;
    this.root = document.createElement('div');
    this.root.className = 'combat-hud-layer';
    this.root.innerHTML = `
      <div class="hero-bars-card">
        <div class="hero-header-row">
          <span class="hero-badge" id="hud-hero-badge">LÔI VŨ</span>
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
        <button type="button" class="quest-action-btn base-action-btn is-hidden" id="hud-base-action">Căn Cứ / Đổi Anh Hùng</button>
      </div>

      <button type="button" class="settings-gear-btn" id="btn-open-settings" aria-label="Cài đặt và Lưu game">
        Lưu / Cài đặt
      </button>

      <div class="boss-bar-card is-hidden" id="boss-bar-card">
        <div class="boss-head-row">
          <span class="boss-name" id="boss-name">Lôi Quái Hư Không</span>
          <span class="boss-phase" id="boss-phase">Giai đoạn 1/2</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill bar-boss" id="boss-hp-fill"></div>
          <span class="bar-label" id="boss-hp-text">520 / 520</span>
        </div>
      </div>

      <div class="world-toast is-hidden" id="world-toast"></div>
      <div class="damage-layer" id="damage-layer"></div>

      <!-- Hộp thoại Căn Cứ: Đổi Anh Hùng & Cây Nâng Cấp -->
      <div class="modal-backdrop is-hidden" id="base-modal">
        <div class="modal-card modal-card-wide">
          <div class="modal-title-row">
            <div class="modal-title">Trạm Căn Cứ Tân Cảng</div>
            <div class="shards-pill" id="base-shards-pill">Mảnh Nâng Cấp: 0</div>
          </div>
          <div class="base-hero-list" id="base-hero-list"></div>
          <div class="save-status-msg" id="base-status-msg">Chọn anh hùng để đổi người hoặc nâng cấp chỉ số riêng.</div>
          <div class="modal-actions">
            <button type="button" class="modal-btn modal-btn-primary" id="btn-close-base">Quay lại chiến đấu</button>
          </div>
        </div>
      </div>

      <!-- Hộp thoại NPC -->
      <div class="modal-backdrop is-hidden" id="dialogue-modal">
        <div class="modal-card">
          <div class="modal-title" id="dialogue-speaker">Bác Tư</div>
          <p class="modal-body" id="dialogue-text"></p>
          <div class="modal-actions">
            <button type="button" class="modal-btn" id="dialogue-skip">Bỏ qua</button>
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

    this.heroBadgeEl = this.must('#hud-hero-badge');
    this.hpFill = this.must('#hud-hp-fill');
    this.hpText = this.must('#hud-hp-text');
    this.enFill = this.must('#hud-en-fill');
    this.enText = this.must('#hud-en-text');
    this.levelText = this.must('#hud-level');
    this.questTitleEl = this.must('#hud-quest-title');
    this.questSubEl = this.must('#hud-quest-sub');
    this.questActionBtn = this.must<HTMLButtonElement>('#hud-quest-action');
    this.baseActionBtn = this.must<HTMLButtonElement>('#hud-base-action');

    this.baseModal = this.must('#base-modal');
    this.baseShardsEl = this.must('#base-shards-pill');
    this.baseHeroListEl = this.must('#base-hero-list');
    this.baseStatusEl = this.must('#base-status-msg');

    this.dialogueModal = this.must('#dialogue-modal');
    this.dialogueSpeakerEl = this.must('#dialogue-speaker');
    this.dialogueTextEl = this.must('#dialogue-text');
    this.dialogueNextBtn = this.must<HTMLButtonElement>('#dialogue-next');
    this.dialogueSkipBtn = this.must<HTMLButtonElement>('#dialogue-skip');

    this.bossBarCard = this.must('#boss-bar-card');
    this.bossNameEl = this.must('#boss-name');
    this.bossPhaseEl = this.must('#boss-phase');
    this.bossFillEl = this.must('#boss-hp-fill');
    this.bossHpTextEl = this.must('#boss-hp-text');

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
    this.toastEl = this.must('#world-toast');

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
    bindTap(this.baseActionBtn, callbacks.onOpenBase);
    bindTap(this.must('#btn-close-base'), () => {
      this.baseModal.classList.add('is-hidden');
    });
    bindTap(this.dialogueNextBtn, callbacks.onAdvanceDialogue);
    bindTap(this.dialogueSkipBtn, callbacks.onSkipDialogue);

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

  public updateHeroBars(
    heroName: string,
    hp: number,
    maxHp: number,
    shieldHp: number,
    energy: number,
    maxEnergy: number,
    xp: number
  ): void {
    this.heroBadgeEl.textContent = heroName.toUpperCase();
    const hpPct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
    const enPct = Math.max(0, Math.min(100, (energy / Math.max(1, maxEnergy)) * 100));
    this.hpFill.style.width = `${hpPct.toFixed(1)}%`;
    this.hpText.textContent =
      shieldHp > 0 ? `${Math.ceil(hp)} (+${Math.ceil(shieldHp)}) / ${maxHp}` : `${Math.ceil(hp)} / ${maxHp}`;
    this.enFill.style.width = `${enPct.toFixed(1)}%`;
    this.enText.textContent = `${Math.floor(energy)} / ${maxEnergy}`;

    const lvl = computeLevelFromXp(xp);
    this.levelText.textContent = `Cấp ${lvl.level} • ${lvl.currentLevelXp}/${lvl.nextLevelXp} XP`;
  }

  public setBaseButtonVisible(visible: boolean): void {
    this.baseActionBtn.classList.toggle('is-hidden', !visible);
  }

  public openBaseModal(save: KheNutSaveData, statusNote?: string): void {
    this.baseShardsEl.textContent = `Mảnh Nâng Cấp: ${save.player.upgradeShards}`;
    if (statusNote) {
      this.baseStatusEl.textContent = statusNote;
    }

    const heroOrder: readonly HeroId[] = ['loi_vu', 'thach_giap'];
    this.baseHeroListEl.innerHTML = '';

    for (const hid of heroOrder) {
      const heroData = HEROES_DATA[hid];
      const profile = save.player.heroes[hid];
      const eff = computeEffectiveHeroStats(heroData, profile);
      const isSelected = save.player.heroId === hid;

      const card = document.createElement('div');
      card.className = `base-hero-card ${isSelected ? 'is-active' : ''}`;

      const branches: readonly UpgradeBranchId[] = ['vitality', 'power', 'haste'];
      const upgradeHtml = branches
        .map((br) => {
          const rank = profile.upgrades[br];
          const cost = getNextUpgradeCost(rank);
          const branchInfo = UPGRADES_DATA.branches[br];
          const costLabel = cost === null ? 'Tối đa' : `Nâng (${cost} Mảnh)`;
          const disabled = cost === null || save.player.upgradeShards < cost ? 'disabled' : '';
          return `
            <div class="upg-row">
              <div class="upg-info">
                <strong>${branchInfo.name} (${rank}/${UPGRADES_DATA.maxRank})</strong>
                <span>${branchInfo.description}</span>
              </div>
              <button type="button" class="upg-btn" data-hero="${hid}" data-branch="${br}" ${disabled}>${costLabel}</button>
            </div>
          `;
        })
        .join('');

      card.innerHTML = `
        <div class="base-hero-head">
          <div>
            <div class="base-hero-name">${heroData.name} • Cấp ${profile.level}</div>
            <div class="base-hero-role">${heroData.roleLabel} | Máu ${eff.maxHp} | Sát thương ×${eff.damageMultiplier.toFixed(2)}</div>
          </div>
          <button type="button" class="modal-btn ${isSelected ? '' : 'modal-btn-primary'}" data-select-hero="${hid}">
            ${isSelected ? 'Đang dùng' : 'Chọn ra trận'}
          </button>
        </div>
        <div class="upg-list">${upgradeHtml}</div>
      `;

      const selectBtn = card.querySelector<HTMLButtonElement>(`[data-select-hero="${hid}"]`);
      if (selectBtn) {
        selectBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.callbacks.onSelectHero(hid);
        });
      }

      card.querySelectorAll<HTMLButtonElement>('.upg-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const branch = btn.dataset['branch'] as UpgradeBranchId | undefined;
          if (branch) {
            this.callbacks.onUpgradeHero(hid, branch);
          }
        });
      });

      this.baseHeroListEl.appendChild(card);
    }

    // Thẻ giới thiệu 2 anh hùng sắp mở ở đợt tiếp theo của GĐ 4
    const upcomingCard = document.createElement('div');
    upcomingCard.className = 'base-hero-card is-locked';
    upcomingCard.innerHTML = `
      <div class="base-hero-name">Dạ Yến & Hỏa Linh (Sắp mở khóa)</div>
      <div class="base-hero-role">Sẽ được thêm ngay sau khi bạn thử nghiệm xong Thạch Giáp!</div>
    `;
    this.baseHeroListEl.appendChild(upcomingCard);

    this.baseModal.classList.remove('is-hidden');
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

  public updateBossBar(
    boss: { readonly name: string; readonly hp: number; readonly maxHp: number; readonly phase: 1 | 2 } | null
  ): void {
    if (!boss) {
      this.bossBarCard.classList.add('is-hidden');
      return;
    }
    this.bossBarCard.classList.remove('is-hidden');
    this.bossNameEl.textContent = boss.name;
    this.bossPhaseEl.textContent = `Giai đoạn ${boss.phase}/2`;
    const pct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100));
    this.bossFillEl.style.width = `${pct.toFixed(1)}%`;
    this.bossHpTextEl.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;
  }

  public showDefeatModal(checkpointLabel: string, customReason?: string): void {
    this.outcomeMode = 'defeat';
    this.outcomeTitleEl.textContent = 'Nhiệm vụ gián đoạn!';
    this.outcomeBodyEl.textContent =
      customReason ??
      `Tiến trình đã được giữ nguyên. Bạn sẽ hồi đầy sinh lực và đánh lại ngay từ ${checkpointLabel}.`;
    this.outcomePrimaryBtn.textContent = `Thử lại (${checkpointLabel})`;
    this.outcomeSecondaryBtn.classList.add('is-hidden');
    this.outcomeModal.classList.remove('is-hidden');
  }

  public showVictoryModal(
    xpEarned: number,
    shardsEarned: number,
    rewardTitle: string,
    customHeading?: string
  ): void {
    this.outcomeMode = 'victory';
    this.outcomeTitleEl.textContent = customHeading ?? 'Hoàn thành nhiệm vụ!';
    this.outcomeBodyEl.textContent = `Thưởng: +${xpEarned} XP, +${shardsEarned} Mảnh Nâng Cấp (${rewardTitle}).`;
    this.outcomePrimaryBtn.textContent = 'Tiếp tục';
    this.outcomeSecondaryBtn.classList.add('is-hidden');
    this.outcomeModal.classList.remove('is-hidden');
  }

  public hideOutcomeModal(): void {
    this.outcomeModal.classList.add('is-hidden');
  }

  public isModalOpen(): boolean {
    return (
      !this.dialogueModal.classList.contains('is-hidden') ||
      !this.outcomeModal.classList.contains('is-hidden') ||
      !this.settingsModal.classList.contains('is-hidden') ||
      !this.baseModal.classList.contains('is-hidden')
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

  public showToast(text: string, durationSec = 3.2): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('is-hidden');
    this.toastTimer = durationSec;
  }

  public updateDamageNumbers(dt: number, camera: THREE.Camera, width: number, height: number): void {
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer <= 0) {
        this.toastEl.classList.add('is-hidden');
      }
    }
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
