# TÀI LIỆU THIẾT KẾ & KẾ HOẠCH DỰ ÁN: "KHE NỨT" (GIAI ĐOẠN 0)

## 1. Tổng quan trò chơi
- **Tên game:** **Khe Nứt** (100% nguyên bản về nhân vật, tạo hình, biểu tượng, âm nhạc và cốt truyện).
- **Thể loại:** Hành động nhập vai siêu anh hùng 3D thế giới mở, góc nhìn thứ ba (Third-person Action RPG).
- **Phong cách hình ảnh:** Stylized Low-Poly, mảng màu rõ nét, độ tương phản cao để nhìn rõ trên màn hình iPhone ngoài trời, tối ưu cho chip di động.
- **Thiết bị mục tiêu số 1:** **iPhone X trở lên (iOS 16+)**, chơi trên **Safari xoay ngang** và cài ra màn hình chính (**PWA**). Máy tính (WASD + chuột) là nền tảng phụ để hỗ trợ thử nghiệm. Không phát triển riêng cho Android.
- **Mô hình phát hành:** Web tĩnh chạy 100% trên trình duyệt, không máy chủ, không quảng cáo, không mua bán trong game. Triển khai miễn phí trên **Vercel (gói Hobby)** nối trực tiếp với **GitHub**.

---

## 2. Cốt truyện & Thế giới mở (5 vùng chia ô / Chunk)

### 2.1. Cốt truyện chính
Một hiện tượng dị thường mang tên **Khe Nứt** bất ngờ xé toạc không gian tại 5 vùng đất, mở đường cho quái vật dị giới tràn ra hút cạn năng lượng sự sống. Từ **Trạm Căn Cứ Trung Tâm**, bốn siêu anh hùng với xuất thân khác nhau lên đường phong ấn các Khe Nứt ở từng vùng. Qua 4 chuỗi nhiệm vụ riêng, họ phát hiện kẻ giật dây là **Mặc Quân (Kiến Trúc Sư Hư Không)** — kẻ cố tình kích hoạt mạng lưới Khe Nứt để hợp nhất lõi năng lượng địa mạch. Cuối cùng, cả 4 anh hùng hợp sức trong trận chiến quyết định tại tâm chấn Khe Nứt Đại Vực.

### 2.2. Hệ thống bản đồ liền mạch (Chunk Streaming)
- Thế giới liền mạch được chia thành lưới các ô vuông (**Chunk** kích thước `64m × 64m`).
- **Cơ chế tải/giải phóng cho iPhone X:**
  - Vòng gần (`3×3` ô quanh người chơi): Hiển thị đầy đủ mô hình, vật lý Rapier, quái và sự kiện.
  - Vòng trung gian: Chỉ giữ mô hình địa hình đơn giản (**LOD thấp**), tắt vật lý chi tiết.
  - Vòng xa: Hủy hoàn toàn khỏi bộ nhớ GPU/RAM (`geometry.dispose()`, xóa collider Rapier) để ngăn Safari iOS tràn bộ nhớ.
- **Tính năng thế giới:** Chu kỳ Ngày/Đêm, Bản đồ nhỏ (Minimap), Bản đồ lớn toàn cảnh, Điểm dịch chuyển nhanh (Fast Travel) và Căn cứ đổi anh hùng.

