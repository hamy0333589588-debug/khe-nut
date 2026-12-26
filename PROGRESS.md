# TIẾN ĐỘ DỰ ÁN "KHE NỨT" (PROGRESS.md)

Cập nhật lần cuối: 2026-12-26 (Hoàn tất Giai đoạn 3 — Đã đẩy lên Vercel, chờ người dùng chơi thử & đo FPS trên iPhone)

- **Repo GitHub:** `https://github.com/hamy0333589588-debug/khe-nut` (đã gắn SSH Deploy Key tự động đẩy code)
- **Link chơi chính thức (Vercel Hobby):** `https://khe-nut-zeta.vercel.app/`

## Trạng thái các giai đoạn
- [x] **Giai đoạn 0:** Tài liệu thiết kế ngắn, đánh giá thư viện, kế hoạch 8 giai đoạn, phân tích rủi ro iPhone X *(Đã duyệt)*
- [x] **Giai đoạn 1:** Đăng trang thử trống lên Vercel (nối GitHub) và xác nhận kết nối *(Đã hoàn tất)*
- [x] **Giai đoạn 2:** Nhân vật, vật lý Rapier, camera góc nhìn thứ 3, joystick đa chạm, 1 khu phố 200×200m, bảng đo FPS *(Đã hoàn tất)*
- [~] **Giai đoạn 3:** Anh hùng Lôi Vũ, chiến đấu cơ bản, 2 loại quái, 1 nhiệm vụ, tự lưu + xuất/nhập file lưu + unit test *(Đã deploy lên Vercel, chờ người dùng chơi thử hết nhiệm vụ & đo FPS trên iPhone)*
- [ ] **Giai đoạn 4:** Thêm 3 anh hùng Thạch Giáp, Dạ Yến, Hỏa Linh + cây nâng cấp + đổi anh hùng tại căn cứ
- [ ] **Giai đoạn 5:** Hệ thống chia ô (chunk) + lần lượt đủ 5 vùng địa hình, ngày/đêm, bản đồ nhỏ/lớn, dịch chuyển nhanh, 5 loại quái
- [ ] **Giai đoạn 6:** Đủ chuỗi 5 nhiệm vụ & trùm riêng cho mỗi anh hùng, 7 loại nhiệm vụ, trận chiến trùm cuối
- [ ] **Giai đoạn 7:** Tối ưu sâu cho iPhone X, sửa lỗi, PWA màn hình chính, âm thanh hoàn chỉnh, hướng dẫn người chơi mới

---

## Nhật ký chi tiết Giai đoạn 3

### Việc đã làm
1. **Dữ liệu JSON (`src/data/`):** Tách toàn bộ chỉ số anh hùng, kỹ năng, 2 loại quái và nhiệm vụ vào `heroes.json`, `skills.json`, `enemies.json`, `quests.json` cùng bộ đọc chuẩn hóa `src/data/game-data.ts`.
2. **Anh hùng Lôi Vũ & Chiến đấu (`src/player/hero-avatar.ts`, `src/combat/combat-math.ts`, `src/combat/vfx-pool.ts`, `src/core/audio.ts`, `src/core/stage3-engine.ts`):**
   - Thay nhân vật tạm bằng **Lôi Vũ** (áo khoác xanh lam điện, giáp vai hồ quang trắng bạc, lõi ngực & kính điện quang, dải khăn khí động học) kèm animation cho combo 3 đòn, né, lướt trên không và tung chiêu.
   - Đủ combo 3 đòn, **3 Skill** (*Tia Chớp Lướt*, *Xích Sét*, *Lưới Điện*), **Tuyệt chiêu** (*Bão Sét*), **Lướt trên không**, **Né** (có i-frames), **Khóa mục tiêu**, khựng hình nhẹ (hit-stop), rung camera (tắt được) và âm thanh Web Audio mở khóa sau cú chạm đầu tiên.
   - Hiệu ứng điện & hạt dùng Object Pooling + 1 `InstancedMesh` duy nhất để giữ Draw call thấp cho iPhone X.
