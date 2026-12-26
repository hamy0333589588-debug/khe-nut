# TIẾN ĐỘ DỰ ÁN "KHE NỨT" (PROGRESS.md)

Cập nhật lần cuối: 2026-12-26 (Hoàn tất Giai đoạn 6A: Chuỗi 5 nhiệm vụ + Trùm Lôi Vũ 2 giai đoạn — Chờ người dùng thử trước khi làm Thạch Giáp)

- **Repo GitHub:** `https://github.com/hamy0333589588-debug/khe-nut` (đã gắn SSH Deploy Key tự động đẩy code)
- **Link chơi chính thức (Vercel Hobby):** `https://khe-nut-zeta.vercel.app/`

## Trạng thái các giai đoạn
- [x] **Giai đoạn 0–3:** Thiết kế, Vercel, Khu phố, Lôi Vũ, Lưu game *(Đã hoàn tất)*
- [~] **Giai đoạn 4:** Thạch Giáp *(4A xong)*; Dạ Yến *(4B)* & Hỏa Linh *(4C)* đang chờ
- [~] **Giai đoạn 5:** Chunk Streaming + Rừng Ngọc Bích *(5A xong)*; Núi tuyết, Sa mạc, Bờ biển đang chờ
- [~] **Giai đoạn 6:** Chuỗi nhiệm vụ, trùm, trận cuối *(Đã duyệt bảng cốt truyện)*
  - [~] **Giai đoạn 6A (Hiện tại):** **Chuỗi 5 nhiệm vụ & Trùm Lôi Quái Hư Không (2 giai đoạn)** của Lôi Vũ *(Đã deploy lên Vercel, chờ người dùng chơi thử trước khi làm chuỗi Thạch Giáp)*
  - [ ] **Giai đoạn 6B:** Chuỗi 5 nhiệm vụ & Trùm của **Thạch Giáp**
  - [ ] **Giai đoạn 6C:** Chuỗi 5 nhiệm vụ & Trùm của **Dạ Yến**
  - [ ] **Giai đoạn 6D:** Chuỗi 5 nhiệm vụ & Trùm của **Hỏa Linh**
  - [ ] **Giai đoạn 6E:** **Trận Cuối** (Mặc Quân 3 giai đoạn, đổi 4 anh hùng trong trận)
- [ ] **Giai đoạn 7:** Tối ưu sâu cho iPhone X, sửa lỗi, PWA màn hình chính, âm thanh hoàn chỉnh, hướng dẫn người chơi mới

---

## Nhật ký chi tiết Giai đoạn 6A (Chuỗi 5 nhiệm vụ & Trùm Lôi Vũ)

### Việc đã làm
1. **Định nghĩa toàn bộ nhiệm vụ bằng JSON (`src/data/story-quests.json`, `src/data/enemies.json`):**
   - **NV 1 — Khe Nứt Đầu Tiên** *(Tiêu diệt)*: Quảng trường Tân Cảng.
   - **NV 2 — Mạch Điện Mất Tích** *(Giải cứu)*: Phố Đông, hạ quái canh gác & phá 3 lồng từ trường cứu 3 kỹ sư.
   - **NV 3 — Truy Đuổi Kẻ Đánh Cắp** *(Rượt đuổi)*: Bám theo hạ *Kẻ Cắp Lõi Điện* trước khi nó trốn thoát vào rừng.
   - **NV 4 — Lưới Sáng Rừng Sâu** *(Giải đố)*: Kích hoạt 3 trụ dẫn sét đúng thứ tự `1 → 2 → 3` quanh Đền Rễ Cây (bấm sai tự reset, không bao giờ kẹt).
   - **NV 5 — Bóng Ma Trạm Biến Áp** *(Trùm)*: Hạ **Lôi Quái Hư Không (2 giai đoạn)** tại Quảng trường Đồng Hồ — GĐ 1 bắn cầu điện; GĐ 2 (< 50% máu) gọi thêm quái và giáng sét diện rộng báo vòng đỏ lớn; thua chơi lại ngay từ giai đoạn đang đánh (`checkpoint` GĐ 1/GĐ 2).
2. **Hỗ trợ thử nghiệm & trải nghiệm (`src/quests/story-quest-manager.ts`, `src/ui/combat-hud.ts`, `src/ui/debug-hud.ts`, `src/ui/world-map.ts`):**
   - Nút **Bỏ qua** trên mọi hộp thoại.
   - Thanh máu Trùm (**Boss Bar**) ghi rõ `Giai đoạn 1/2` và `Giai đoạn 2/2`.
   - Đánh dấu mục tiêu nhiệm vụ bằng cột sáng 3D & vòng vàng trên **Minimap**.
   - Chế độ **Debug nhảy nhiệm vụ** (`NV1`..`NV5`) ngay trong bảng Debug để nhảy thẳng tới từng nhiệm vụ.
3. **Kiểm thử (`tests/stage6a.test.ts`):** Tổng cộng **23/23 bài test** đạt.

### Phân biệt Đã kiểm tra vs Chưa kiểm tra
- **Đã kiểm tra (trên máy phát triển & trình duyệt máy tính mở link Vercel thật):**
  - `npm run test`: 23/23 bài test đạt.
  - `npm run build`: 0 lỗi TypeScript strict.
  - Mở `https://khe-nut-zeta.vercel.app/`: thử nút Debug nhảy `NV2` (Giải cứu), `NV3` (Rượt đuổi), `NV4` (Giải đố), `NV5` (Trùm Lôi Quái Hư Không + Boss Bar + nút Bỏ qua hội thoại), 0 lỗi console.
- **Chưa kiểm tra (cần người dùng thử trên iPhone thật):**
  - Chơi liền mạch trên iPhone từ NV 1 → NV 5 của Lôi Vũ và đo **FPS trên iPhone X** (mức Đồ họa Thấp) khi đánh Trùm ở Giai đoạn 2.
