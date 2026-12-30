# kanban — L2 (ghi chú làm việc + handoff), vòng 1.0

## Phản tư theo mốc
- M1 (view + dock + trip): khớp KANBAN.md (3 cột, thẻ Jira, dock mascot tất định, chuyến nhảy 5 bước, chỉ đọc live). Lệch: thẻ trong suốt 13% (color-mix tổng < 100%), hash FNV làm các id gần giống ra cùng dáng/mũ, mascot ngoài vùng cuộn dock bị kẹp vị trí. Sửa: color-mix 95%/5%, fmix32 riêng cho từng thuộc tính, kb_reveal cuộn dock/cột trước khi nhảy.
- M2 (tinh chỉnh + kiểm): khớp tiêu chí: 60 fps (median 16,7 ms, p95 16,7 ms trong lúc chạy chuyến), 1 513 task, 10 lần đẩy + sync mất 53 ms, reduced-motion thì nhảy thẳng tới trạng thái cuối, 3D bật/tắt qua lại bình thường. Lệch: tên mascot bị cắt khi có nhãn trạng thái. Sửa: trạng thái thành pill cạnh tên, đặc điểm cho 2 dòng.

## Handoff
**File đã sửa / tạo**
- `src/60-kanban.js`, `src/60-kanban.css`, `src/60-kanban.html` (mới).
- `dev/kanban.office.json`: thêm AO-11 (agent đã đóng `t11:l11`), AO-12 (subagent `t3:l3#sub1`, `sub: true`, parentKey AO-7), AO-13 (todo→done, outcome `cancel`).
- Công cụ kiểm: `dev/out/kanban-b.js` (harness: `kbMove(key, status[, outcome])`, `kbAdd(title, kind, agent)`, `kbPush()`; `#many` thêm 1 500 thẻ Done), `dev/out/kanban-frames.mjs` (CDP thời gian thực, chụp nhiều khung: `[[waitMs, js, suffix], …]`, env `DSF`, `MEDIA`), `dev/out/kanban-s*.json` (kịch bản).

**Trường config dùng (chỉ thêm, tuỳ chọn)**
- `config.ui.view`: `'office' | 'kanban'`, mặc định `'office'`.
- `config.ui.kanbanFilter`: mảng id agent gốc, hoặc `null` (= tất cả).
- Cả hai ghi qua `ft_markDirty()`, chỉ khi file không readOnly (nếu readOnly thì giữ trong bộ nhớ). Giá trị trong file chỉ áp dụng khi người dùng chưa bấm trong phiên.

**Hợp đồng cung cấp**
- `kb_init()`: dựng nút chuyển chế độ trên `#bar` (đặt sau `#name`).
- `kb_active()`: trả true khi đang ở Kanban.
- Khi `body.kb-on`: `#c`, `#c3d`, `.card`, `.panel` và các floatbar khác bị ẩn bằng `visibility` (giữ kích thước canvas). Trên `#bar` ẩn Thành viên, Sàn/Tường và `#tools`.
- Tên top-level đều có tiền tố `kb_`.
- `kb_dbg.speed` để test: 0 = đứng hình, 0,3 = quay chậm.

**Hành vi chính**
- Phát hiện thay đổi bằng cách so `office` mới với bản đã thấy trong vòng rAF; không móc vào `onDocument`. Lần tải đầu không chạy hiệu ứng.
- Mỗi thay đổi status tạo một chuyến. Các thẻ cùng (agent gốc, parentKey||key, từ, tới) gom thành một chuyến, mascot mang chồng thẻ.
- Chuyến được xếp hàng theo từng mascot, tối đa 2 chuyến chờ. Khi đầy, hoặc có hơn 8 thay đổi cùng lúc, hoặc view đang ẩn, hoặc reduced-motion: áp dụng ngay, thẻ trượt sang cột mới (FLIP) và loé viền.
- Subagent: mascot của agent cha (`parent` trong live.agents, hoặc phần trước `#` của id) thực hiện chuyến.
- Cột Done hiện 40 thẻ, có nút "Xem thêm 40" và `content-visibility: auto`.

**Cách kiểm tra**
```
node build.mjs && node worker.test.mjs                                   # ok
NO3D=1 node dev/shot.mjs kanban-b dev/kanban.office.json 1280 760 2500    # dựng dev/out/kanban-b.html (+ ảnh)
cd dev/out && node --experimental-websocket kanban-frames.mjs kanban-b.html kanban-s1 kanban-s1.json 1280,760   # khung chuyến todo→doing (tốc độ 0,35)
node --experimental-websocket kanban-frames.mjs kanban-b.html kanban-s2 kanban-s2.json 1280,760 9352             # chồng thẻ doing→done + sparkle
node --experimental-websocket kanban-frames.mjs kanban-b.html kanban-s11 kanban-s11.json 1280,760 9362           # 4 thay đổi → in "0 trips 0 busy holds=0 clones=0"
```
Ảnh trong `dev/out/` (không commit):
- `kanban-s10-dark.png`: tối, 1280.
- `kanban-s3-light.png`: sáng; vars `--orca-*` sáng được tiêm vào.
- `kanban-s4-narrow*.png`: 700 px, 1 513 thẻ.
- `kanban-s1-sheet.png`, `kanban-s1-crop.png`: nhảy xuống, cầm thẻ, kéo, ô hạ cánh nét đứt.
- `kanban-s2-sheet.png`: chồng thẻ AO-5 + AO-6 sang Done, sparkle.
- `kanban-s8-zoom.png`: dãn khi bay, nén khi chạm, thẻ nhấc nghiêng có bóng (2x).
- `kanban-s9-docks.png`: 12 mascot.
- `kanban-s10-sheet.png`: thẻ mới pop-in, chồng thẻ, thẻ mở chi tiết.
- `kanban-s5-sheet.png`: chuyển 3D ↔ Kanban khi bật WebGL.

**Vấn đề còn mở**
- Theme sáng được nhận ra bằng cách đọc `--bg` đã resolve, nên phụ thuộc Orca truyền `--orca-background`. `#bar` của Design vẫn là kính tối trên nền sáng.
- Mascot của agent bị lọc khỏi bảng không chạy chuyến (thẻ của nó đang ẩn). Thẻ Done nằm ngoài 40 thẻ đang hiện sẽ đổi trạng thái ngay, không có chuyến.
- Chưa có ô tìm kiếm hay sắp xếp khác ngoài thứ tự mặc định: To-do cũ trước, In-progress và Done mới trước. Vì không được yêu cầu.
