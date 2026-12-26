# TIẾN ĐỘ DỰ ÁN "KHE NỨT" (PROGRESS.md)

Cập nhật lần cuối: 2026-12-26 (Hoàn tất Giai đoạn 6C: Dạ Yến + Đu móc + Chuỗi 5 nhiệm vụ & Trùm Ưng Cơ Giới — Chờ người dùng thử trước khi làm Hỏa Linh)

- **Repo GitHub:** `https://github.com/hamy0333589588-debug/khe-nut` (đã gắn SSH Deploy Key tự động đẩy code)
- **Link chơi chính thức (Vercel Hobby):** `https://khe-nut-zeta.vercel.app/`

## Trạng thái các giai đoạn
- [x] **Giai đoạn 0–3:** Thiết kế, Vercel, Khu phố, Lôi Vũ, Lưu game *(Đã hoàn tất)*
- [~] **Giai đoạn 4:** Thạch Giáp *(4A xong)*, **Dạ Yến** *(4B/6C xong)*, **Hỏa Linh** *(làm cùng 6D)*
- [~] **Giai đoạn 5:** Chunk Streaming + Rừng Ngọc Bích *(5A xong)*; Núi tuyết, Sa mạc, Bờ biển đang chờ
- [~] **Giai đoạn 6:** Chuỗi nhiệm vụ, trùm, trận cuối *(Đã duyệt bảng cốt truyện)*
  - [x] **Giai đoạn 6A:** Chuỗi 5 nhiệm vụ & Trùm của **Lôi Vũ** *(Đã hoàn tất)*
  - [x] **Giai đoạn 6B:** Chuỗi 5 nhiệm vụ & Trùm của **Thạch Giáp** *(Đã hoàn tất)*
  - [~] **Giai đoạn 6C (Hiện tại):** **Dạ Yến** (áo vàng nghệ, kính phi công, 2 móc từ tính đu nhà) + chuỗi 5 nhiệm vụ & Trùm **Ưng Cơ Giới Hư Không** *(Đã deploy lên Vercel, chờ người dùng chơi thử trước khi làm Hỏa Linh)*
  - [ ] **Giai đoạn 6D:** **Hỏa Linh** + chuỗi 5 nhiệm vụ & Trùm
  - [ ] **Giai đoạn 6E:** **Trận Cuối** (Mặc Quân 3 giai đoạn, đổi 4 anh hùng trong trận)
- [ ] **Giai đoạn 7:** Tối ưu sâu cho iPhone X, sửa lỗi, PWA màn hình chính, âm thanh hoàn chỉnh, hướng dẫn người chơi mới

---

## Nhật ký chi tiết Giai đoạn 6C (Dạ Yến)

### Việc đã làm
1. **Nhân vật Dạ Yến (`src/player/hero-avatar.ts`, `src/data/heroes.json`, `src/data/skills.json`):**
   - Tạo hình cô thợ sửa cáp treo: áo bảo hộ vàng nghệ, kính phi công trên trán, hai móc từ tính đeo hai bên hông & cổ tay.
   - **Phóng móc đu nhà (`findBestGrappleAnchor` + `CITY_GRAPPLE_ANCHORS`):** Tự ngắm hỗ trợ các điểm neo sáng vàng trên mái 18 tòa nhà; khi nhảy lên không bấm nút **Móc Đu** sẽ phóng dây cáp từ tính đu vọt theo đà qua lại giữa các tòa nhà.
   - **4 kỹ năng riêng:** **Móc Giật** (kéo quái hoặc kéo mình tới Trùm), **Đá Xoay** (quét 360°), **Bẫy Cáp** (giữ chân làm chậm 70% & rút máu), và Tuyệt chiêu **Mạng Cáp Treo** (phóng cáp khóa chặt & kích nổ).
2. **Chuỗi 5 nhiệm vụ & Trùm riêng (`src/data/story-quests.json`, `src/data/enemies.json`):**
   - NV 1: *Đường Dây Đứt Đoạn* (Giải đố) → NV 2: *Bắt Kẻ Phá Hoại* (Rượt đuổi) → NV 3: *Tín Hiệu Giữa Bão* (Hộ tống) → NV 4: *Vòng Vây Cồn Cát* (Phòng thủ) → NV 5: *Kẻ Săn Trên Không* (Trùm **Ưng Cơ Giới Hư Không** 2 giai đoạn).
3. **Kiểm thử (`tests/stage6c.test.ts`):** Tổng cộng **29/29 bài test** đạt.

### Phân biệt Đã kiểm tra vs Chưa kiểm tra
- **Đã kiểm tra (trên máy phát triển & trình duyệt máy tính mở link Vercel thật):**
  - `npm run test`: 29/29 bài test đạt.
  - `npm run build`: 0 lỗi TypeScript strict.
  - Mở `https://khe-nut-zeta.vercel.app/`: đổi sang Dạ Yến tại Căn Cứ, thử phóng móc đu lên tòa nhà, dùng Móc Giật/Đá Xoay/Bẫy Cáp/Mạng Cáp Treo và đánh Trùm Ưng Cơ Giới Hư Không, 0 lỗi console.
- **Chưa kiểm tra (cần người dùng thử trên iPhone thật):**
  - Cảm giác **nhảy + bấm Móc Đu** để đu qua lại giữa các tòa nhà bằng hai ngón tay trên iPhone.
  - Đo **FPS trên iPhone X** (mức Đồ họa Thấp) khi tung tuyệt chiêu **Mạng Cáp Treo** vào đám quái.
