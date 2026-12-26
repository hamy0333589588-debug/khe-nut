import './styles/main.css';

const appRoot = document.querySelector<HTMLElement>('#app');
if (!appRoot) {
  throw new Error('Không tìm thấy phần tử #app để khởi chạy Khe Nứt.');
}

// Hiển thị màn hình chờ tức thì (< 5 KB) trên Safari iPhone trong khi nạp Three.js & Rapier WASM
appRoot.innerHTML = `
  <div class="game-stage">
    <div class="loading-overlay">
      <div class="loading-title">KHE NỨT</div>
      <div class="loading-sub">Đang tải động cơ 3D & khu phố Tân Cảng...</div>
    </div>
  </div>
`;

void import('./core/stage2-engine')
  .then(({ mountStage2Game }) => mountStage2Game(appRoot))
  .catch((err: unknown) => {
    const sub = appRoot.querySelector<HTMLElement>('.loading-sub');
    if (sub) {
      sub.textContent = `Lỗi tải trò chơi: ${err instanceof Error ? err.message : 'Vui lòng tải lại trang.'}`;
    }
  });
