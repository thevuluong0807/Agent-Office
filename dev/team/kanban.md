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

## Vòng 1.1 (phản hồi người dùng: nhanh hơn, quỹ đạo đa dạng, mascot liền khối và to hơn, dashboard gọn theo ảnh mẫu)
### Phản tư
- Khớp: chuyến nhanh hơn, đo trên cùng máy và cùng kịch bản: 1.0 mất 3,4 s; 1.1 mất 2,0–2,6 s tuỳ phong cách. Có 5 phong cách nhảy. Mascot mới là blob bóng liền một khối, đứng gọn trong phía phải thẻ. Đã có sidebar agent, thanh KPI và thẻ gọn.
- Lệch rồi đã sửa: chú giải "Đang làm" bị xuống nhiều dòng ở 700 px, giờ cắt bằng mask; phải dùng port CDP cố định khi chạy song song.

### Handoff 1.1
**File đã sửa:** viết lại `src/60-kanban.js`, `src/60-kanban.css`, `src/60-kanban.html`. Harness `dev/out/kanban-b.js` thêm tool/toolInput cho agent đang làm và hàm `kbAgent(i, state, tool, input)`.

**Không đổi:** trường config (`ui.view`, `ui.kanbanFilter`), hợp đồng `kb_init` / `kb_active`. Hook test mới: `kb_dbg.style` ép một phong cách nhảy.

**Chuyển động**
- Một chuyến có 3 chặng: xuống thẻ, chở thẻ, về sidebar.
- Mỗi chặng chọn một phong cách theo tính cách agent (bảng trọng số `kb_STYLE_W`) cùng PRNG mulberry32 gieo theo chuyến (id thẻ + trạng thái đích):
  - `calm` (từ tốn): 1–2 cung chậm rãi.
  - `rush` (vội vã): 2–6 bước nhảy nhỏ, nghiêng người về trước.
  - `chill`: cung cao lơ lửng, 60% có xoay 360° (không xoay khi đang chở thẻ).
  - `brake` (phanh): cung thấp, giảm tốc gắt, ngả người ra sau, có vệt bụi.
  - `slide` (trượt): đáp hụt rồi trượt tới đích, vệt bụi liên tục.
- Mỗi bước nhảy random độ cao, vị trí đỉnh cung và độ phồng sang ngang.
- Hệ số chung `kb_TEMPO` = 1,45.
- Vẫn giữ nén/dãn, nén khi chạm đất, và rung thạch (skewX trễ theo vận tốc) làm chuyển động theo đà.
- Thẻ được chở nghiêng 8–12° và nhấc lên có bóng; nhiều thẻ thì xếp chồng và trễ dần.

**Mascot**
- Kích thước:
  - 6 silhouette: ghost, cat, bun, drop, mochi, bean. Tai là một phần của chính đường viền thân.
  - Thân tô radial gradient, có highlight phản chiếu, bóng mờ dưới đáy và bóng tiếp xúc trên nền.
  - Phụ kiện:
    - kính râm, kính tròn: nằm trên mặt;
    - cap, beanie: tô thẳng lên đầu qua clipPath của thân, nên không thể tách rời.
- Vị trí:
  - Ở sidebar mascot cỡ 46 px.
  - Trên thẻ, mascot phóng to theo chiều cao thẻ trừ padding (`kb_cardW`, tối đa 128 px) và đứng ở góc dưới bên phải thẻ (`kb_spot`).
  - Cỡ chuyển mượt trong lúc nhảy.
- Tư thế làm việc là một đồ vật ôm sát vào thân, chọn theo tool đang chạy trước, rồi mới theo loại thẻ:
  - laptop: code, chat;
  - kính lúp: Read, Grep, Web;
  - cờ lê: fix;
  - bình thí nghiệm: test;
  - giấy và bút: docs;
  - cọ: ui;
  - thùng: ops.

**Dashboard**
- Sidebar agent gồm: avatar blob, tên, loại CLI, rồi dòng "AO-x · Đang đọc …" lấy từ `tool`/`toolInput`. Bấm agent để lọc bảng theo CLI.
- Thanh trên:
  - tiêu đề và mô tả một dòng;
  - đồng hồ "x / y agent đang làm";
  - 5 KPI: yêu cầu chờ, đang xử lý, xong hôm nay, bug đã sửa hôm nay, thời gian trung bình mỗi việc;
  - thanh "Đang làm" chia theo loại việc.