### 2.3. Chi tiết 5 vùng địa hình
| Vùng | Đặc trưng môi trường | 3 Địa danh chính | Quái đặc trưng & Sự kiện ngẫu nhiên |
| :--- | :--- | :--- | :--- |
| **1. Thành phố (Tân Cảng)** | Nhà cao tầng, đường phố, mái nhà & trụ cáp để leo/đu | Quảng Trường Đồng Hồ, Ga Cáp Treo Cũ, Tháp Viễn Thông | Quái xung kích & bay tuần tra; sự kiện giải cứu dân khỏi khe nứt trên phố |
| **2. Rừng (Rừng Ngọc Bích)** | Cây dày (`InstancedMesh`), suối sáng, đền cổ | Đền Rễ Cây, Thác Đom Đóm, Bàn Thờ Cổ | Quái cận chiến tốc độ & bắn gai; sự kiện bảo vệ linh thạch |
| **3. Núi tuyết (Đỉnh Băng Phong)** | Vách đá dựng, hang băng, gió lạnh đẩy nhẹ | Hang Tinh Thể, Cầu Treo Đứt, Đài Quan Sát Tuyết | Quái khiên băng & tinh anh khổng lồ; sự kiện giữ ấm trạm phát tín hiệu |
| **4. Sa mạc (Hoang Mạc Đỏ)** | Cồn cát, di tích chìm, bão cát giảm tầm nhìn | Kim Tự Tháp Chìm, Ốc Đảo Xương Rồng, Đấu Trường Cát | Quái độn cát & bắn xa; sự kiện rượt đuổi quái cướp lõi năng lượng |
| **5. Bờ biển (Vịnh Hải Đăng)** | Cảng tàu, hải đăng cao, cụm đảo nhỏ | Hải Đăng Mũi Gió (Căn cứ), Cảng Container, Đảo Rạn San Hô | Quái bay & pháo kích từ biển; sự kiện phòng thủ bến cảng |

*(Mỗi vùng đều có bộ vật phẩm ẩn riêng để thu thập nâng cấp sức mạnh).*

---

## 3. Bốn Siêu Anh Hùng Nguyên Bản

Mỗi anh hùng có: **Đánh thường combo 3 đòn + 3 Skill + 1 Tuyệt chiêu + 1 Kiểu di chuyển riêng + Cây nâng cấp 3 nhánh + Chuỗi 5 nhiệm vụ riêng + 1 Trùm riêng (2+ giai đoạn)**.

1. **Lôi Vũ** *(Hệ Điện — Tốc độ)*
   - Tạo hình: Áo khoác khí động học xanh lam điện, giáp vai phát tia hồ quang trắng bạc.
   - Combo 3 đòn: Chém chớp nhanh → Đạp sét xoay → Phóng luồng điện ngắn.
   - 3 Skill: **Tia Chớp Lướt** (lao xuyên gây sát thương), **Xích Sét** (giật lan nhiều mục tiêu), **Lưới Điện** (làm chậm và rút máu vùng).
   - Tuyệt chiêu: **Bão Sét** (triệu hồi trường sấm sét giáng liên hoàn quanh thân).
   - Di chuyển riêng: **Lướt trên không** (Air Dash vượt hố và khoảng không giữa các mái nhà).

2. **Thạch Giáp** *(Hệ Đất đá — Đỡ đòn)*
   - Tạo hình: Hộ pháp khoác giáp đá bazan xám đen với mạch khoáng thạch vàng hổ phách.
   - Combo 3 đòn: Đấm thẳng hạng nặng → Quét găng đá → Dậm nứt đất.
   - 3 Skill: **Cú Đấm Địa Chấn** (sóng xung kích đẩy lùi, phá khiên nhanh), **Tường Đá** (dựng vách chắn đạn & gom quái), **Giáp Nham** (tạo khiên máu ảo & giảm sát thương).
   - Tuyệt chiêu: **Núi Lở** (nhảy dậm cực mạnh triệu hồi cột đá hất tung diện rộng).
   - Di chuyển riêng: **Nhảy siêu cao** (tụ lực bật vọt thẳng lên mái nhà/vách đá).

3. **Dạ Yến** *(Hệ Cơ động — Kỹ thuật)*
   - Tạo hình: Cô thợ sửa cáp treo khu phố cũ, áo bảo hộ vàng nghệ, kính phi công trên trán, hai bên hông đeo bộ phóng móc từ tính đôi.
   - Combo 3 đòn: Quất móc trái → Quất móc phải → Tung cước xoay tầm gần.
   - 3 Skill: **Móc Giật** (kéo quái nhỏ về phía mình hoặc tự kéo mình tới quái lớn/khiên), **Đá Xoay** (xoay vòng cáp từ tính quét 360 độ), **Bẫy Cáp** (căng dây điện từ trói chân quái trong vùng).
   - Tuyệt chiêu: **Mạng Cáp Treo** (phóng hàng loạt dây cáp khóa chặt khu vực rồi kích nổ xung từ).
   - Di chuyển riêng: **Phóng móc & đu giữa các tòa nhà** (bám vào điểm neo mái nhà/vách đá để đu lấy đà).

