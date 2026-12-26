# TIẾN ĐỘ DỰ ÁN "KHE NỨT" (PROGRESS.md)

Cập nhật lần cuối: 2026-12-26 (Hoàn tất Giai đoạn 4A: Thạch Giáp + Căn cứ + Cây nâng cấp — Đã đẩy lên Vercel, chờ người dùng thử trước khi làm Dạ Yến)

- **Repo GitHub:** `https://github.com/hamy0333589588-debug/khe-nut` (đã gắn SSH Deploy Key tự động đẩy code)
- **Link chơi chính thức (Vercel Hobby):** `https://khe-nut-zeta.vercel.app/`

## Trạng thái các giai đoạn
- [x] **Giai đoạn 0:** Tài liệu thiết kế ngắn, đánh giá thư viện, kế hoạch 8 giai đoạn, phân tích rủi ro iPhone X *(Đã duyệt)*
- [x] **Giai đoạn 1:** Đăng trang thử trống lên Vercel (nối GitHub) và xác nhận kết nối *(Đã hoàn tất)*
- [x] **Giai đoạn 2:** Nhân vật, vật lý Rapier, camera góc nhìn thứ 3, joystick đa chạm, 1 khu phố 200×200m, bảng đo FPS *(Đã hoàn tất)*
- [x] **Giai đoạn 3:** Anh hùng Lôi Vũ, chiến đấu cơ bản, 2 loại quái, 1 nhiệm vụ, tự lưu + xuất/nhập file lưu + unit test *(Đã hoàn tất)*
- [~] **Giai đoạn 4:** Thêm 3 anh hùng Thạch Giáp, Dạ Yến, Hỏa Linh + cây nâng cấp + đổi anh hùng tại căn cứ
  - [~] **Giai đoạn 4A (Hiện tại):** **Thạch Giáp** + Trạm Căn Cứ đổi anh hùng + Cây nâng cấp 3 nhánh riêng + Lưu đa anh hùng *(Đã deploy lên Vercel, chờ người dùng chơi thử trước khi sang 4B)*
  - [ ] **Giai đoạn 4B:** **Dạ Yến** (phóng móc đu tòa nhà, Móc Giật, Đá Xoay, Bẫy Cáp, Mạng Cáp Treo)
  - [ ] **Giai đoạn 4C:** **Hỏa Linh** (phản lực lửa bay ngắn, Cầu Lửa, Vòng Lửa, Vệt Cháy, Mưa Sao Lửa)
- [ ] **Giai đoạn 5:** Hệ thống chia ô (chunk) + lần lượt đủ 5 vùng địa hình, ngày/đêm, bản đồ nhỏ/lớn, dịch chuyển nhanh, 5 loại quái
- [ ] **Giai đoạn 6:** Đủ chuỗi 5 nhiệm vụ & trùm riêng cho mỗi anh hùng, 7 loại nhiệm vụ, trận chiến trùm cuối
- [ ] **Giai đoạn 7:** Tối ưu sâu cho iPhone X, sửa lỗi, PWA màn hình chính, âm thanh hoàn chỉnh, hướng dẫn người chơi mới

---

## Nhật ký chi tiết Giai đoạn 4A (Thạch Giáp)

### Việc đã làm
1. **Dữ liệu JSON & Lưu đa anh hùng (`src/data/heroes.json`, `src/data/skills.json`, `src/data/upgrades.json`, `src/save/save-system.ts`):**
   - Thêm dữ liệu **Thạch Giáp** (260 máu, chạy chậm hơn Lôi Vũ, combo 3 đòn nặng, giữ nút Nhảy tụ lực Nhảy Siêu Cao) và 4 kỹ năng (*Cú Đấm Địa Chấn*, *Tường Đá*, *Giáp Nham*, *Núi Lở*).
   - Nâng cấp hệ thống lưu lên `v2` (tự động giữ nguyên tiến trình `v1` Giai đoạn 3), lưu riêng **cấp độ, XP và 3 nhánh nâng cấp** (*Thể Phách, Uy Lực, Nhịp Năng Lượng*) cho từng anh hùng.
2. **Trạm Căn Cứ Tân Cảng & Cây nâng cấp (`src/world/hero-base.ts`, `src/ui/combat-hud.ts`):**
   - Đặt Trạm Căn Cứ tại góc Đông-Nam Quảng trường (`x: 16, z: 16`). Đứng vào vùng sáng hiện nút **Căn Cứ / Đổi Anh Hùng** để đổi qua lại giữa **Lôi Vũ** và **Thạch Giáp**, hoặc nâng cấp 3 nhánh chỉ số bằng Mảnh Nâng Cấp.
3. **Model, Animation & Bộ chiêu Thạch Giáp (`src/player/hero-avatar.ts`, `src/combat/vfx-pool.ts`, `src/core/game-engine.ts`):**
   - Model Thạch Giáp vạm vỡ giáp đá bazan xám đen + mạch khoáng thạch vàng hổ phách + găng đá lớn.
   - **Cú Đấm Địa Chấn:** Sóng xung kích hình quạt rộng, đẩy văng mạnh quái phía trước.
   - **Tường Đá:** Dựng vách đá thật có collider Rapier chặn đạn Pháp Sư Hư Không và cản quái trong `5.5s`.
   - **Giáp Nham:** Tạo `85+` khiên máu ảo + giảm `35%` sát thương nhận vào + vòng sáng hổ phách quanh chân.
   - **Tuyệt chiêu Núi Lở:** Triệu hồi 6 cột đá nhô lên quanh bán kính `7.5m`, gây sát thương lớn và hất văng quái.
   - **Giữ nút Nhảy:** Tụ lực từ `0% → 100%` rồi thả tay để bật **Nhảy Siêu Cao**, khi đáp đất tự phát sóng chấn động gây sát thương xung quanh.
4. **Kiểm thử (`tests/stage4a.test.ts`):** Tổng cộng **16/16 bài test** đạt.

### Việc chưa làm (Dành cho Giai đoạn 4B, 4C và sau đó)
- **Dạ Yến** (GĐ 4B) và **Hỏa Linh** (GĐ 4C) — sẽ làm ngay sau khi bạn thử xong Thạch Giáp.
- Mở rộng 5 vùng địa hình chia ô (GĐ 5), đủ chuỗi nhiệm vụ & trùm (GĐ 6), PWA & âm thanh hoàn chỉnh (GĐ 7).

### Phân biệt Đã kiểm tra vs Chưa kiểm tra
- **Đã kiểm tra (trên máy phát triển & trình duyệt máy tính mở link Vercel thật):**
  - `npm run test`: 16/16 bài test đạt.
  - `npm run build` (`tsc --noEmit && vite build` đích `safari16`): 0 lỗi.
  - Mở `https://khe-nut-zeta.vercel.app/`: đi tới Trạm Căn Cứ, nâng cấp & đổi sang Thạch Giáp, thử giữ Nhảy siêu cao, Cú Đấm Địa Chấn, Tường Đá, Giáp Nham và Núi Lở, 0 lỗi console.
- **Chưa kiểm tra (cần người dùng thử trên iPhone thật):**
  - Cảm giác **giữ ngón tay vào nút Nhảy** để tụ lực Nhảy Siêu Cao trên màn hình cảm ứng iPhone.
  - Hoàn thành nhiệm vụ "Khe Nứt Đầu Tiên" bằng **Thạch Giáp** và đo **FPS trên iPhone X** ở mức Đồ họa Thấp khi tung tuyệt chiêu **Núi Lở** vào Đợt 3 (8 quái).
