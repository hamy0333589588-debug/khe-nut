# NGUỒN TÀI NGUYÊN & GIẤY PHÉP (CREDITS.md)

Tài liệu này ghi nhận đầy đủ nguồn gốc và giấy phép của mọi thư viện phần mềm, mô hình 3D, hình ảnh và âm thanh được sử dụng trong trò chơi **"Khe Nứt"**.

Toàn bộ nhân vật (**Lôi Vũ**, Thạch Giáp, Dạ Yến, Hỏa Linh, **Bác Tư**, **Kẻ Xung Kích Khe Nứt**, **Pháp Sư Hư Không**), tên gọi, cốt truyện, biểu tượng và giai điệu trong **"Khe Nứt"** là sáng tạo nguyên bản cho dự án này.

## 1. Thư viện mã nguồn mở (Đã khóa cứng phiên bản trong `package.json`)
- **Three.js** (`three@0.188.0`) — Tác giả: Ricardo Cabello (`mrdoob`) và cộng đồng đóng góp — Giấy phép: **MIT License** (https://github.com/mrdoob/three.js)
- **Rapier.js 3D Compat** (`@dimforge/rapier3d-compat@0.21.0`) — Tác giả: Dimforge — Giấy phép: **Apache License 2.0** (https://github.com/dimforge/rapier.js)
- **Vite** (`vite@8.4.6`), **TypeScript** (`typescript@5.9.3`, Apache-2.0), **Vitest** (`vitest@5.1.2`), **`@types/three@0.188.0`** — Công cụ biên dịch và kiểm thử phát triển (MIT / Apache-2.0).

## 2. Tài nguyên 3D & Giao diện (Tính đến Giai đoạn 3)
- **Lôi Vũ**, **2 loại quái**, **NPC Bác Tư**, **Khe Nứt** & **Khu phố Tân Cảng `200 × 200 m`**: Dựng 100% nguyên bản bằng hình học low-poly theo thuật toán (procedural geometry + `InstancedMesh` + Object Pooling) trực tiếp trong mã nguồn dự án.

## 3. Âm thanh & Nhạc nền (Tính đến Giai đoạn 3)
- **Hiệu ứng âm thanh chiến đấu (`src/core/audio.ts`):** Bộ tổng hợp âm thanh nguyên bản viết bằng Web Audio API (chỉ mở khóa sau cú chạm đầu tiên của người chơi), không sử dụng tệp âm thanh bên thứ ba.