4. **Hỏa Linh** *(Hệ Lửa — Đánh xa)*
   - Tạo hình: Chiến binh khoác khăn choàng nhiệt đỏ cam, lõi năng lượng ngực rực sáng cùng giày đẩy nhiệt.
   - Combo 3 đòn: Bắn 3 đợt đạn lửa tầm xa (đòn 3 nổ lan nhẹ).
   - 3 Skill: **Cầu Lửa** (cầu nhiệt nổ diện rộng), **Vòng Lửa** (vòng nhiệt đẩy lùi quái áp sát), **Vệt Cháy** (lướt lùi để lại thảm lửa đốt cháy mặt đất).
   - Tuyệt chiêu: **Mưa Sao Lửa** (gọi mưa thiên thạch lửa rơi xuống vùng mục tiêu).
   - Di chuyển riêng: **Phản lực lửa** (bay lướt tầm trung trên không trung nhờ luồng đẩy nhiệt).

---

## 4. Chiến đấu, Quái, Nhiệm vụ & Tiến trình
- **Chiến đấu:** Né đòn (có thời gian bất tử ngắn), Khóa mục tiêu (Target Lock), Hồi chiêu, Thanh máu, Thanh năng lượng, Số sát thương nổi. Mỗi đòn có animation, hạt hiệu ứng, âm thanh, khựng hình nhẹ (hit-stop) và rung camera (có tùy chọn tắt). 3 mức độ khó (Dễ / Thường / Khó).
- **Quái & Trùm:** 5 nhóm quái (Cận chiến, Bắn xa, Bay, Khiên, Tinh anh). Trùm có ít nhất 2 giai đoạn chiến đấu và hiện **vùng cảnh báo đỏ rõ ràng** trước khi ra đòn mạnh.
- **Nhiệm vụ:** Đủ 3 chế độ (Khám phá tự do, Cốt truyện, Nhiệm vụ phụ) và 7 loại nhiệm vụ (Tiêu diệt, Giải cứu, Hộ tống, Phòng thủ, Rượt đuổi, Giải đố, Trùm).
- **Tiến trình & Lưu trữ:** Điểm kinh nghiệm (EXP), Cấp độ, Vật phẩm nâng cấp. Tự động lưu trên máy + hỗ trợ **Xuất file lưu (`.json`)** và **Nhập file lưu (`.json`)** trực tiếp trên Safari iPhone để không bao giờ mất dữ liệu.

---

## 5. Đánh giá Thư viện & Công nghệ (Kiểm tra thực tế tháng 12/2026)

Nguyên tắc: **Khóa cứng phiên bản (`exact version`), chỉ cài khi thật sự cần để bảo vệ RAM và tốc độ tải trên iPhone X.**