- Tiêu đề cột gồm icon, tên và số đếm:
  - "Yêu cầu chờ xử lý": To-do · xếp hàng chờ agent nhận việc;
  - "Agent đang làm": In-progress · code, sửa lỗi, phân tích…;
  - "Đã xong": Done · giữ toàn bộ lịch sử.
- Thẻ gọn: vòng trạng thái + mã, tiêu đề 1 dòng, 1 dòng mô tả việc đang làm, thanh tiến độ (thẻ đang làm), cột ưu tiên + chấm màu loại việc, avatar nhỏ. Workspace và thời gian chi tiết chỉ hiện khi mở thẻ hoặc trong tooltip.

**Kiểm tra**
- `node build.mjs`, `node worker.test.mjs` → ok.
- 60 fps (median và p95 đều 16,7 ms). Sau 4 thay đổi đồng thời không còn sót gì: 0 trips, 0 busy, 0 holds, 0 clones. Với reduced-motion thì thẻ chuyển ngay.
- Ảnh trong `dev/out/`:
  - `kanban-v11-v11-dark.png`: bảng tối, đầy đủ.
  - `kanban-v11c-light.png`: bảng sáng, 2x.
  - `kanban-v11c-zoom.png`: mascot ở sidebar và trên thẻ, 2x.
  - `kanban-v11n-narrow.png`: 700 px.
  - `kanban-st-{calm,rush,chill,brake,slide}-sheet.png`: 10 khung giữa chuyến cho mỗi phong cách, chạy tốc độ 0,4.
  - `kanban-st-slide-crop.png`, `kanban-st-chill-crop.png`, `kanban-st-rush-crop.png`: ảnh cắt cận cảnh.
  - Ảnh của vòng 1.0 (`kanban-s1-*`) giữ lại để so sánh.
- Lệnh chạy lại:
  - Từng phong cách: `node --experimental-websocket dev/out/kanban-frames.mjs dev/out/kanban-b.html dev/out/kanban-st-<style> dev/out/kanban-st-<style>.json 1280,760 <port>`.
  - Đo thời gian: `kanban-v11b.json`.

**Vấn đề còn mở**
- Thanh tiến độ chỉ ước lượng theo thời gian đã trôi (dữ liệu không có ETA).
- Dòng "đang làm" lấy theo tool của agent, nên mọi thẻ đang làm của cùng agent hiện cùng một dòng.
- `#bar` của Design vẫn là kính tối.

## Vòng 1.2 — split burst (tách 1 yêu cầu thành N thẻ song song)

**Phản tư:** khớp — đủ 5 pha (gom, căng, đứt, mảnh thành thẻ, cưỡi thẻ), lò xo thật cho từng phần tử, chỉ transform/opacity, giảm chuyển động thì chỉ cross-fade. Lệch — glow đường nứt dùng box-shadow bị scale gây khựng 130 ms một khung. Sửa — đổi sang gradient, khung tối đa còn 50–67 ms.

**Nhận diện:** sub task có `sub: true` và `from`, cùng `from`, `created` cách nhau ≤ 4 s, xuất hiện sau lần tải đầu, ≥ 2 thẻ → 1 job `burst` trong hàng đợi của agent gốc (`kb_splits`). Sub thẻ bị ẩn (`kb_hide`) tới lúc đứt. Không tạo job (sub chỉ pop-in/cross-fade như thẻ mới) khi:
- view tắt;
- reduced motion;
- thẻ cha không hiển thị hoặc đang được chở.

**Hoạt cảnh (`kb_burst`):**
1. **Gom:** agent nhảy lên thẻ yêu cầu rồi lên mép trên đứng chỉ huy. Mỗi sub thẻ có 1 mascot phụ (cùng dáng, màu lệch sáng/tối `kb_tint`) bật ra khỏi agent, nhảy tới mép thẻ, mỗi con một hướng kéo (`kb_pull`).
2. **Căng (0,52 s, ease-in u²):** thẻ cắt thành N dải theo đường nứt răng cưa (clip-path tĩnh). Mỗi dải:
   - bị kéo về phía mascot của nó;
   - xoay, skew và giãn;
   - rung tần số tăng dần (36 → 146 rad/s), biên độ tăng.
   
   Đường nứt sáng dần. Mascot ngả người, ngồi thấp gồng. Thẻ trên và dưới bị hút vào 6 px.
