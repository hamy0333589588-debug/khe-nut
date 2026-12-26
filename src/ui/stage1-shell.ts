import {
  detectDeviceCapabilities,
  evaluateStage1Readiness,
  type DeviceCapabilities
} from '../core/device';

export function mountStage1Shell(root: HTMLElement): void {
  root.innerHTML = `
    <div class="safe-frame" id="stage1-frame">
      <header class="header-bar">
        <div class="brand">
          <svg class="rift-icon" viewBox="0 0 64 64" aria-hidden="true">
            <polygon points="32,4 44,24 37,32 47,60 22,36 29,28" fill="#38bdf8" />
            <polygon points="32,10 39,25 33,32 41,53 26,35 31,28" fill="#facc15" />
          </svg>
          <div>
            <div class="brand-title">KHE NỨT — GIAI ĐOẠN 1</div>
            <div class="brand-sub">Trang kiểm tra kết nối Vercel & tương thích Safari iPhone</div>
          </div>
        </div>
        <div class="ready-pill" id="readiness-pill">Đang kiểm tra...</div>
      </header>

      <main class="main-grid">
        <section class="status-grid" aria-label="Thông số thiết bị">
          <div class="status-card">
            <span class="card-label">Đồ họa 3D (WebGL2)</span>
            <span class="card-value" id="val-webgl2">--</span>
          </div>
          <div class="status-card">
            <span class="card-label">Vật lý Rapier (WebAssembly)</span>
            <span class="card-value" id="val-wasm">--</span>
          </div>
          <div class="status-card">
            <span class="card-label">Khung hình & Tỉ lệ điểm ảnh</span>
            <span class="card-value" id="val-screen">--</span>
          </div>
          <div class="status-card">
            <span class="card-label">Trạng thái ứng dụng</span>
            <span class="card-value" id="val-appstate">Đang hoạt động</span>
          </div>
        </section>

        <section class="touch-tester" id="touch-pad" aria-label="Ô thử đa chạm">
          <div class="touch-count" id="touch-count">0 ngón chạm</div>
          <div class="touch-hint">
            Chạm thử 2–3 ngón cùng lúc vào ô này để kiểm tra đa chạm & chặn cuộn trang
          </div>
        </section>
      </main>

      <footer class="footer-bar">
        <div class="footer-note" id="readiness-msg">
          Viền xanh biểu thị vùng an toàn (không bị che bởi tai thỏ hoặc thanh Home).
        </div>
        <button type="button" class="action-btn" id="recheck-btn">Kiểm tra lại</button>
      </footer>
    </div>

    <div class="portrait-overlay" id="portrait-overlay" role="dialog" aria-live="polite">
      <div class="rotate-badge" aria-hidden="true">&#x21BB;</div>
      <div class="portrait-title">Vui lòng xoay ngang iPhone</div>
      <p class="portrait-desc">
        "Khe Nứt" được thiết kế cho màn hình ngang. Hãy mở khóa xoay màn hình và đặt ngang điện thoại để tiếp tục.
      </p>
    </div>
  `;

  const webglEl = root.querySelector<HTMLElement>('#val-webgl2');
  const wasmEl = root.querySelector<HTMLElement>('#val-wasm');
  const screenEl = root.querySelector<HTMLElement>('#val-screen');
  const appStateEl = root.querySelector<HTMLElement>('#val-appstate');
  const pillEl = root.querySelector<HTMLElement>('#readiness-pill');
  const msgEl = root.querySelector<HTMLElement>('#readiness-msg');
  const portraitOverlay = root.querySelector<HTMLElement>('#portrait-overlay');
  const touchPad = root.querySelector<HTMLElement>('#touch-pad');
  const touchCountEl = root.querySelector<HTMLElement>('#touch-count');
  const recheckBtn = root.querySelector<HTMLButtonElement>('#recheck-btn');

  let pauseCount = 0;

  const renderCapabilities = (caps: DeviceCapabilities): void => {
    if (webglEl) {
      webglEl.textContent = caps.webgl2 ? 'Đạt chuẩn WebGL2' : 'Không hỗ trợ';
      webglEl.className = `card-value ${caps.webgl2 ? 'val-ok' : 'val-err'}`;
    }
    if (wasmEl) {
      wasmEl.textContent = caps.wasm ? 'Sẵn sàng (WASM bật)' : 'Bị chặn (Lockdown?)';
      wasmEl.className = `card-value ${caps.wasm ? 'val-ok' : 'val-err'}`;
    }
    if (screenEl) {
      screenEl.textContent = `${caps.viewportWidth}×${caps.viewportHeight} | DPR ${caps.rawPixelRatio}→${caps.clampedPixelRatio}`;
    }
    const verdict = evaluateStage1Readiness(caps);
    if (pillEl) {
      pillEl.textContent = verdict.ready ? 'Sẵn sàng trên iPhone' : 'Cần kiểm tra cài đặt';
      pillEl.className = verdict.ready ? 'ready-pill' : 'ready-pill is-error';
    }
    if (msgEl) {
      const modeLabel = caps.isStandalonePwa ? 'Chế độ Màn hình chính (PWA)' : 'Trình duyệt Safari';
      msgEl.textContent = `${verdict.message} (${modeLabel})`;
    }
    if (portraitOverlay) {
      portraitOverlay.classList.toggle('is-visible', !caps.isLandscape);
    }
  };

  const refresh = (): void => {
    const caps = detectDeviceCapabilities(window, document);
    renderCapabilities(caps);
  };

  // Chặn cử chỉ phóng to bằng 2 ngón (pinch-zoom) đặc thù trên Safari iOS
  const preventGesture = (event: Event): void => {
    event.preventDefault();
  };
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });

  // Kiểm tra đa chạm trên ô thử nghiệm (hỗ trợ cả cảm ứng iPhone và chuột máy tính)
  if (touchPad && touchCountEl) {
    const updateTouches = (count: number): void => {
      touchCountEl.textContent = `${count} ngón chạm`;
      touchPad.classList.toggle('is-active', count > 0);
    };

    touchPad.addEventListener(
      'touchstart',
      (e: TouchEvent) => {
        e.preventDefault();
        updateTouches(e.touches.length);
      },
      { passive: false }
    );
    touchPad.addEventListener(
      'touchmove',
      (e: TouchEvent) => {
        e.preventDefault();
        updateTouches(e.touches.length);
      },
      { passive: false }
    );
    touchPad.addEventListener(
      'touchend',
      (e: TouchEvent) => {
        e.preventDefault();
        updateTouches(e.touches.length);
      },
      { passive: false }
    );
    touchPad.addEventListener(
      'touchcancel',
      (e: TouchEvent) => {
        updateTouches(e.touches.length);
      },
      { passive: false }
    );

    // Hỗ trợ nhấp chuột khi mở phụ trên máy tính
    touchPad.addEventListener('mousedown', () => updateTouches(1));
    window.addEventListener('mouseup', () => {
      if (touchPad.classList.contains('is-active')) {
        updateTouches(0);
      }
    });
  }

  // Kiểm tra tự động nhận biết khi người chơi chuyển sang ứng dụng khác trên iPhone
  document.addEventListener('visibilitychange', () => {
    if (!appStateEl) {
      return;
    }
    if (document.hidden) {
      pauseCount += 1;
      appStateEl.textContent = 'Đang tạm dừng';
    } else {
      appStateEl.textContent =
        pauseCount > 0 ? `Đã khôi phục (${pauseCount} lần ẩn)` : 'Đang hoạt động';
      refresh();
    }
  });

  window.addEventListener('resize', refresh);
  window.addEventListener('orientationchange', refresh);
  recheckBtn?.addEventListener('click', refresh);

  refresh();
}
