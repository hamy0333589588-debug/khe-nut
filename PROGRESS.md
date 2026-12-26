# TIẾN ĐỘ DỰ ÁN "KHE NỨT" (PROGRESS.md)

Cập nhật lần cuối: 2026-12-26 (Hoàn tất Giai đoạn 2 — Đã đẩy lên Vercel, chờ người dùng chơi thử & đo FPS trên iPhone)

- **Repo GitHub:** `https://github.com/hamy0333589588-debug/khe-nut` (đã gắn SSH Deploy Key tự động đẩy code)
- **Link chơi chính thức (Vercel Hobby):** `https://khe-nut-zeta.vercel.app/`

## Trạng thái các giai đoạn
- [x] **Giai đoạn 0:** Tài liệu thiết kế ngắn, đánh giá thư viện, kế hoạch 8 giai đoạn, phân tích rủi ro iPhone X *(Đã duyệt)*
- [x] **Giai đoạn 1:** Đăng trang thử trống lên Vercel (nối GitHub) và xác nhận kết nối *(Đã hoàn tất)*
- [~] **Giai đoạn 2:** Nhân vật, vật lý Rapier, camera góc nhìn thứ 3, joystick đa chạm, 1 khu phố 200×200m, bảng đo FPS *(Đã deploy lên Vercel, chờ người dùng chơi thử & đo FPS trên iPhone)*
- [ ] **Giai đoạn 3:** Anh hùng Lôi Vũ, chiến đấu cơ bản, 2 loại quái, 1 nhiệm vụ, tự lưu + xuất/nhập file lưu + unit test
- [ ] **Giai đoạn 4:** Thêm 3 anh hùng Thạch Giáp, Dạ Yến, Hỏa Linh + cây nâng cấp + đổi anh hùng tại căn cứ
- [ ] **Giai đoạn 5:** Hệ thống chia ô (chunk) + lần lượt đủ 5 vùng địa hình, ngày/đêm, bản đồ nhỏ/lớn, dịch chuyển nhanh, 5 loại quái
- [ ] **Giai đoạn 6:** Đủ chuỗi 5 nhiệm vụ & trùm riêng cho mỗi anh hùng, 7 loại nhiệm vụ, trận chiến trùm cuối
- [ ] **Giai đoạn 7:** Tối ưu sâu cho iPhone X, sửa lỗi, PWA màn hình chính, âm thanh hoàn chỉnh, hướng dẫn người chơi mới

---

## Nhật ký chi tiết Giai đoạn 2

### Việc đã làm
1. Cài đặt khóa cứng phiên bản `three@0.188.0`, `@types/three@0.188.0` và `@dimforge/rapier3d-compat@0.21.0`; tách gói tải động (`import()`) trong `src/main.ts` để hiện màn hình chờ tức thì trên Safari iPhone với tổng dung lượng tải gzip chỉ `~1.82 MB` (thấp hơn rất xa trần `30 MB`).
2. **Nhân vật tạm & Vật lý (`src/player/hero-avatar.ts`, `src/player/character-controller.ts`):**
   - Mô hình siêu anh hùng low-poly có khớp hông, thân, đầu/kính visor, khăn năng lượng, tay, khuỷu, đùi, gối, giày và bóng tròn dưới chân (`blobShadow`).
   - Animation nội suy mượt theo thời gian thực cho đủ các trạng thái: **Đứng (nhịp thở), Đi bộ (kéo nhẹ cần gạt), Chạy (kéo mạnh cần gạt), Nhảy, Rơi & Nhún gối tiếp đất**.
   - Vật lý Rapier `KinematicCharacterController`: tự bước lên vỉa hè/bậc thấp (`enableAutostep`), bám mặt đất (`enableSnapToGround`), nhảy nhạy với `coyoteTime` & `jumpBuffer`, sàn vật lý dày `4m` + chốt an toàn đảm bảo không bao giờ lọt xuống đất hay văng khỏi khu phố.