3. **2 loại quái có báo đòn (`src/enemies/enemy-manager.ts`):**
   - *Kẻ Xung Kích Khe Nứt* (cận chiến, vòng đỏ báo trước `0.65s`).
   - *Pháp Sư Hư Không* (giữ khoảng cách `7.5–13.5m`, tia đỏ báo trước `0.78s`, bắn đạn năng lượng né được bằng di chuyển hoặc Né).
   - Trần tối đa **8 quái cùng lúc**.
4. **Nhiệm vụ "Khe Nứt Đầu Tiên" (`src/quests/first-rift-quest.ts`):**
   - Nói chuyện với Bác Tư → Đến Quảng trường Trung tâm → Đánh 3 đợt quái (4+1, 4+2, 5+3 = 8 con) → Đóng Khe Nứt → Nhận thưởng (+150 XP, +3 Mảnh Nâng Cấp).
   - Nếu gục ngã, người chơi bấm **"Thử lại từ Đợt X"** để đánh lại ngay từ đợt đang dở.
5. **Lưu game & HUD (`src/save/save-system.ts`, `src/ui/combat-hud.ts`, `src/ui/touch-controls.ts`):**
   - Tự động lưu tiến trình & cài đặt vào `localStorage` (mỗi 5s, khi đổi bước nhiệm vụ và khi ẩn Safari).
   - Có hộp thoại **Lưu / Cài đặt** cho phép **Xuất file lưu (.json)**, **Nhập file lưu (.json)** (có kiểm tra dữ liệu chặt chẽ), bật/tắt rung camera, bật/tắt âm thanh.
   - Thanh Máu, Năng lượng, Cấp độ/EXP, Số sát thương nổi và đếm ngược hồi chiêu trên từng nút bấm `>= 46px`.
6. **Kiểm thử tự động (`tests/stage3.test.ts`):** Tổng cộng **13/13 bài test** đạt (bao gồm sát thương, hồi chiêu, dữ liệu nhiệm vụ/quái và lưu/xuất/nhập game).

### Việc chưa làm (Dành cho Giai đoạn 4–7)
- 3 anh hùng Thạch Giáp, Dạ Yến, Hỏa Linh & đổi anh hùng tại căn cứ (Giai đoạn 4).
- Mở rộng 5 vùng địa hình chia ô (chunk), bản đồ nhỏ/lớn, dịch chuyển nhanh (Giai đoạn 5).
- Đủ chuỗi 5 nhiệm vụ/anh hùng, trùm & trận cuối (Giai đoạn 6), PWA offline hoàn chỉnh (Giai đoạn 7).

### Phân biệt Đã kiểm tra vs Chưa kiểm tra
- **Đã kiểm tra (trên máy phát triển & trình duyệt máy tính mở link Vercel thật):**
  - `npm run test`: 13/13 bài test đạt (`tests/device.test.ts`, `tests/stage2.test.ts`, `tests/stage3.test.ts`).
  - `npm run build` (`tsc --noEmit && vite build` đích `safari16`): 0 lỗi TypeScript strict.
  - Mở trực tiếp `https://khe-nut-zeta.vercel.app/` trên trình duyệt tích hợp: kiểm tra Lôi Vũ, hội thoại Bác Tư, tiến vào Quảng trường, chiến đấu tung skill, hiện số sát thương & hồi chiêu, 0 lỗi console.
- **Chưa kiểm tra (cần người dùng thử trên iPhone thật):**
  - Chơi trọn vẹn nhiệm vụ **"Khe Nứt Đầu Tiên"** từ đầu đến cuối bằng cảm ứng trên iPhone.
  - Tắt hẳn Safari rồi mở lại xem tiến trình & cấp độ vẫn còn nguyên.
  - Đo **FPS thực tế trên iPhone X** ở mức **Đồ họa: Thấp** khi đang giao tranh với **8 quái ở Đợt 3**.
