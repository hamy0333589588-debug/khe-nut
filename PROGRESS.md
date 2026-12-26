# TIẾN ĐỘ DỰ ÁN "KHE NỨT" (PROGRESS.md)

Cập nhật lần cuối: 2026-12-26 (Giai đoạn 1 — Đã build & test cục bộ, chờ nối repo GitHub + Vercel trên iPhone)

## Trạng thái các giai đoạn
- [x] **Giai đoạn 0:** Tài liệu thiết kế ngắn, đánh giá thư viện, kế hoạch 8 giai đoạn, phân tích rủi ro iPhone X *(Đã được người dùng duyệt)*
- [~] **Giai đoạn 1:** Đăng trang thử trống lên Vercel (nối GitHub) và xác nhận mở được trên Safari iPhone *(Đã hoàn thành code, build & test cục bộ; đang hướng dẫn người dùng tạo repo GitHub & nối Vercel trên iPhone để lấy link thật)*
- [ ] **Giai đoạn 2:** Nhân vật, vật lý Rapier, camera góc nhìn thứ 3, joystick đa chạm, 1 khu phố, bảng đo FPS trên iPhone
- [ ] **Giai đoạn 3:** Anh hùng Lôi Vũ, chiến đấu cơ bản, 2 loại quái, 1 nhiệm vụ, tự lưu + xuất/nhập file lưu + unit test
- [ ] **Giai đoạn 4:** Thêm 3 anh hùng Thạch Giáp, Dạ Yến, Hỏa Linh + cây nâng cấp + đổi anh hùng tại căn cứ
- [ ] **Giai đoạn 5:** Hệ thống chia ô (chunk) + lần lượt đủ 5 vùng địa hình, ngày/đêm, bản đồ nhỏ/lớn, dịch chuyển nhanh, 5 loại quái
- [ ] **Giai đoạn 6:** Đủ chuỗi 5 nhiệm vụ & trùm riêng cho mỗi anh hùng, 7 loại nhiệm vụ, trận chiến trùm cuối
- [ ] **Giai đoạn 7:** Tối ưu sâu cho iPhone X, sửa lỗi, PWA màn hình chính, âm thanh hoàn chỉnh, hướng dẫn người chơi mới

---

## Nhật ký chi tiết Giai đoạn 1

### Việc đã làm
1. Tạo khung dự án `khe-nut` với **TypeScript (strict)**, **Vite (`8.4.6`)**, **Vitest (`5.1.2`)**, khóa cứng phiên bản qua `.npmrc` (`save-exact=true`) và `package-lock.json`, cấu hình đích biên dịch `safari16` và `vercel.json`.
2. Tổ chức sẵn toàn bộ cấu trúc phân hệ theo mục 12: `core`, `player`, `combat`, `enemies`, `world`, `quests`, `ui`, `save`, `data`, `tests`.
3. Xây dựng trang thử Giai đoạn 1 (`src/core/device.ts`, `src/ui/stage1-shell.ts`, `src/styles/main.css`):
   - Tự động hiện màn hình nhắc xoay ngang khi cầm dọc iPhone.
   - Chừa vùng an toàn (`safe-area-inset`) cho tai thỏ iPhone X, Dynamic Island và thanh Home; chặn cuộn trang và phóng to hai ngón (`touch-action: none`, chặn `gesturestart`).
   - Tự kiểm tra trên màn hình: **WebGL2**, **WebAssembly** (phát hiện nếu Lockdown Mode đang chặn), kích thước màn hình + tỉ lệ điểm ảnh khóa tối đa `1.5`, ô thử **đa chạm** đếm số ngón chạm cùng lúc, và nhận biết **tạm dừng khi ẩn ứng dụng** (`visibilitychange`).
4. Viết và chạy vượt qua 5/5 bài kiểm thử tự động trong `tests/device.test.ts`; biên dịch `npm run build` thành công với dung lượng siêu nhẹ; khởi tạo kho Git nhánh `main`.

### Việc chưa làm (sẽ hoàn tất ngay khi người dùng tạo repo trên iPhone)
1. Gắn `git remote origin` tới repo GitHub `khe-nut` của người dùng và đẩy (`git push`) bản Giai đoạn 1 lên GitHub.
2. Nhận link Vercel sau khi người dùng bấm nối repo trên Safari iPhone và xác nhận mở tốt trên iPhone thật.
3. Toàn bộ nội dung 3D Three.js + Rapier (thuộc Giai đoạn 2 trở đi).

### Phân biệt Đã kiểm tra vs Chưa kiểm tra
- **Đã kiểm tra (trên máy phát triển):**
  - `npm run test`: 5/5 test đạt (`tests/device.test.ts`).
  - `npm run build` (`tsc --noEmit && vite build` đích `safari16`): Biên dịch sạch 0 lỗi TypeScript strict, tạo gói `dist/` thành công.
- **Chưa kiểm tra (cần người dùng thử trên iPhone thật sau khi lên Vercel):**
  - Mở link Vercel thực tế trên Safari iPhone X / iOS 16+.
  - Hiển thị lời nhắc xoay ngang khi cầm dọc và khung viền xanh vùng an toàn khi xoay ngang.
  - Chạm 2–3 ngón cùng lúc vào ô thử đa chạm và thử ẩn Safari ra màn hình chính rồi mở lại.
