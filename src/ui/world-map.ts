import { WORLD_DATA } from '../data/game-data';
import type { ActiveEnemy } from '../enemies/enemy-manager';

export interface WorldMapCallbacks {
  readonly onFastTravel: (pointId: string, x: number, z: number, name: string) => void;
}

/**
 * Bản đồ nhỏ (Minimap góc phải) + Bản đồ lớn toàn cảnh (Thành phố + Rừng Ngọc Bích)
 * tích hợp Dịch chuyển nhanh.
 */
export class WorldMapUi {
  private readonly minimapBtn: HTMLButtonElement;
  private readonly minimapCanvas: HTMLCanvasElement;
  private readonly minimapCtx: CanvasRenderingContext2D;
  private readonly regionBadge: HTMLElement;
  private readonly clockBadge: HTMLElement;

  private readonly modal: HTMLElement;
  private readonly bigCanvas: HTMLCanvasElement;
  private readonly bigCtx: CanvasRenderingContext2D;
  private readonly summaryEl: HTMLElement;
  private readonly ftListEl: HTMLElement;

  private readonly callbacks: WorldMapCallbacks;

  public constructor(parent: HTMLElement, callbacks: WorldMapCallbacks) {
    this.callbacks = callbacks;

    const wrap = document.createElement('div');
    wrap.className = 'minimap-wrap';
    wrap.innerHTML = `
      <button type="button" class="minimap-btn" id="btn-open-worldmap" aria-label="Mở bản đồ lớn">
        <canvas id="minimap-canvas" width="96" height="96"></canvas>
        <span class="minimap-hint">Bản đồ</span>
      </button>
      <div class="world-status-pills">
        <span class="world-pill" id="hud-region-name">Thành phố Tân Cảng</span>
        <span class="world-pill" id="hud-clock-label">Ngày • 08:38</span>
      </div>
    `;
    parent.appendChild(wrap);

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop is-hidden';
    modal.id = 'worldmap-modal';
    modal.innerHTML = `
      <div class="modal-card modal-card-wide">
        <div class="modal-title-row">
          <div class="modal-title">Bản Đồ Thế Giới — Khe Nứt</div>
          <div class="shards-pill" id="worldmap-items-pill">Linh Thạch Rừng: 0/5</div>
        </div>
        <div class="worldmap-layout">
          <canvas id="worldmap-canvas" width="260" height="300" class="worldmap-canvas"></canvas>
          <div class="worldmap-sidebar">
            <div class="worldmap-legend">
              <div><span class="dot dot-player"></span> Vị trí của bạn</div>
              <div><span class="dot dot-ft"></span> Điểm dịch chuyển</div>
              <div><span class="dot dot-lm"></span> Địa danh (3 ở Rừng)</div>
              <div><span class="dot dot-item"></span> Linh thạch ẩn</div>
            </div>
            <div class="ft-title">Dịch chuyển nhanh</div>
            <div class="ft-list" id="ft-list"></div>
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="modal-btn modal-btn-primary" id="btn-close-worldmap">Đóng bản đồ</button>
        </div>
      </div>
    `;
    parent.appendChild(modal);

    this.minimapBtn = wrap.querySelector<HTMLButtonElement>('#btn-open-worldmap')!;
    this.minimapCanvas = wrap.querySelector<HTMLCanvasElement>('#minimap-canvas')!;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;
    this.regionBadge = wrap.querySelector<HTMLElement>('#hud-region-name')!;
    this.clockBadge = wrap.querySelector<HTMLElement>('#hud-clock-label')!;

    this.modal = modal;
    this.bigCanvas = modal.querySelector<HTMLCanvasElement>('#worldmap-canvas')!;
    this.bigCtx = this.bigCanvas.getContext('2d')!;
    this.summaryEl = modal.querySelector<HTMLElement>('#worldmap-items-pill')!;
    this.ftListEl = modal.querySelector<HTMLElement>('#ft-list')!;

    const closeBtn = modal.querySelector<HTMLButtonElement>('#btn-close-worldmap')!;
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.modal.classList.add('is-hidden');
    });
  }

  public bindOpenAction(onOpen: () => void): void {
    this.minimapBtn.addEventListener(
      'touchstart',
      (e: TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onOpen();
      },
      { passive: false }
    );
    this.minimapBtn.addEventListener('click', (e: MouseEvent) => {
      if ((e as PointerEvent).pointerType === 'touch') return;
      e.stopPropagation();
      onOpen();
    });
  }

  public isOpen(): boolean {
    return !this.modal.classList.contains('is-hidden');
  }

  public openWorldMap(
    playerX: number,
    playerZ: number,
    collectedItems: readonly string[],
    unlockedFt: readonly string[]
  ): void {
    const forestItemsTotal = WORLD_DATA.hiddenItems.length;
    const collectedCount = collectedItems.length;
    this.summaryEl.textContent = `Linh Thạch Rừng: ${collectedCount}/${forestItemsTotal}`;

    // Vẽ Bản đồ lớn toàn cảnh: x in [-160, 160], z in [-410, 110]
    const ctx = this.bigCtx;
    const w = this.bigCanvas.width;
    const h = this.bigCanvas.height;
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, w, h);

    const toPx = (wx: number, wz: number): readonly [number, number] => {
      const u = (wx + 160) / 320;
      const v = (wz + 410) / 520;
      return [u * w, v * h];
    };

    // Vẽ 2 vùng địa hình
    for (const r of WORLD_DATA.regions) {
      const [x1, y1] = toPx(r.minX, r.minZ);
      const [x2, y2] = toPx(r.maxX, r.maxZ);
      ctx.fillStyle = r.color;
      ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
    }

    // Dòng suối Rừng Ngọc Bích
    const [sx1, sy1] = toPx(-150, -226);
    const [sx2, sy2] = toPx(150, -214);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(sx1, sy1, sx2 - sx1, Math.max(3, sy2 - sy1));

    // Địa danh
    ctx.font = '10px sans-serif';
    for (const lm of WORLD_DATA.landmarks) {
      const [lx, ly] = toPx(lm.x, lm.z);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(lx, ly, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(lm.name, Math.min(w - 95, lx + 6), ly + 3);
    }

    // Vật phẩm ẩn chưa nhặt
    for (const item of WORLD_DATA.hiddenItems) {
      if (collectedItems.includes(item.id)) continue;
      const [ix, iy] = toPx(item.x, item.z);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(ix - 2.5, iy - 2.5, 5, 5);
    }

    // Điểm dịch chuyển
    for (const ft of WORLD_DATA.fastTravelPoints) {
      const [fx, fy] = toPx(ft.x, ft.z);
      const isUnlocked = unlockedFt.includes(ft.id);
      ctx.fillStyle = isUnlocked ? '#38bdf8' : '#64748b';
      ctx.beginPath();
      ctx.arc(fx, fy, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Vị trí người chơi
    const [px, py] = toPx(playerX, playerZ);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Danh sách nút Dịch chuyển nhanh
    this.ftListEl.innerHTML = '';
    for (const ft of WORLD_DATA.fastTravelPoints) {
      const isUnlocked = unlockedFt.includes(ft.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `modal-btn ${isUnlocked ? 'modal-btn-primary' : ''}`;
      btn.disabled = !isUnlocked;
      btn.textContent = isUnlocked ? `Bay tới: ${ft.name}` : `Chưa mở: ${ft.name}`;
      if (isUnlocked) {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.modal.classList.add('is-hidden');
          this.callbacks.onFastTravel(ft.id, ft.x, ft.z + 4, ft.name);
        });
      }
      this.ftListEl.appendChild(btn);
    }

    this.modal.classList.remove('is-hidden');
  }

  public updateMinimap(
    playerX: number,
    playerZ: number,
    facingYaw: number,
    regionName: string,
    clockLabel: string,
    enemies: readonly ActiveEnemy[],
    collectedItems: readonly string[],
    questMarker?: { readonly x: number; readonly z: number } | null
  ): void {
    this.regionBadge.textContent = regionName;
    this.clockBadge.textContent = clockLabel;

    const ctx = this.minimapCtx;
    const size = this.minimapCanvas.width;
    const half = size * 0.5;
    const scale = 0.52; // ~180m tầm nhìn trên minimap

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);

    const toMini = (wx: number, wz: number): readonly [number, number] => [
      half + (wx - playerX) * scale,
      half + (wz - playerZ) * scale
    ];

    for (const r of WORLD_DATA.regions) {
      const [x1, y1] = toMini(r.minX, r.minZ);
      const [x2, y2] = toMini(r.maxX, r.maxZ);
      ctx.fillStyle = r.color;
      ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
    }

    // Suối rừng
    const [sx1, sy1] = toMini(-150, -226);
    const [sx2, sy2] = toMini(150, -214);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(sx1, sy1, sx2 - sx1, Math.max(2, sy2 - sy1));

    // Vật phẩm ẩn gần đó
    ctx.fillStyle = '#4ade80';
    for (const item of WORLD_DATA.hiddenItems) {
      if (collectedItems.includes(item.id)) continue;
      const [ix, iy] = toMini(item.x, item.z);
      ctx.fillRect(ix - 2, iy - 2, 4, 4);
    }

    // Điểm dịch chuyển
    ctx.fillStyle = '#38bdf8';
    for (const ft of WORLD_DATA.fastTravelPoints) {
      const [fx, fy] = toMini(ft.x, ft.z);
      ctx.beginPath();
      ctx.arc(fx, fy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Quái vật
    ctx.fillStyle = '#ef4444';
    for (const e of enemies) {
      if (!e.alive) continue;
      const [ex, ey] = toMini(e.x, e.z);
      ctx.beginPath();
      ctx.arc(ex, ey, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mục tiêu nhiệm vụ đang theo dõi
    if (questMarker) {
      const [qx, qy] = toMini(questMarker.x, questMarker.z);
      const clampedX = Math.max(6, Math.min(size - 6, qx));
      const clampedY = Math.max(6, Math.min(size - 6, qy));
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(clampedX, clampedY, 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Mũi tên người chơi ở tâm
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-facingYaw);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(-4.5, -5);
    ctx.lineTo(4.5, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
