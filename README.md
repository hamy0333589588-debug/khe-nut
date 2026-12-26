# KHE NỨT

Game hành động siêu anh hùng 3D thế giới mở góc nhìn thứ ba trên trình duyệt, thiết kế nguyên bản và tối ưu chuyên biệt cho **Safari trên iPhone (từ iPhone X, iOS 16+ trở lên, chơi ngang, hỗ trợ PWA)**.

## Trạng thái hiện tại
- **Giai đoạn 0:** Hoàn tất tài liệu thiết kế (`DESIGN.md`), kế hoạch và đánh giá rủi ro.
- **Giai đoạn 1 (Hiện tại):** Trang kiểm tra kết nối Vercel & tương thích Safari iPhone (nhắc xoay ngang, vùng an toàn tai thỏ/thanh Home, kiểm tra WebGL2, WebAssembly, đa chạm và tạm dừng khi ẩn ứng dụng).

## Cấu trúc thư mục (chuẩn bị cho toàn dự án)
- `src/core/` — Thiết bị, vòng lặp game, đồ họa WebGL2, vật lý Rapier, chất lượng đồ họa.
- `src/player/` — Điều khiển nhân vật, camera góc nhìn thứ 3, cơ chế di chuyển riêng*(từ GĐ 2–4)*.
- `src/combat/` — Combo, kỹ năng, hồi chiêu, khóa mục tiêu, sát thương*(từ GĐ 3)*.
- `src/enemies/` — 5 loại quái và trùm nhiều giai đoạn*(từ GĐ 3–6)*.
- `src/world/` — Chia ô (chunk streaming), 5 vùng địa hình, ngày/đêm*(từ GĐ 2–5)*.
- `src/quests/` — Nhiệm vụ, kinh nghiệm, nâng cấp*(từ GĐ 3–6)*.
- `src/ui/` — Giao diện cảm ứng ngang, joystick, bản đồ, bảng debug*(từ GĐ 1–7)*.
- `src/save/` — Tự động lưu và xuất/nhập file lưu `.json`*(từ GĐ 3)*.
- `src/data/` — Dữ liệu JSON của anh hùng, kỹ năng, quái, nhiệm vụ*(từ GĐ 3)*.
- `tests/` — Kiểm thử tự động bằng Vitest.

## Lệnh phát triển & kiểm thử
```bash
npm install
npm run test
npm run build
```

Xem thêm chi tiết tại [DESIGN.md](./DESIGN.md), [PROGRESS.md](./PROGRESS.md) và [CREDITS.md](./CREDITS.md).