| Thư viện / Công cụ | Phiên bản & Giấy phép | Mức bảo trì & Tương thích iOS | Quyết định sử dụng |
| :--- | :--- | :--- | :--- |
| **`three`** (`mrdoob/three.js`) | `0.188.0` — **MIT** | Bảo trì rất tích cực (12/2026). Tương thích tốt WebGL2 trên Safari iOS 16+. | **DÙNG NGAY (GĐ 2)** — Lõi đồ họa 3D. |
| **`@dimforge/rapier3d-compat`** (`dimforge/rapier.js`) | `0.21.0` — **Apache-2.0** | Bảo trì tốt (09/2026). Bản `-compat` nhúng sẵn WASM, tránh lỗi tải `.wasm` trên Safari iOS. | **DÙNG NGAY (GĐ 2)** — Vật lý thế giới & `KinematicCharacterController` cho nhân vật. |
| **`three-player-controller`** (`hh-hang/...`) | `0.6.3` — **MIT** | Bảo trì tốt (10/2026), nhưng dùng va chạm `three-mesh-bvh` riêng thay vì Rapier. | **KHÔNG CÀI** — Tránh chạy 2 hệ va chạm song song gây tốn gấp đôi RAM trên iPhone X; tự viết bộ điều khiển trên Rapier để hỗ trợ đu dây, bay, lướt. |
| **`three-mesh-bvh`** (`gkjohnson/...`) | `0.10.1` — **MIT** | Bảo trì rất tốt (12/2026). Tăng tốc raycast trên lưới phức tạp. | **TRÌ HOÃN** — Rapier đã có sẵn raycast cho camera và móc dây; chỉ thêm nếu GĐ 4–5 thật sự cần. |
| **`three.quarks`** (`Alchemist0823/...`) | `0.18.0` — **MIT** | Bảo trì tốt (11/2026), hỗ trợ `three >= 0.182.0`, có `BatchedRenderer` gom draw call. | **TÙY CHỌN Ở GĐ 3–4** — Ưu tiên pool hạt bằng `InstancedMesh` siêu nhẹ trước; chỉ thêm nếu cần hiệu ứng phức tạp mà vẫn giữ >= 30 FPS trên iPhone X. |
| **`recast-navigation-js`** (`isaac-mason/...`) | `0.44.0` — **MIT / Zlib** | Bảo trì tốt (10/2026), nhưng chạy thêm 1 máy ảo WASM thứ hai dễ ngốn RAM Safari iOS. | **KHÔNG CÀI Ở GĐ ĐẦU** — Dùng AI steering + Rapier raycast nhẹ máy; chỉ nạp NavMesh tĩnh nếu GĐ 5 thật sự cần. |
| **`yuka`** (`Mugen87/yuka`) | `0.7.8` — **MIT** | **Ngừng ra bản mới từ 09/2022** (> 4 năm), thiếu kiểu TypeScript strict đầy đủ. | **KHÔNG CÀI** — Tự viết máy trạng thái (FSM) cho quái/trùm bằng TypeScript strict gọn và dễ viết test hơn. |
| **`@gltf-transform/cli`** (`donmccurdy/...`) | `4.5.1` — **MIT** | Bảo trì tốt (09/2026). Nén Meshopt & KTX2. | **DÙNG Ở DEV/BUILD** — Chỉ chạy lúc nén asset, không đóng gói vào game nên tốn 0 KB của người chơi. |

*Đề xuất công cụ hỗ trợ build/test (miễn phí, giấy phép MIT, chỉ nằm ở `devDependencies`):*
- **`vitest`**: Chạy kiểm thử tự động cho sát thương, hồi chiêu, nhiệm vụ, lưu game (theo mục 12 & 14).
- **`vite-plugin-pwa`** (hoặc Service Worker + Manifest tự viết gọn): Hỗ trợ cài game ra màn hình chính iPhone (PWA).

---

## 6. Giao diện iPhone, Hiệu năng & Tổ chức mã nguồn

### 6.1. Điều khiển & Giao diện Safari iOS
- Bố cục ngang: Trái là Joystick ảo đa hướng; phải là vùng vuốt xoay camera và cụm nút Đánh, Né, Di chuyển đặc biệt, 3 Skill, Tuyệt chiêu, Khóa mục tiêu.
- Xử lý đa chạm theo `touch.identifier` để vừa chạy, vừa xoay camera, vừa tung chiêu không bị kẹt ngón.
- Kích thước mọi nút bấm `>= 44 px`, có mục **Tùy chỉnh nút** (kéo vị trí & chỉnh độ lớn, lưu vào cài đặt).
- Tôn trọng vùng an toàn (`safe-area-inset`) cho tai thỏ iPhone X, Dynamic Island và thanh Home. Chặn cuộn trang và phóng to ngoài ý muốn. Khi cầm dọc hiện màn hình nhắc xoay ngang.
- Âm thanh mở khóa sau cú chạm đầu tiên; không dùng tính năng rung phần cứng. Tự tạm dừng khi ẩn Safari và khôi phục khi mất ngữ cảnh WebGL (`webglcontextlost`).