3. **Camera góc nhìn thứ ba (`src/player/third-person-camera.ts`):**
   - Xoay mượt khi vuốt bên phải màn hình (hoặc kéo chuột trên máy tính).
   - Chống xuyên tường bằng phép quét hình cầu Rapier (`world.castShape` bán kính `0.22m`): kéo camera sát lại tức thì khi vướng tường tòa nhà/mặt đất và trả ra êm ái khi hết vướng.
4. **Điều khiển đa chạm & Giao diện iPhone (`src/ui/touch-controls.ts`, `src/ui/debug-hud.ts`, `src/styles/main.css`):**
   - Tách riêng từng ngón chạm theo `touch.identifier`: dùng cùng lúc **Joystick trái** + **Nút Nhảy phải (`78×78 px`)** + **Vuốt xoay camera bên phải**.
   - Giữ nguyên chơi ngang, nhắc xoay ngang khi cầm dọc, chừa vùng an toàn tai thỏ & thanh Home (`safe-area-inset`), chặn cuộn/phóng to 2 ngón, tự tạm dừng khi ẩn ứng dụng và khôi phục khi mất WebGL.
   - Bảng Debug bật/tắt trực tiếp góc trên trái hiện: **FPS, Draw calls, Số tam giác, DPR** và nút đổi nhanh **Đồ họa: Thấp / Trung / Cao** (kèm cơ chế tự hạ mức nếu FPS thấp).
5. **Khu phố Tân Cảng `200 × 200 m` (`src/world/city-district.ts`):**
   - Quy hoạch 9 lô phố quanh Quảng trường Trung tâm: mặt đường nhựa + vạch kẻ đường + vỉa hè nổi + đài bậc thang + **18 tòa nhà** nhiều màu/chiều cao + **36 đèn đường** + **40 cây xanh**.
   - Gộp lưới bằng `InstancedMesh` giúp cả khu phố + nhân vật chỉ tốn khoảng **20–25 draw calls** và **< 6.000 tam giác** (rất nhẹ so với giới hạn `< 150 draw calls` và `< 200.000 tam giác`).
6. Viết thêm bộ kiểm thử `tests/stage2.test.ts` (tổng cộng **9/9 bài test** đạt).

### Việc chưa làm (Đúng phạm vi dành cho Giai đoạn 3–7)
- Chiến đấu, kỹ năng anh hùng Lôi Vũ, quái vật, nhiệm vụ, lưu game (Giai đoạn 3).
- 3 anh hùng còn lại (Giai đoạn 4), 4 vùng địa hình khác & chia ô thế giới lớn (Giai đoạn 5), chuỗi nhiệm vụ & trùm (Giai đoạn 6), PWA offline & âm thanh (Giai đoạn 7).

### Phân biệt Đã kiểm tra vs Chưa kiểm tra
- **Đã kiểm tra (trên máy phát triển & trình duyệt tự động):**
  - `npm run test`: 9/9 bài test đạt (`tests/device.test.ts`, `tests/stage2.test.ts`).
  - `npm run build` (`tsc --noEmit && vite build` đích `safari16`): 0 lỗi TypeScript strict, tách chunk sạch.
  - Mở trực tiếp bản deploy trên `https://khe-nut-zeta.vercel.app/` bằng trình duyệt tích hợp: kiểm tra dựng cảnh 3D khu phố, nhân vật di chuyển/nhảy, bảng Debug hiện FPS, Draw calls và số tam giác chính xác, 0 lỗi console.
- **Chưa kiểm tra (cần người dùng thử trên iPhone thật):**
  - Cảm giác đa chạm thực tế bằng hai ngón cái trên màn hình Safari iPhone.
  - Chạy liên tục 3 phút trên iPhone xem độ ổn định bộ nhớ/nhiệt độ.
  - Số **FPS thực tế trên iPhone X** ở mức đồ họa **Thấp** (mình không có iPhone thật nên nhờ bạn đọc con số trên bảng Debug góc trái màn hình).
