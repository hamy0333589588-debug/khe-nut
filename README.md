# KHE NỨT

Game hành động siêu anh hùng 3D thế giới mở góc nhìn thứ ba trên trình duyệt, thiết kế nguyên bản và tối ưu chuyên biệt cho **Safari trên iPhone (từ iPhone X, iOS 16+ trở lên, chơi ngang, hỗ trợ PWA)**.

- **Link chơi trực tiếp (Vercel Hobby):** https://khe-nut-zeta.vercel.app/
- **Kho mã nguồn GitHub:** https://github.com/hamy0333589588-debug/khe-nut

## Trạng thái hiện tại — Giai đoạn 3
- **Anh hùng Lôi Vũ (`src/player/hero-avatar.ts`, `src/core/stage3-engine.ts`):**
  - Đánh thường combo 3 đòn (*Chém Chớp → Đạp Sét Xoay → Xung Kích Hồ Quang*).
  - 3 Skill: **Tia Chớp Lướt**, **Xích Sét**, **Lưới Điện**; Tuyệt chiêu: **Bão Sét**.
  - Di chuyển riêng: **Lướt trên không** (khi đang nhảy), **Né** (có khung hình bất tử) và **Khóa mục tiêu**.
  - Thanh Máu, Năng lượng, Cấp độ/EXP và đếm ngược hồi chiêu trực tiếp trên từng nút bấm.
- **2 loại quái (`src/enemies/enemy-manager.ts`):** *Kẻ Xung Kích Khe Nứt* (cận chiến) và *Pháp Sư Hư Không* (bắn xa giữ khoảng cách, đạn né được), đều có vòng/tia đỏ báo trước đòn đánh, tối đa 8 con cùng lúc.
- **Nhiệm vụ "Khe Nứt Đầu Tiên" (`src/quests/first-rift-quest.ts`):** Nói chuyện với Bác Tư → Đến Quảng trường → Đánh 3 đợt quái (thua chơi lại từ đợt hiện tại) → Đóng Khe Nứt → Nhận thưởng.
- **Lưu game (`src/save/save-system.ts`):** Tự động lưu vào `localStorage` kèm xuất và nhập file `.json`.
- **Dữ liệu JSON (`src/data/`):** Toàn bộ chỉ số Lôi Vũ, skill, quái và nhiệm vụ nằm trong `heroes.json`, `skills.json`, `enemies.json`, `quests.json`.

## Lệnh phát triển & kiểm thử
```bash
npm install
npm run test
npm run build
```

Xem thêm chi tiết tại [DESIGN.md](./DESIGN.md), [PROGRESS.md](./PROGRESS.md) và [CREDITS.md](./CREDITS.md).