### 6.2. Ngân sách hiệu năng cho iPhone X
- **FPS:** Mục tiêu 60 FPS, tối thiểu ổn định **>= 30 FPS trên iPhone X** (ở mức đồ họa Thấp).
- **Giới hạn cứng:** Draw call `< 150`, tam giác hiển thị `< 200.000`, `pixelRatio <= 1.5` (mức Thấp khóa `1.0`), dung lượng tải lần đầu `< 30 MB` (các vùng/asset sau tải dần).
- **3 mức đồ họa (Thấp / Trung / Cao)** + tự động hạ mức khi FPS thấp kéo dài + **Bảng Debug** bật/tắt trực tiếp trên màn hình hiện FPS, thời gian khung hình, draw call và số tam giác.

### 6.3. Tổ chức thư mục mã nguồn
```text
khe-nut/
├── public/                 # Icon PWA, manifest, asset nén tải dần (lazy load)
├── src/
│   ├── core/               # Vòng lặp game, Three.js renderer, Rapier world, âm thanh, chất lượng đồ họa, khôi phục WebGL
│   ├── player/             # Điều khiển nhân vật, camera góc nhìn thứ 3, đa chạm, 4 kiểu di chuyển riêng
│   ├── combat/             # Combo, kỹ năng, hồi chiêu, sát thương, khóa mục tiêu, hiệu ứng, hit-stop
│   ├── enemies/            # 5 loại quái, AI máy trạng thái, trùm nhiều giai đoạn & vòng báo đòn
│   ├── world/              # Chia ô (chunk streaming), 5 vùng địa hình, LOD, instancing, ngày/đêm, sự kiện
│   ├── quests/             # Hệ thống nhiệm vụ (7 loại), kinh nghiệm, cấp độ, cây nâng cấp
│   ├── ui/                 # HUD cảm ứng, joystick, minimap, bản đồ lớn, tùy chỉnh nút, bảng debug, nhắc xoay ngang
│   ├── save/               # Tự động lưu, xuất/nhập file JSON, kiểm tra phiên bản dữ liệu
│   └── data/               # File JSON: heroes.json, skills.json, enemies.json, quests.json, world.json
├── tests/                  # Unit test cho sát thương, hồi chiêu, nhiệm vụ, lưu game
├── CREDITS.md              # Nguồn và giấy phép thư viện, mô hình CC0, âm thanh
├── DESIGN.md               # Tài liệu thiết kế này
├── PROGRESS.md             # Nhật ký tiến độ qua từng phiên làm việc
└── README.md               # Hướng dẫn kiến trúc, chạy thử và triển khai
```

---

## 7. Kế hoạch thực hiện 8 Giai đoạn

