# KHE NỨT

Game hành động siêu anh hùng 3D thế giới mở góc nhìn thứ ba trên trình duyệt, thiết kế nguyên bản và tối ưu chuyên biệt cho **Safari trên iPhone (từ iPhone X, iOS 16+ trở lên, chơi ngang, hỗ trợ PWA)**.

- **Link chơi trực tiếp (Vercel Hobby):** https://khe-nut-zeta.vercel.app/
- **Kho mã nguồn GitHub:** https://github.com/hamy0333589588-debug/khe-nut

## Trạng thái hiện tại — Giai đoạn 2
- **Nhân vật tạm 3D (`src/player/hero-avatar.ts`, `src/player/character-controller.ts`):** Đứng, đi bộ, chạy, nhảy, rơi & nhún tiếp đất mượt mà trên vật lý Rapier (`KinematicCharacterController`, tự bước lên vỉa hè `0.16m`, không lọt xuống đất).
- **Camera góc nhìn thứ ba (`src/player/third-person-camera.ts`):** Vuốt nửa phải màn hình để xoay mượt, chống xuyên tường bằng phép quét cầu vật lý (`castShape`).
- **Đa chạm iPhone (`src/ui/touch-controls.ts`):** Joystick ảo bên trái + nút Nhảy bên phải (`78×78 px`) + vuốt xoay camera dùng 2–3 ngón cùng lúc; hỗ trợ phụ `WASD` + `Space` + kéo chuột trên máy tính.
- **Khu phố Tân Cảng `200 × 200 m` (`src/world/city-district.ts`):** Mặt đường, vạch kẻ, vỉa hè, quảng trường bậc thang, **18 tòa nhà**, **36 đèn đường**, **40 cây xanh** gộp bằng `InstancedMesh` siêu nhẹ kèm đầy đủ va chạm Rapier.
- **Bảng Debug & 3 mức đồ họa (`src/ui/debug-hud.ts`, `src/core/quality.ts`):** Hiện trực tiếp **FPS, Draw calls, Số tam giác, DPR**, đổi nhanh mức đồ họa `Thấp / Trung / Cao` (mặc định iPhone X vào mức `Thấp` `DPR 1.0`), tự hạ mức khi FPS thấp.

## Lệnh phát triển & kiểm thử
```bash
npm install
npm run test
npm run build
```

Xem thêm chi tiết tại [DESIGN.md](./DESIGN.md), [PROGRESS.md](./PROGRESS.md) và [CREDITS.md](./CREDITS.md).
