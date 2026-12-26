import type { FrameMetricsSnapshot } from '../core/perf-stats';
import { QUALITY_PRESETS, type QualityTier } from '../core/quality';

export interface DebugHudCallbacks {
  readonly onCycleQuality: () => void;
  readonly onJumpToQuest?: (questIndex: number) => void;
}

/**
 * Bảng Debug gọn nhẹ góc trên bên trái (chừa vùng tai thỏ) hiển thị FPS, Draw calls,
 * Số tam giác và nút đổi Mức đồ họa (Thấp / Trung / Cao).
 */
export class DebugHud {
  private readonly container: HTMLElement;
  private readonly panelEl: HTMLElement;
  private readonly fpsEl: HTMLElement;
  private readonly drawCallsEl: HTMLElement;
  private readonly trianglesEl: HTMLElement;
  private readonly dprEl: HTMLElement;
  private readonly chunksEl: HTMLElement;
  private readonly geoEl: HTMLElement;
  private readonly qualityBtn: HTMLButtonElement;
  private readonly toggleBtn: HTMLButtonElement;
  private visible = true;

  public constructor(parent: HTMLElement, callbacks: DebugHudCallbacks) {
    this.container = document.createElement('div');
    this.container.className = 'debug-hud';
    this.container.innerHTML = `
      <div class="debug-top-actions">
        <button type="button" class="hud-chip-btn" id="btn-toggle-debug" aria-label="Ẩn hoặc hiện bảng Debug">
          Debug: Bật
        </button>
        <button type="button" class="hud-chip-btn hud-quality-btn" id="btn-cycle-quality" aria-label="Đổi mức đồ họa">
          Đồ họa: Thấp
        </button>
      </div>
      <div class="debug-metrics-panel" id="debug-metrics-panel">
        <div class="metric-row">
          <span>FPS</span>
          <strong id="dbg-fps">60</strong>
        </div>
        <div class="metric-row">
          <span>Draw calls</span>
          <strong id="dbg-calls">0</strong>
        </div>
        <div class="metric-row">
          <span>Tam giác</span>
          <strong id="dbg-tris">0</strong>
        </div>
        <div class="metric-row">
          <span>DPR</span>
          <strong id="dbg-dpr">1.0</strong>
        </div>
        <div class="metric-row">
          <span>Chunks</span>
          <strong id="dbg-chunks">0</strong>
        </div>
        <div class="metric-row">
          <span>Geo GPU</span>
          <strong id="dbg-geo">0</strong>
        </div>
        <div class="debug-quest-jumps" id="dbg-quest-jumps">
          <button type="button" class="dbg-qbtn" data-qidx="0">NV1</button>
          <button type="button" class="dbg-qbtn" data-qidx="1">NV2</button>
          <button type="button" class="dbg-qbtn" data-qidx="2">NV3</button>
          <button type="button" class="dbg-qbtn" data-qidx="3">NV4</button>
          <button type="button" class="dbg-qbtn" data-qidx="4">NV5</button>
        </div>
      </div>
    `;

    parent.appendChild(this.container);

    const panel = this.container.querySelector<HTMLElement>('#debug-metrics-panel');
    const fps = this.container.querySelector<HTMLElement>('#dbg-fps');
    const calls = this.container.querySelector<HTMLElement>('#dbg-calls');
    const tris = this.container.querySelector<HTMLElement>('#dbg-tris');
    const dpr = this.container.querySelector<HTMLElement>('#dbg-dpr');
    const chunks = this.container.querySelector<HTMLElement>('#dbg-chunks');
    const geo = this.container.querySelector<HTMLElement>('#dbg-geo');
    const qBtn = this.container.querySelector<HTMLButtonElement>('#btn-cycle-quality');
    const tBtn = this.container.querySelector<HTMLButtonElement>('#btn-toggle-debug');

    if (!panel || !fps || !calls || !tris || !dpr || !chunks || !geo || !qBtn || !tBtn) {
      throw new Error('Không khởi tạo được các phần tử Bảng Debug.');
    }

    this.panelEl = panel;
    this.fpsEl = fps;
    this.drawCallsEl = calls;
    this.trianglesEl = tris;
    this.dprEl = dpr;
    this.chunksEl = chunks;
    this.geoEl = geo;
    this.qualityBtn = qBtn;
    this.toggleBtn = tBtn;

    const handleToggle = (e: Event): void => {
      e.preventDefault();
      e.stopPropagation();
      this.visible = !this.visible;
      this.panelEl.classList.toggle('is-hidden', !this.visible);
      this.toggleBtn.textContent = this.visible ? 'Debug: Bật' : 'Debug: Ẩn';
    };

    const handleQuality = (e: Event): void => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onCycleQuality();
    };

    this.toggleBtn.addEventListener('touchstart', handleToggle, { passive: false });
    this.toggleBtn.addEventListener('click', (e) => {
      if ((e as PointerEvent).pointerType === 'touch') return;
      handleToggle(e);
    });

    this.qualityBtn.addEventListener('touchstart', handleQuality, { passive: false });
    this.qualityBtn.addEventListener('click', (e) => {
      if ((e as PointerEvent).pointerType === 'touch') return;
      handleQuality(e);
    });

    this.container.querySelectorAll<HTMLButtonElement>('.dbg-qbtn').forEach((btn) => {
      const triggerJump = (e: Event): void => {
        e.preventDefault();
        e.stopPropagation();
        const idx = Number.parseInt(btn.dataset['qidx'] ?? '0', 10);
        if (Number.isFinite(idx)) callbacks.onJumpToQuest?.(idx);
      };
      btn.addEventListener('touchstart', triggerJump, { passive: false });
      btn.addEventListener('click', (e) => {
        if ((e as PointerEvent).pointerType === 'touch') return;
        triggerJump(e);
      });
    });
  }

  public updateMetrics(
    snapshot: FrameMetricsSnapshot,
    activeDpr: number,
    loadedChunks = 0,
    gpuGeometries = 0
  ): void {
    if (!this.visible) {
      return;
    }
    this.fpsEl.textContent = `${snapshot.fps}`;
    this.fpsEl.className =
      snapshot.fps >= 45 ? 'dbg-good' : snapshot.fps >= 30 ? 'dbg-warn' : 'dbg-bad';
    this.drawCallsEl.textContent = `${snapshot.drawCalls}`;
    this.trianglesEl.textContent = snapshot.triangles.toLocaleString('vi-VN');
    this.dprEl.textContent = `${activeDpr}`;
    this.chunksEl.textContent = `${loadedChunks}`;
    this.geoEl.textContent = `${gpuGeometries}`;
  }

  public updateQualityTier(tier: QualityTier, autoDowngraded = false): void {
    const label = QUALITY_PRESETS[tier].label;
    this.qualityBtn.textContent = autoDowngraded
      ? `Đồ họa: ${label} (Tự hạ)`
      : `Đồ họa: ${label}`;
  }

  public destroy(): void {
    this.container.remove();
  }
}
