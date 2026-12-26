# TIẾN ĐỘ DỰ ÁN "KHE NỨT" (PROGRESS.md)

Cập nhật lần cuối: 2026-12-26 (Hoàn tất Giai đoạn 6B: Chuỗi 5 nhiệm vụ + Trùm Thạch Giáp — Chờ người dùng thử trước khi làm Dạ Yến)

- **Repo GitHub:** `https://github.com/hamy0333589588-debug/khe-nut` (đã gắn SSH Deploy Key tự động đẩy code)
- **Link chơi chính thức (Vercel Hobby):** `https://khe-nut-zeta.vercel.app/`

## Trạng thái các giai đoạn
- [x] **Giai đoạn 0–3:** Thiết kế, Vercel, Khu phố, Lôi Vũ, Lưu game *(Đã hoàn tất)*
- [~] **Giai đoạn 4:** Thạch Giáp *(4A xong)*; Dạ Yến *(4B)* & Hỏa Linh *(4C)* đang chờ
- [~] **Giai đoạn 5:** Chunk Streaming + Rừng Ngọc Bích *(5A xong)*; Núi tuyết, Sa mạc, Bờ biển đang chờ
- [~] **Giai đoạn 6:** Chuỗi nhiệm vụ, trùm, trận cuối *(Đã duyệt bảng cốt truyện)*
  - [x] **Giai đoạn 6A:** Chuỗi 5 nhiệm vụ & Trùm Lôi Quái Hư Không (2 giai đoạn) của **Lôi Vũ** *(Đã hoàn tất)*
  - [~] **Giai đoạn 6B (Hiện tại):** Chuỗi 5 nhiệm vụ & Trùm **Cự Thú Băng Nham (2 giai đoạn)** của **Thạch Giáp** *(Đã deploy lên Vercel, chờ người dùng chơi thử trước khi làm tiếp Dạ Yến)*
  - [ ] **Giai đoạn 6C:** **Dạ Yến** + chuỗi 5 nhiệm vụ & Trùm
  - [ ] **Giai đoạn 6D:** **Hỏa Linh** + chuỗi 5 nhiệm vụ & Trùm
  - [ ] **Giai đoạn 6E:** **Trận Cuối** (Mặc Quân 3 giai đoạn, đổi 4 anh hùng trong trận)
- [ ] **Giai đoạn 7:** Tối ưu sâu cho iPhone X, sửa lỗi, PWA màn hình chính, âm thanh hoàn chỉnh, hướng dẫn người chơi mới

---

## Nhật ký chi tiết Giai đoạn 6B (Chuỗi 5 nhiệm vụ & Trùm Thạch Giáp)

### Việc đã làm
1. **Định nghĩa chuỗi 5 nhiệm vụ Thạch Giáp bằng JSON (`src/data/story-quests.json`, `src/data/enemies.json`):**
   - **NV 1 — Bức Tường Sống** *(Phòng thủ)*: Bảo vệ trú ẩn người dân tại Quảng trường Trung tâm suốt 45 giây.
   - **NV 2 — Đoàn Xe Tiếp Tế** *(Hộ tống)*: Đi cạnh hộ tống xe chở đá sưởi vượt đường mòn Rừng Ngọc Bích & Suối Đom Đóm.
   - **NV 3 — Tiếng Vọng Hang Băng** *(Giải cứu)*: Hạ quái & giải cứu 2 nhà thám hiểm ở rìa Bắc Rừng Ngọc Bích.
   - **NV 4 — Khóa Mạch Địa Chấn** *(Giải đố)*: Kích hoạt 3 phiến đá cổ đúng thứ tự `1 → 2 → 3` tại Đền Rễ Cây.
   - **NV 5 — Kẻ Nghiền Nát Đỉnh Băng** *(Trùm)*: Hạ **Cự Thú Băng Nham (2 giai đoạn, 640 HP)** với checkpoint giữa giai đoạn.
2. **Hỗ trợ Phòng thủ, Hộ tống & Lưu tiến độ riêng từng anh hùng (`src/quests/story-quest-manager.ts`, `src/save/save-system.ts`):**
   - Quái tự chọn tấn công Trú ẩn/Xe tiếp tế khi lại gần; xe tiếp tế tự chạy khi anh hùng đi cạnh.
   - Nút Debug `NV1..NV5` nhảy thẳng tới 5 nhiệm vụ của **anh hùng đang chọn** (đổi sang Thạch Giáp tại Căn Cứ rồi bấm `NV1..NV5`).
3. **Kiểm thử (`tests/stage6b.test.ts`):** Tổng cộng **26/26 bài test** đạt.

### Phân biệt Đã kiểm tra vs Chưa kiểm tra
- **Đã kiểm tra (trên máy phát triển & trình duyệt máy tính mở link Vercel thật):**
  - `npm run test`: 26/26 bài test đạt.
  - `npm run build`: 0 lỗi TypeScript strict.
  - Mở `https://khe-nut-zeta.vercel.app/`: đổi sang Thạch Giáp, thử Debug nhảy `NV1` (Phòng thủ 45s), `NV2` (Hộ tống xe), `NV5` (Trùm Cự Thú Băng Nham + Boss Bar `640 / 640`), 0 lỗi console.
- **Chưa kiểm tra (cần người dùng thử trên iPhone thật):**
  - Chơi trọn vẹn chuỗi 5 nhiệm vụ **Thạch Giáp** trên iPhone và đo **FPS trên iPhone X** (mức Đồ họa Thấp) khi đánh Trùm Cự Thú Băng Nham ở GĐ 2.