- **Giai đoạn 0 (Hiện tại):** Hoàn thành tài liệu thiết kế, đánh giá thư viện, lập kế hoạch và bảng rủi ro. **Chờ người dùng duyệt.**
- **Giai đoạn 1:** Tạo khung dự án Vite + TypeScript (strict) trang thử nghiệm trống, hướng dẫn từng bước trên iPhone để kết nối GitHub + Vercel Hobby, xác nhận mở được link trên Safari iPhone.
- **Giai đoạn 2:** Dựng nhân vật thử nghiệm, vật lý Rapier, camera góc nhìn thứ 3, joystick + đa chạm, 1 khu phố mẫu, bảng debug FPS/draw call. Nhờ người dùng đo FPS thực tế trên iPhone X.
- **Giai đoạn 3:** Hoàn thiện anh hùng **Lôi Vũ**, hệ thống chiến đấu cốt lõi, 2 loại quái đầu tiên, 1 nhiệm vụ chơi được từ đầu đến cuối, hệ thống tự lưu + xuất/nhập file lưu + bộ test tự động.
- **Giai đoạn 4:** Thêm 3 anh hùng còn lại (**Thạch Giáp, Dạ Yến, Hỏa Linh**), cơ chế di chuyển đặc trưng (nhảy siêu cao, phóng móc đu nhà, phản lực lửa), cây nâng cấp và đổi anh hùng tại căn cứ.
- **Giai đoạn 5:** Mở rộng hệ thống chia ô (chunk streaming), lần lượt đưa vào đủ 5 vùng (Thành phố, Rừng, Núi tuyết, Sa mạc, Bờ biển), chu kỳ ngày/đêm, bản đồ nhỏ/lớn, dịch chuyển nhanh, địa danh, vật phẩm ẩn, sự kiện ngẫu nhiên và đủ 5 loại quái.
- **Giai đoạn 6:** Hoàn thiện toàn bộ chuỗi 5 nhiệm vụ + trùm riêng (2+ giai đoạn) cho từng anh hùng, nhiệm vụ phụ (đủ 7 loại) và trận chiến trùm cuối hợp sức.
- **Giai đoạn 7:** Tinh chỉnh hiệu năng cho iPhone X, sửa lỗi, hoàn thiện PWA thêm vào màn hình chính, âm thanh đầy đủ, màn hình hướng dẫn người chơi mới (tutorial) và đánh bóng trải nghiệm.

---

## 8. Rủi ro trên iPhone X & Biện pháp phòng tránh

1. **Rủi ro tràn RAM làm Safari tự tải lại trang ("A problem repeatedly occurred"):**
   - *Nguyên nhân:* iPhone X chỉ có 3 GB RAM tổng; Safari giới hạn bộ nhớ mỗi tab rất gắt cho WebGL + WASM.
   - *Giải pháp:* Chỉ dùng 1 thư viện WASM duy nhất (Rapier), khóa `pixelRatio <= 1.5` (mức Thấp là `1.0`), giải phóng triệt để (`dispose`) các chunk ở xa, nén texture KTX2 và giữ tải ban đầu `< 30 MB`.
2. **Rủi ro nóng máy, hạ xung chip A11 làm tụt FPS sau 5–10 phút chơi:**
   - *Giải pháp:* Tối đa hóa `InstancedMesh` để giữ draw call `< 150`, mức Thấp tắt bóng đổ động tốn kém (dùng bóng tròn dưới chân), tự động hạ bậc đồ họa khi FPS giảm dưới ngưỡng.
3. **Rủi ro thao tác cảm ứng trên Safari iOS (kẹt đa chạm, vuốt nhầm thanh Home làm văng ra ngoài, không có tiếng):**
   - *Giải pháp:* Quản lý từng ngón chạm độc lập qua `identifier`, chừa khoảng an toàn `safe-area-inset` tránh sát mép thanh Home, tự động lưu & tạm dừng ngay khi ẩn tab, chỉ khởi tạo âm thanh ngay trong sự kiện chạm đầu tiên của người chơi.
4. **Rủi ro người dùng chỉ có iPhone, không có máy tính để gõ lệnh Git/Vercel:**
   - *Giải pháp:* Mọi thao tác phía người dùng đều được hướng dẫn từng bước bấm trên giao diện web Safari iPhone (GitHub Mobile Web & Vercel Web). Nếu người dùng cấp quyền/kết nối repo hoặc tải gói mã nguồn lên GitHub theo hướng dẫn đơn giản trên iPhone, Vercel sẽ tự động build và xuất link chơi ngay mà không cần cài phần mềm gì trên máy tính.
5. **Rủi ro Chế độ Phong tỏa (Lockdown Mode) trên iOS 16+:**
   - *Nguyên nhân:* Nếu iPhone bật Lockdown Mode của Apple, Safari sẽ khóa hoàn toàn WebAssembly làm Rapier không chạy được.
   - *Giải pháp:* Bắt lỗi khởi tạo WASM ngay từ màn hình tải và hiện thông báo tiếng Việt rõ ràng hướng dẫn tắt Lockdown Mode cho trang game nếu gặp trường hợp này.