3. **Đứt:**
   - hit-stop 50 ms (`kb_stop` đóng băng mascot và lò xo FLIP);
   - đường nứt loé sáng, vòng chớp;
   - 6 mảnh vụn mỗi đường nứt, bay theo quỹ đạo trọng lực thật kèm xoay;
   - thẻ lân cận bị sóng đẩy rồi rung tắt dần (k230 c8.5);
   - mascot phụ giật lùi rồi ngẫu nhiên ngã ngồi phịch hoặc trượt có vệt;
   - agent bị hất lên, xoay một vòng.
4. **Mảnh thành thẻ:** mỗi dải văng ra (vận tốc theo hướng kéo) rồi cross-fade 0,16 s thành bản sao sub thẻ. Lò xo under-damped (vị trí k140 c12, xoay k170 c9, scale k300 c9.5, rung dẻo) đưa nó về ô của mình (ô hiện viền đứt tới khi đáp). Thẻ yêu cầu hiện lại (nảy scale) thành thẻ cha "N việc song song · x/N xong" có thanh tiến độ x/N.
5. **Cưỡi thẻ:** mỗi mascot phụ nhảy lên bên phải sub thẻ của mình, cầm đồ nghề theo loại việc trong 1 s, rồi nhảy về chui vào agent. Agent về sidebar.

**Thẻ cha / nhóm:**
- `kb_groups` tính cả `from` như `parentKey`: vạch màu nhóm và huy hiệu `🔗n` chung.
- `kb_splitInfo` → dòng trạng thái và tiến độ thẻ cha.
- Sub thẻ chưa đứt không được tính.

**Fixture:**
- AO-14 (doing, t5:l5 "Làm lại trang cài đặt");
- AO-15..18: `sub`, `from: "AO-14"`, cùng `created`; loại fix, ui, ui, test.

**Harness:** `dev/out/kanban-b.js` có thêm `kbSplit(key, [[title, kind], …])`.

**Đổi mã ngoài burst (nhỏ):**
- `kb_diff` vẫn bơm hàng đợi khi không có thẻ đổi cột.
- Lò xo FLIP nhận `k/c` riêng.
- `kb_fx` có tham số easing.
- `kb_flyerL(L)` để tạo flyer với look tuỳ ý.

**Kiểm tra:**
```
node build.mjs && node worker.test.mjs        # ok
NO3D=1 node dev/shot.mjs kanban-b dev/kanban.office.json 1280 760 2500
cd dev/out && node --experimental-websocket kanban-frames.mjs kanban-b.html kanban-burst kanban-burst.json 1280,760 9415     # khung g00..g51, slow-mo 0.25
node --experimental-websocket kanban-frames.mjs kanban-b.html kanban-burst-fps kanban-burst-fps4.json 1280,760 9412          # fps tốc độ thật
MEDIA='[{"name":"prefers-reduced-motion","value":"reduce"}]' node --experimental-websocket kanban-frames.mjs kanban-b.html kanban-burst-rm kanban-burst-fps.json 1280,760 9398
```

**Kết quả:**
- Frame sheet: `dev/out/kanban-burst-sheet.png` (16 khung: gom g00–g07, căng g07–g09, đứt g09–g10, mảnh → thẻ g10–g13, cưỡi thẻ g13–g23, về g27). Ảnh cưỡi thẻ: `dev/out/kanban-burst-ride.png`.
- Tốc độ thật: median 16,7 ms, p95 16,8 ms, max 50–67 ms. Kết thúc: 0 run, 0 busy, 0 hold, 0 clone, 0 flyer, 0 hide, không lỗi.
- Reduced motion: 0 run, các thẻ cross-fade, max 16,8 ms.
- Hồi quy s11: 0 trips, 0 holds, 0 clones.

**Còn mở:**
- Khung 50–67 ms lúc mascot phụ đáp hoặc biến mất mới đo trên Chrome headless (raster phần mềm), chưa đo trên máy thật.
- Sub task của agent con không có trong `live.agents` nên dòng hoạt động lấy theo agent gốc.
