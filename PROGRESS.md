# TIẾN ĐỘ DỰ ÁN "KHE NỨT" (PROGRESS.md)

Cập nhật lần cuối: 2026-12-26 (Hoàn tất Giai đoạn 5A: Nền Chunk Streaming + Ngày/Đêm + Bản đồ + Rừng Ngọc Bích 300×300m — Chờ người dùng thử trước khi làm Núi tuyết)

- **Repo GitHub:** `https://github.com/hamy0333589588-debug/khe-nut` (đã gắn SSH Deploy Key tự động đẩy code)
- **Link chơi chính thức (Vercel Hobby):** `https://khe-nut-zeta.vercel.app/`

## Trạng thái các giai đoạn
- [x] **Giai đoạn 0:** Tài liệu thiết kế ngắn, đánh giá thư viện, kế hoạch 8 giai đoạn, phân tích rủi ro iPhone X *(Đã duyệt)*
- [x] **Giai đoạn 1:** Đăng trang thử trống lên Vercel (nối GitHub) và xác nhận kết nối *(Đã hoàn tất)*
- [x] **Giai đoạn 2:** Nhân vật, vật lý Rapier, camera góc nhìn thứ 3, joystick đa chạm, 1 khu phố 200×200m, bảng đo FPS *(Đã hoàn tất)*
- [x] **Giai đoạn 3:** Anh hùng Lôi Vũ, chiến đấu cơ bản, 2 loại quái, 1 nhiệm vụ, tự lưu + xuất/nhập file lưu + unit test *(Đã hoàn tất)*
- [~] **Giai đoạn 4:** Thêm 3 anh hùng Thạch Giáp, Dạ Yến, Hỏa Linh + cây nâng cấp + đổi anh hùng tại căn cứ
  - [x] **Giai đoạn 4A:** **Thạch Giáp** + Trạm Căn Cứ đổi anh hùng + Cây nâng cấp 3 nhánh riêng *(Đã hoàn tất)*
  - [ ] **Giai đoạn 4B:** **Dạ Yến** *(chờ lượt hoặc sau GĐ 5 theo chỉ định)*
  - [ ] **Giai đoạn 4C:** **Hỏa Linh** *(chờ lượt hoặc sau GĐ 5 theo chỉ định)*
- [~] **Giai đoạn 5:** Hệ thống chia ô (chunk) + lần lượt đủ 5 vùng địa hình, ngày/đêm, bản đồ nhỏ/lớn, dịch chuyển nhanh, 5 loại quái
  - [~] **Giai đoạn 5A (Hiện tại):** Nền **Chunk Streaming (`64×64m`)** + **Ngày/Đêm** + **Minimap & Bản đồ lớn + Dịch chuyển nhanh** + **Vùng Rừng Ngọc Bích `300×300m`** *(Đã deploy lên Vercel, chờ người dùng chơi thử trước khi sang Núi tuyết)*
  - [ ] **Giai đoạn 5B:** **Vùng Núi tuyết** (vách đá, hang, gió lạnh đẩy người chơi, quái bay)
  - [ ] **Giai đoạn 5C:** **Vùng Sa mạc** (cồn cát, di tích, bão cát giảm tầm nhìn, quái chui từ cát)
  - [ ] **Giai đoạn 5D:** **Vùng Bờ biển** (cảng, hải đăng, đảo nhỏ, quái giáp dày)
- [ ] **Giai đoạn 6:** Đủ chuỗi 5 nhiệm vụ & trùm riêng cho mỗi anh hùng, 7 loại nhiệm vụ, trận chiến trùm cuối
- [ ] **Giai đoạn 7:** Tối ưu sâu cho iPhone X, sửa lỗi, PWA màn hình chính, âm thanh hoàn chỉnh, hướng dẫn người chơi mới

---

## Nhật ký chi tiết Giai đoạn 5A (Chunk Streaming & Rừng Ngọc Bích)

### Việc đã làm
1. **Nền Chunk Streaming (`src/world/chunk-manager.ts`, `src/ui/debug-hud.ts`):**
   - Chia bản đồ thành các ô vuông `64×64m`, tải vùng `3×3` quanh người chơi (tối đa 1 chunk/khung hình để không khựng khi qua ranh giới) và giải phóng triệt để geometry/material/collider khi đi xa.
   - Bổ sung chỉ số **Chunks** và **Geo GPU** lên Bảng Debug để theo dõi trực tiếp trước và sau khi chuyển vùng.
2. **Mở cổng Bắc Thành phố (`src/world/city-district.ts`) nối liền Rừng Ngọc Bích `300×300m` (`src/world/forest-region.ts`):**
   - Đi bộ thẳng qua cổng Bắc (`x ∈ [-14, 14], z = -100`) sang Rừng Ngọc Bích (`x ∈ [-150, 150], z ∈ [-400, -100]`) liền mạch không màn hình chờ, không rơi xuyên đất.
   - Rừng gồm: cây dày (`InstancedMesh`), **Suối Đom Đóm** & cầu gỗ, **3 địa danh** (*Cổng Rừng Tân Cảng, Suối Đom Đóm, Đền Rễ Cây*), **5 Linh Thạch ẩn** (+40 XP & +1 Mảnh), **1 Điểm Dịch Chuyển Nhanh** cạnh Đền Rễ Cây, **2 sự kiện ngẫu nhiên** (*Phục Kích Bụi Rậm* & *Giải Vây Đền Rễ Cây*), và **1 loại quái mới** (*Báo Rừng Phục Kích* `forest_ambusher` trong `enemies.json`).
3. **Chu kỳ Ngày/Đêm (`src/world/day-night.ts`) & Bản đồ nhỏ/lớn + Dịch chuyển nhanh (`src/ui/world-map.ts`):**
   - Chu kỳ Ngày/Đêm 4 phút đổi màu trời, sương mù và ánh sáng tự động.
   - **Minimap** góc trên phải cập nhật theo vị trí & hướng nhìn; bấm vào mở **Bản đồ lớn** xem toàn cảnh Thành phố + Rừng, đếm vật phẩm ẩn và **Dịch chuyển nhanh** giữa Căn Cứ Thành phố và Đền Rễ Cây.
4. **Kiểm thử (`tests/stage5a.test.ts`):** Tổng cộng **20/20 bài test** đạt.

### Việc chưa làm (Dành cho Giai đoạn 5B, 5C, 5D)
- Núi tuyết (5B), Sa mạc (5C), Bờ biển (5D) — sẽ làm lần lượt sau khi bạn thử xong Vùng Rừng.

### Phân biệt Đã kiểm tra vs Chưa kiểm tra
- **Đã kiểm tra (trên máy phát triển & trình duyệt máy tính mở link Vercel thật):**
  - `npm run test`: 20/20 bài test đạt.
  - `npm run build`: 0 lỗi TypeScript strict.
  - Mở `https://khe-nut-zeta.vercel.app/`: đo Draw call & Geo GPU tại Thành phố trước khi đi, đi bộ xuyên cổng Bắc sang Rừng Ngọc Bích (xem Chunk tự nạp & giải phóng, không rơi xuyên đất), chạm Minimap mở Bản đồ lớn và Dịch chuyển nhanh về Căn Cứ Thành phố.
- **Chưa kiểm tra (cần người dùng thử trên iPhone thật):**
  - Chơi liên tục **15 phút** trên iPhone (dạo giữa Thành phố & Rừng, đánh sự kiện ngẫu nhiên, nhặt linh thạch) xem có bị văng Safari hay tụt FPS dưới 30 ở mức Đồ họa Thấp không.
