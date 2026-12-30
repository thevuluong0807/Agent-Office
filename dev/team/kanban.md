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

## Vòng 1.3: mascot ngồi làm trên thẻ In-progress

**Phản tư:**
- Khớp: mascot ở lại trên thẻ suốt thời gian thẻ ở In-progress; đủ 8 hoạt cảnh theo loại, lớp phủ !/? và ngáp; ghế sidebar hiện "đang làm"; hành trình To-do → ngồi làm → Done → về chạy đúng.
- Lệch: p95 thời gian khung là 33 ms khi có 16 mascot ngồi (đo trên Chrome headless, raster phần mềm).
- Sửa: tách mascot thành layer riêng. Chưa đạt 16,7 ms trên headless, xem mục "Còn mở".

**Mô hình:**
- Mỗi thẻ có một mascot phụ trách, `kb_mid(t)`:
  - sub task của subagent (`pane#subN`) có mascot phụ riêng, `kb_lookM` = màu lệch của CLI, trùng với mascot phụ trong burst;
  - mọi thẻ khác dùng mascot của CLI.
- Mỗi mascot ngồi trên thẻ In-progress đầu tiên của nó theo thứ tự hiển thị (`kb_seats`), trừ khi đang bay (`kb_out`).
- Các thẻ doing khác của cùng mascot có chip "cùng mascot", di chuột vào sẽ báo mascot đang ngồi ở thẻ nào.

**Ghế trên thẻ (`.kb-sit`):**
- Mascot là SVG nằm trong chính thẻ, nên cuộn và FLIP đi theo thẻ mà không cần JS mỗi khung.
- Kích thước và vị trí tính cùng công thức với `kb_spot()`: `w = (min(h, 112) - 30) × 1,08`. Nhờ vậy flyer đáp xuống và biến thành ghế ở đúng chỗ, trong cùng một khung.
- Tiêu đề, dòng hoạt động và thanh tiến độ chừa 62 px bên phải cho mascot.

**Hoạt cảnh theo loại** (chỉ CSS, chu kỳ 1,2–1,8 s, tốc độ và pha băm theo từng mascot qua `--d` / `--dl` nên không chạy đồng bộ):

| Loại | Hoạt cảnh |
|---|---|
| code | gõ phím, màn hình nháy, thỉnh thoảng bay `</>` |
| fix | vung cờ lê rồi gõ, thân nén lại lúc va, có tia `✦` |
| research | kính lúp quét qua lại, đầu nghiêng, mắt nhìn theo |
| ui | nét cọ để lại vệt màu mờ dần |
| test | lắc bình, bọt nổi lên |
| docs | bút viết nguệch ngoạc, thỉnh thoảng lật trang |
| ops | nâng thùng, thân gồng |
| chat | đung đưa, bong bóng "•••" |

- Tất cả đều có chớp mắt.
- Agent `blocked` hoặc `waiting`: mascot ngừng làm, hiện bóng "!" hoặc "?" nảy nhẹ.
- Thẻ chạy quá 10 phút: thỉnh thoảng vươn vai hoặc ngáp.

**Hành trình (`kb_trip`):**
- Mascot rời ghế (thẻ hoặc sidebar) bằng `kb_takeOff`. Mascot phụ chưa có ghế thì bật ra từ mascot CLI.
- Mascot nhặt thẻ và chở sang cột mới, rồi `kb_settle`:
  - nếu nó còn thẻ In-progress thì ngồi xuống thẻ đó;
  - nếu không, mascot CLI về sidebar, còn mascot phụ nhảy về và nhập lại vào mascot CLI.
- Hàng đợi tính theo từng mascot, nên mascot phụ và mascot CLI chạy song song.
- Ngưỡng "chuyển thẳng không hoạt cảnh" nâng từ 8 lên 16 thay đổi một lúc. Luồng bình thường (To-do ≥ 4 s → doing ≥ 3 s → done) luôn có hoạt cảnh. Mỗi mascot giữ tối đa 2 việc chờ.

**Burst:**
- Agent cất cánh từ ghế của nó.
- Mascot phụ ngồi luôn trên sub thẻ khi mảnh của chúng đáp xuống.
- Agent ngồi lại trên thẻ yêu cầu.

**Sidebar:**
- Khi mascot đang ngồi hoặc đang bay, ghế hiện viền đứt mờ và dòng "Đang làm AO-x" (hoặc "Đang chạy trên bảng").
- Bấm vào ghế: cuộn tới thẻ mascot đang ngồi và nháy sáng thẻ đó.
- Bấm phần chữ của dòng: vẫn là lọc theo CLI.

**Dừng khi khuất:**
- Dùng `content-visibility: auto` có sẵn trên thẻ: thẻ ngoài màn hình không được style hay paint, nên vòng lặp không chạy.
- Bảng bị `display: none` khi ẩn view.
- Không cần IntersectionObserver riêng.

**Kiểm tra** (chạy trong `dev/out` sau khi dựng `kanban-b.html` như ở vòng 1.2):
```
node build.mjs && node worker.test.mjs                                    # ok
node --experimental-websocket kanban-frames.mjs kanban-b.html kanban-v13k kanban-v13k.json 1280,1500 9422   # 8 loại + lớp phủ
node --experimental-websocket kanban-frames.mjs kanban-b.html kanban-v13t kanban-v13t.json 1280,760 9423    # trip To-do → ngồi → Done → về; sub → Done → nhập lại
node --experimental-websocket kanban-frames.mjs kanban-b.html kanban-v13fps kanban-v13fps.json 1280,1500 9424
```

**Ảnh:**
- `dev/out/kanban-v13-kinds.png`: 8 loại × 10 khung, mỗi khung cách 170 ms.
- `dev/out/kanban-v13-board.png`: cả bảng với 15 mascot ngồi, có "?" và "!".
- `dev/out/kanban-v13-seat.png`: fixture.
- `dev/out/kanban-v13-trip.png`: a00 nhặt ở To-do → a06 ngồi làm → b01 chở sang Done → b08 về sidebar; c02 mascot phụ chở sub sang Done rồi nhập lại.

**Kết quả trạng thái:**
- Sau khi ngồi: `seats` có t6:l6, ghế sidebar `kb-away`, dòng "Đang làm AO-101".
- Sau khi xong: ghế sidebar về "Rảnh"; mascot phụ của sub1 rời khỏi `kb_seats`.
- Cả hai lần đều: 0 run, 0 busy, 0 hold, 0 clone, 0 flyer.
- Hồi quy s11: 0 trips, 0 holds, 0 clones.

**Hiệu năng** (Chrome headless, raster phần mềm):

| Kịch bản | median | p95 |
|---|---|---|
| 16 mascot ngồi, cửa sổ 1280×1500 | 16,7 ms | 33,4 ms |
| Cùng kịch bản, tắt hoạt cảnh ghế | 16,7 ms | 16,8 ms |

- Không có khung dài (LoAF > 50 ms), nên luồng chính không bị chặn.
- Phần tốn là raster SVG. Từng nhóm hoạt cảnh tắt riêng đều không đổi kết quả, nên đây là tải cộng dồn.

**Còn mở:**
- Cần đo trên máy thật có GPU.
- Nếu vẫn thiếu: chuyển chuyển động thân sang transform của phần tử `.kb-m` (được composite), tách đồ nghề ra một SVG nhỏ riêng.

## Vòng 1.4 — hiệu năng (16 mascot ngồi)

**Phản tư:**
- khớp: chuyển động chỉ còn transform/opacity trên phần tử HTML (compositor); SVG tĩnh.
- lệch: máy đo bị tiến trình khác chiếm ~900–1300% CPU trong nửa sau phiên đo, nên p95 dao động.
- sửa: không có; số đo ghi kèm điều kiện.

**Đã làm:**
1. Ghế mascot trên thẻ, cấu trúc `.kb-sit > .kb-bd > [svg.kb-m tĩnh] + .kb-pp (SVG đồ nghề riêng)` + hạt `.kb-fx/.kb-dots/.kb-bub/.kb-glw`:
   - chuyển động thân chạy trên `.kb-bd`, đồ nghề trên `.kb-pp`;
   - không còn animation CSS nào trên node bên trong SVG;
   - mắt không chớp (chớp mắt cần animate bên trong SVG); nhìn theo kính lúp → đổi thành nghiêng đầu.
2. Sidebar:
   - thở/đung đưa chuyển sang CSS trên `<svg>`, compositor lo (cờ `rig.css`);
   - rig JS chỉ còn lò xo + chớp mắt, nên hết `setAttribute` mỗi khung cho 11 mascot.
3. Vòng rAF khi không có gì chuyển động (không trip, flyer, clone, FLIP, lò xo sidebar):
   - không đọc layout;
   - rig sidebar chạy 10 Hz.
4. Chế độ "calm" (`#kb.kb-calm`):
   - bật khi cửa sổ mất focus, hoặc khi không có thao tác 90 s và không có thẻ đổi cột;
   - mọi loop CSS dừng ở tư thế hiện tại (`animation-play-state: paused`);
   - vòng JS đang rảnh hạ còn 4 Hz (`setTimeout` 250 ms); cũng 4 Hz khi Kanban ẩn;
   - có thẻ đổi cột hoặc thao tác thì "thức" lại.
5. Huy hiệu "đang làm" trong sidebar: animation box-shadow (repaint mỗi khung) → opacity/scale.
6. Thẻ đổi chữ (thời gian) không dựng lại ghế: giữ nguyên layer và pha loop (`el._seat`).
7. `kanban-frames.mjs` bật `Emulation.setFocusEmulationEnabled` để headless chạy như cửa sổ có focus.

**Cảnh đo:** `dev/out/kanban-many.html`, dựng lại từ bản hiện tại. Harness tự thêm 8 thẻ doing và 1500 thẻ done khi tên file là `kanban-many.html` hoặc hash `#seats` → 16 mascot ngồi. Bản trước (1.3, cùng cảnh): `scratchpad/before/kanban-many.html`.

**Số đo:** GPU=1, 1280×1500, 300 khung cuối; `hasFocus` ép true để loop chạy thật.

| | median | p95 |
|---|---|---|
| Trước (1.3) | 66,6–83 ms | 83–200 ms |
| Sau, lúc máy rảnh | 16,7 ms | 16,7–16,8 ms (5/6 lần) |
| Sau, lúc máy bị tiến trình khác chiếm ~900% CPU | 16,7 ms | 33,4 ms (40–140/300 khung > 20 ms) |

CPU (top, tiến trình Chrome):

| | renderer | gpu-process |
|---|---|---|
| Trước, có focus | 110% | 54% |
| Sau, có focus, loop chạy | 28–32% | 34–42% |
| Sau, mất focus / calm | 2,8–5% | 0,7–1,4% |

Đo phân rã:
- tắt toàn bộ animation CSS còn renderer 3,5%;
- tắt riêng ghế còn ~26%;
- tắt riêng shimmer thanh tiến độ không đổi.

Vậy phần còn lại là chi phí cố định khi có *bất kỳ* animation liên tục (sinh khung 60 Hz), không tỉ lệ số mascot. Muốn giảm tiếp chỉ có cách ngưng loop sớm hơn: calm sau 90 s đã làm điều đó.

**Kiểm tra:**
- `node build.mjs`; `node worker.test.mjs` → ok;
- hồi quy s11: 0 trip/hold/clone;
- trip To-do → ngồi → Done → về, và sub → Done → nhập lại: giữ nguyên (`kanban-v14t`);
- sheet 8 loại sau đổi cấu trúc: `dev/out/kanban-v14-kinds.png` (giống 1.3, đồ nghề đúng vị trí).

**Còn mở:** đo lại p95 khi máy không bị tải nền.

## Vòng 1.5 — mascot sắc nét, giao diện sắc

**Phản tư:** khớp: mascot dạng khối cắt facet, viền, góc 3/4, biểu cảm; giao diện đổ bóng gọn, góc 9 px, nét icon đồng nhất. Lệch: không có. Sửa: không có.

**Mascot (`kb_svg(L, px, cls, expr)`), vẫn là một SVG tĩnh cho mỗi tư thế:**
- Viền hợp nhất: toàn bộ hình được vẽ nét 2,6 đơn vị phía sau bằng màu tối 0,36, rồi phủ màu nền lên. Kết quả là viền ngoài khoảng 1–1,5 px, không có đường nối giữa thân và chi tiết.
- Facet phẳng 3 tông, clip theo khối: mặt trên-trái sáng, mặt dưới-trái sáng vừa, cạnh phải tối, dải đáy tối. Điểm sáng là hình tứ giác cạnh cứng cộng một ô vuông nhỏ. Bỏ gradient tròn mềm.
- Góc nhìn 3/4: mặt dịch sang phải 3 đơn vị, mắt xa nhỏ hơn mắt gần, má hồng lệch theo. Kính râm và kính cận vẽ lại kiểu bất đối xứng.
- Biểu cảm `expr` gồm calm, focus, ask, worry, happy: lông mày và miệng đổi theo.
  - Mascot ngồi trên thẻ: mặc định focus; "?" → ask; "!" → worry; chat → happy; thẻ chạy lâu → calm.
  - Sidebar và mascot đang bay: calm.
- Chi tiết bóng dáng theo họ: tuft, antenna, horn hoặc tai gấu, nằm trong cùng khối và cùng clip nên luôn liền khối. Gán cho ghost, mochi, bean; cat và bun đã có tai, drop đã có chóp nhọn.
- Mũ lưỡi trai và mũ len vẽ qua clip của thân, có thêm mặt sáng.

**Giao diện:**
- Bóng thẻ: viền hairline 1 px inset cộng bóng ngắn nhiều lớp (1–3 px) cho cả nền tối và sáng. Bóng thẻ khi nhấc lên cũng thu gọn lại.
- Góc bo: thẻ, nút sidebar, ô chờ và clone 9 px; cột và sidebar 12 px; ghế avatar 10 px.
- Cột có viền hairline. Viền nét đứt 1 px thay cho 1,5 px.
- Chữ:
  - `--kb-mut` đậm hơn (trộn 20% màu chữ chính);
  - tiêu đề thẻ đậm 650;
  - `text-rendering: optimizeLegibility`.
- Icon: nét luôn 1,5 px ở mọi cỡ (`stroke-width = 36/size` trên lưới 24), `shape-rendering: geometricPrecision`.
- Focus ring giữ 2 px, offset 2 px.

**Ảnh** (trong `dev/out`):
- `kanban-v15-lineup.png`: trên là trước, dưới là sau; 12 mascot với các biểu cảm, cộng hàng mini 20/46 px trên nền trắng.
- `kanban-v15-dark.png`, `kanban-v15-light.png`: cả bảng ở DPR 1.
- `kanban-v15x2-*.png`: DPR 2.
- `kanban-v15-zoom-dpr1.png`: phóng 2× theo nearest; `kanban-v15-zoom-dpr2.png`.

**Kiểm tra:**
- `node build.mjs`, `node worker.test.mjs`, `node tasks.test.mjs` đều in ok.
- Hồi quy s11 và luồng trip (`kanban-v15t`) giữ nguyên.
- Hiệu năng (cảnh 1.4: GPU=1, 16 mascot, có focus): median 16,7 ms ở cả 3 lần. p95 lần lượt 16,8 / 33,3 / 33,4 ms. Trong lúc đo, máy đang bị tiến trình khác chiếm CPU (Chrome khác khoảng 100%, python 900% ở các lần đo trước), nên p95 lúc 16,8 lúc 33,4 tùy thời điểm.

## Vòng 1.6 — cột Kiểm tra, thẻ checklist, tương tác phụ, tua lại (+ phản hồi: về sidebar mượt, mascot đi chơi giữ cỡ trên thẻ)

**Phản tư:**
- Khớp: đủ A (cột Kiểm tra, thẻ checklist), B (8 tương tác phụ, cài đặt "Độ sống động"), C (tua lại) và 2 phản hồi giữa vòng. Mọi hồi quy (s11, burst, trip) về 0 run/busy/hold/clone.
- Lệch: lúc đầu "Nhiều" tụt còn 10–15 fps khi có 16 mascot ngồi. Nguyên nhân thứ nhất: `matchMedia()` được gọi mỗi khung. Nguyên nhân thứ hai: mỗi khung có flyer di chuyển đều chạy Layerize ~30 ms. Trip cũ cũng bị y như vậy, chỉ là trước đây chưa đo.
- Sửa: `kb_rmq` chỉ tạo một MediaQueryList. `.kb-list` và `.kb-dock-list` được gắn `will-change: transform` để mỗi danh sách cuộn là một layer riêng. Nhờ vậy "Nhiều" giữ 60 fps.

**File:** `src/60-kanban.js`, `src/60-kanban.css`, `src/60-kanban.html`; `dev/kanban.office.json` (thêm AO-19 ở Kiểm tra; AO-20 kèm checklist AO-21..24 `check: true, from: AO-20`); `dev/out/kanban-b.js` (kbMove ghi `moved`; thêm `kbCheck(key, [[title, kind]])`, `kbHist(n)` tạo lịch sử 1 giờ cho tua lại; cảnh `kanban-many(-*)` có thêm 4 CLI rảnh t11..t14); công cụ đo mới: `dev/out/kb16-trace.mjs` (thời gian main thread theo tên sự kiện trace), `dev/out/kb16-sheet.py` (ghép frame sheet).

**Config (chỉ thêm, tuỳ chọn):** `config.ui.liveliness`: `'off' | 'medium' | 'high'`, mặc định `'medium'`. Ghi qua `kb_saveUi` → `ft_markDirty()`, bỏ qua khi readOnly. Giá trị trong file chỉ dùng khi người dùng chưa bấm trong phiên.

**A. Cột và thẻ**
- 4 cột: To-do / In-progress / **Kiểm tra** ("Review · chạy test · chờ duyệt", màu tím `--kb-review`) / Done. Bảng là grid `repeat(4, minmax(208px, 1fr))`, chỗ hẹp thì cuộn ngang; ≤ 820 px giữ snap ngang như cũ.
- KPI thêm "đang kiểm tra". KPI và thanh "Đang làm" không tính thẻ checklist.
- Ghế: mỗi mascot ngồi trên thẻ doing hoặc review mà nó **đổi cột gần nhất** (`moved` → `started` → `created`), xem `kb_bestSeats`. `kb_seatFor` dùng cùng quy tắc. Mỗi lần doing ⇄ review là một chuyến: mascot nhấc thẻ đang ngồi, chở sang cột kia rồi ngồi lại.
- Ở cột Kiểm tra mascot ôm bảng kẹp hồ sơ (prop `clip`): gật đầu dò danh sách, ba dấu ✓ lần lượt bật lên. Agent `waiting` hiện "?" kèm dòng "Chờ bạn trả lời"; `blocked` hiện "!" kèm "Chờ bạn duyệt".
- Thẻ `check` hiển thị là một hàng 36 px có ô checkbox (todo rỗng / doing chấm cam / done tick xanh, chữ gạch ngang). Nếu cùng cột với thẻ yêu cầu thì nằm ngay dưới nó, thụt 18 px, có vạch màu nhóm (`kb_attach`, `kb_att`). Khác cột thì có nhãn 🔗AO-x. Mascot ngồi trên thẻ checklist rộng 32 px (`kb_CHKW`, CSS `.kb-chk .kb-bd`). Thẻ yêu cầu hiện chip ✓ d/n.

**B. Tương tác phụ** (`kb_amb*`, không đổi dữ liệu, không di chuyển thẻ)
- Có 8 sự kiện:
  - peek: ngó mascot đang làm;
  - cheer: 1–3 con nhảy cổ vũ;
  - coffee: thẻ chạy > 10 phút, để lại cốc bốc hơi 60 s;
  - tap: gõ thẻ To-do chờ > 60 s;
  - chase: đuổi bắt;
  - edge: ngồi mép cột, có lúc ngủ gật;
  - high-five: khi thẻ vào Done (`kb_ambFive`);
  - kéo phụ trong burst: 1 con ở "Vừa", 2 con ở "Nhiều" (`kb_ambBorrow`).
- Nhịp: "Vừa" khoảng 20–40 s một lần, mỗi lúc 1 sự kiện. "Nhiều" 5–10 s, tối đa 3 sự kiện cùng lúc. Dừng khi calm, `document.hidden`, reduced-motion hoặc đang tua lại.
- Có việc thật thì việc thật đi trước: `kb_pump` đặt `abort`, mascot quay về nhanh rồi mới chạy chuyến.
- Mascot đi chơi giữ đúng cỡ trên thẻ (`kb_boardS()`), lớn dần trong lúc nhảy ra.

**Phản hồi 1: về sidebar** (`kb_home`, dùng cho trip, burst và tương tác phụ)
- Nhún lấy đà 0,13 s, rồi 2–3 cú nhảy cao giảm dần, ease in-out, có nảy giữa các cú.
- Cỡ thu nhỏ theo smoothstep của tổng thời gian bay, nên không bị giật cỡ ở đầu hay cuối.
- Chạm ghế thì nén và lắc nhẹ. Tổng khoảng 1,0–1,3 s ở tốc độ thường.
- Chuỗi giá trị `s` đo được (0,60 → 0,36) giảm đều, xem `kb16-home.json` (in `s`).

**C. Tua lại** (`kb_rp*`)
- Có hai nút "Tua lại hôm nay" / "1 giờ qua". Banner tím "Đang tua lại" gồm giờ ảo → giờ hiện tại, thanh kéo (range), "×40 · còn n mốc" và nút "Thoát tua lại" (hoặc phím Esc).
- Bảng ảo tại thời điểm τ được dựng từ `created` / `started` / `moved` / `finished` (`kb_rpAt`). `moved` chỉ biết lần vào cột gần nhất, nên các chuyến review cũ hơn bị mất.
- Đồng hồ chạy ×40, bỏ qua các quãng trống, và **dừng** khi còn mascot có chuyến chờ, nên chuyến nào cũng được diễn (chạy nhanh gấp 2).
- Dữ liệu live tới trong lúc tua chỉ đánh dấu `pend`. Tua hết thì diff sang live có hoạt cảnh; thoát giữa chừng thì nhảy thẳng tới trạng thái live.

**Hiệu năng:** đo bằng GPU=1, 1280×1500, 16 mascot ngồi, 600 khung cuối của 24 s, máy load khoảng 12.

| Kịch bản | median | p95 | khung > 20 ms |
|---|---|---|---|
| "Nhiều" (có sự kiện phụ ~50 % thời gian), 2 lần | 16,7 ms | 16,8 ms | 7 và 13 |
| "Tắt" | 16,7 ms | 16,8 ms | 8 |

- Trước khi sửa, "Nhiều" có median 50 ms và p95 83 ms.
- Một chuyến thẻ sang Done trong cảnh 16 mascot ngồi vẫn tụt còn khoảng 35–50 fps trong ~2 s (trước khi sửa là 17–29). Phần tốn còn lại là Layerize, xem `kb16-trace.mjs`.

**Cách kiểm tra:**
```
node build.mjs && node worker.test.mjs && node tasks.test.mjs           # ok ok
NO3D=1 node dev/shot.mjs kanban-b dev/kanban.office.json 1280 760 1500
cd dev/out
node --experimental-websocket kanban-frames.mjs kanban-b.html kb16rv kb16-rv.json 1440,860 9482      # doing→review→"?"→doing
node --experimental-websocket kanban-frames.mjs kanban-b.html kb16ck kb16-ck.json 1440,860 9483      # checklist hopping
node --experimental-websocket kanban-frames.mjs kanban-b.html kb16amb kb16-amb.json 1440,860 9484    # coffee, cheer, chase, tap, edge, high-five
node --experimental-websocket kanban-frames.mjs kanban-b.html kb16rp kb16-rp.json 1440,860 9485      # replay 1 giờ qua
node --experimental-websocket kanban-frames.mjs kanban-b.html kb16home kb16-home.json 1440,860 9488  # về sidebar
node --experimental-websocket kanban-frames.mjs kanban-b.html kb16burst kb16-burst.json 1280,760 9490 # burst + kéo phụ
# perf: cp kanban-b.html kanban-many.html; tạo kanban-many-high.html / -off.html (thêm "liveliness" vào config.ui), rồi lệnh PRE/EXPR trong brief
```

**Ảnh** (trong `dev/out/`):
- `kanban-v16-review-sheet.png`
- `kanban-v16-check-sheet.png`
- `kanban-v16-cheer.png`
- `kanban-v16-amb1-sheet.png`, `kanban-v16-amb2-sheet.png` (chase, tap, edge, high-five)
- `kanban-v16-amb-size.png` (cỡ khi đi chơi)
- `kanban-v16-home-sheet.png`
- `kanban-v16-replay-sheet.png`
- `kanban-v16-burst-help.png`
- `kanban-v16-dark.png`, `kanban-v16-light.png`, `kanban-v16-narrow.png`, `kanban-v16-narrow2.png` (700 px)

**Còn mở:**
- Chuyến thẻ trong cảnh 16 mascot ngồi vẫn tụt fps do Layerize, xem phần Hiệu năng.
- `will-change` trên danh sách làm chữ trong thẻ khử răng cưa kiểu grayscale; cần người dùng xem trên máy thật.
- Mascot kéo phụ trong burst có cỡ bằng mascot trên thẻ, nên to hơn mascot phụ (bằng 0,6 cỡ thẻ).
- Tua lại không dựng được các chuyến doing ⇄ review cũ, vì dữ liệu chỉ lưu `moved` cuối.
- Feedback mới của người dùng (mascot 2D, góc 2/3 hướng trái, mũ ngủ, tai nghe, căn giữa trên thẻ) chưa làm trong vòng này.

## Vòng 1.7 — mascot 2D phẳng, góc 2/3 trái, hoạt cảnh làm việc nhiều nhịp

**Phản tư:** khớp: 9 họ thân phẳng (viền đậm, màu đặc, 1 mảng bóng), 15 phụ kiện ghép tất định (có mũ ngủ quả bông + tai nghe chụp tai), 12 biểu cảm; ghế 2/3 nhìn trái, đồ nghề trước-trái cùng phối cảnh, căn giữa dọc; 12 cảnh × 4–6 nhịp theo tool/kind/state; 4 phong cách + mệt + hăng cuối + tập trung sâu; hiệu ứng mới. Lệch: "Nhiều" p95 dao động 16,8–33,3 ms (1.6: 16,8) vì mỗi ghế giờ ~18 animation compositor. Sửa: chưa (xem Còn mở).

**File:** `src/60-kanban.js`, `src/60-kanban.css` (không đổi html, fixture). Harness mới: `dev/out/kb17-h.js` (`kb17Sheet(rows, cols, o)`: lưới thẻ giả đóng băng theo nhịp), `dev/out/kb17-perf.sh`, kịch bản `dev/out/kb17-*.json`. Không thêm trường config/hợp đồng.

**Mascot (`kb_FAM`, `kb_svg(L, px, cls, expr, view)`):**
- Họ: ghost, bug (bọ pixel tự thiết kế: vỏ bậc thang, đường rãnh, đốm, 4 chân ngắn, râu pixel), robot (màn mặt tối, mắt sáng, cạnh bên), blob, cat (đuôi), cloud, bean, dino (mõm + gai + đuôi ở 2/3), bunny. Mỗi họ có view 0 (chính diện: sidebar, mini) và 1 (2/3 trái: ghế, flyer).
- L = { shape, head, face, extra, eyes, color, accCol, acc2, pers(ws), flavor }. head: beanie/cap/headband/bow/nightcap/headphones/antenna/horns (họ có tai chỉ nhận loại vừa); face: sunglasses/glasses/moustache/beard/freckles; extra: earrings/scarf. Tính cách: Nhanh nhảu/Hăng hái = hasty, Cẩn thận/Tỉ mỉ = meti, Lạc quan/Điềm tĩnh = chill, Hay lo/Cầu toàn = anx (thay Tò mò/Chăm chỉ).
- Lớp: thân (viền hợp nhất + bóng + phụ kiện dưới) · mặt (1 biểu cảm, `kb_face`) · trên (kính, mũ, tai nghe). Rig sidebar/flyer giữ nguyên các nhóm .kb-e/.kb-hp/.kb-zz/.kb-ms/.kb-mo.
- Flyer quay theo hướng bay: lò xo `face2` ±1 gộp vào `scaleX` của transform duy nhất (đi qua 0 = cú quay); đáp ghế thì quay về trái 0,12 s.

**Ghế (`kb_sit`, `kb_SCN`, `kb_scMods`, `kb_scCompile`):**
- Vị trí: `.kb-stg` w = min(h,112) − 38, chân cách phải 6 + 0,42w, cao h/2 + 26w/64 (căn giữa dọc, cách đều trên/dưới); `kb_spot` cùng công thức. Chữ chừa 64 px (tiêu đề) / 92 px (dòng hoạt động, thanh).
- Mỗi phần là SVG tĩnh trong hộp HTML riêng (toạ độ đơn vị mascot); cảnh = mỗi nhịp khai báo chuyển động từng phần + mặt; bộ biên dịch sinh 1 @keyframes/phần cho cả chu kỳ (nb nhịp × `--bt` × `--kb-lvk`), chèn 1 lần mỗi biến thể, cache. Mặt = các SVG chồng nhau đổi bằng opacity. Không JS mỗi khung, không animate thuộc tính SVG.
- Chọn cảnh (`kb_scPick`): waiting/blocked → wait (bóng ?/!, ngó, gõ chân, thở dài); review → review (✓ lần lượt, vòng chạy, pháo giấy); Bash test → test (rót → vòng → pháo; 1/3 thẻ: ✗ đỏ + mồ hôi → thử lại → pháo); Bash deploy/build → ops (thùng lên băng chuyền → thanh → tên lửa); Web → research; Read/Grep → codeRead (lật thẻ file, tô sáng, cất) hoặc research; không tool > 15 phút → stuck (gãi đầu + mây "?"); còn lại theo kind: codeEdit (gõ tóe phím → code cuộn → xoa cằm → xoá loạt → gật + ✓), fix (đèn pin → bọ chạy → vồ → cờ lê, bọ bẹp → ✓), research (kính lúp → ghim note → nối dây → bóng đèn), ui (giá vẽ, mảng màu, lùi ngắm, chấm cuối), docs (cuộn giấy mở, bút lông, đóng dấu), chat (bong bóng gõ, chờ, trả lời ♥, gõ chân). Laptop vẽ nghiêng 2/3, màn hình quay về mascot + vệt sáng lên mặt.
- Phong cách thêm nhịp: meti soi lại bằng kính lúp nhỏ (×1,18 chậm), hasty giấy bay + "oops" (×0,74), chill cốc cà phê + nhấp (×1,1), anx mồ hôi + liếc đồng hồ. Mệt (> 10 phút): nhịp ngáp + z, ×1,35. Sắp xong (checklist/tách ≥ 75 %): nhịp cuối nhảy + sao. Tập trung sâu (code/fix 3–10 phút): tai nghe + quầng sáng, bỏ nhịp xoa cằm.
- Giữ cảnh ≥ 8 s trước khi đổi theo tool (`kb_scHold`), trừ chuyển sang/ra wait.
- Độ sống động: class `kb-lv-*` trên #kb → `--kb-lvk` (Tắt 1,45 / Vừa 1 / Nhiều 0,85) và Tắt ẩn hạt (`.kb-fxp`), tắt vệt bay và hơi nóng.

**Mới khác:** ăn mừng Done ngẫu nhiên có hạt giống (nhảy, xoay, cúp, pháo hoa, nhảy múa) `kb_celebrate`; vệt khi nhảy nhanh `kb_trail` (> 900 px/s); thẻ nảy nhẹ + hạt vuông màu loại việc khi đáp `kb_bump`/`kb_bits`; hơi nóng trên thẻ ưu tiên cao chưa xong (`.kb-hot`, `.kb-heat`); sub trả việc: thẻ mini bay vòng từ mascot phụ về agent trước khi nhập (`kb_settle`); CLI mới vẫy chào (`.kb-hi`, 2,6 s); CLI đóng: ngáp + "z z Z" (`.kb-bye`). Sửa 1.6: mascot kéo phụ trong burst dùng cỡ `hs` như mascot phụ.

**Kiểm tra:**
```
node build.mjs && node worker.test.mjs && node tasks.test.mjs       # ok ok
NO3D=1 node dev/shot.mjs kanban-b dev/kanban.office.json 1280 760 500
cd dev/out
node --experimental-websocket kanban-frames.mjs kanban-b.html kb17lu kb17-lineup.json 1600,1000 9502     # lineup
DSF=2 node --experimental-websocket kanban-frames.mjs kanban-b.html kb17sc kb17-scenes2.json 1440,520 9505  # cảnh × 5 nhịp
DSF=2 node --experimental-websocket kanban-frames.mjs kanban-b.html kb17ps kb17-pers.json 1440,520 9551     # phong cách + mệt/sắp xong/sâu/bí/chờ/test ✗
node --experimental-websocket kanban-frames.mjs kanban-b.html kb17new kb17-new.json 1440,860 9563         # cúp/ăn mừng, hơi nóng, chào, z
sh kb17-perf.sh kanban-many-high.html 9522                                                               # perf (kanban-many*.html chép từ kanban-b.html)
```
Hồi quy (tất cả kết thúc sạch, không lỗi): s11 `0 trips 0 busy holds=0 clones=0`; burst `run 0 busy 0 amb 0 fly 0 hide 0 clones 0`; replay `rp false run 0`; về sidebar chuỗi s giảm đều 0,49 → 0,36; amb `run 0 amb 0 fly 0`.

**Ảnh** (`dev/out/`): `kanban-v17-lineup-acc.png`, `-lineup-expr.png`, `-lineup-heads.png`; `kanban-v17-scenes1/2/3.png` (mỗi hàng 1 cảnh, 5 khung trong chu kỳ, DPR 2); `kanban-v17-persona.png`; `kanban-v17-mods1.png` (sâu/mệt/sắp xong), `-mods2.png` (bí/chờ/test ✗→thử lại); `kanban-v17-new-sheet.png`, `kanban-v17-bye.png`; `kanban-v17-burst-sheet.png`; `kanban-v17-dark.png`, `-light.png`, `kanban-v17x2-dark.png`, `-light.png`.

**Hiệu năng** (GPU=1, 1280×1500, 16 mascot ngồi, 600 khung cuối của 24 s, load trung bình 12–16):

| Kịch bản | median | p95 | khung > 20 ms |
|---|---|---|---|
| Vừa | 16,7 | 16,7 | 6 |
| Tắt | 16,7 | 16,8 | 2 |
| Nhiều, 7 lần | 16,7 | 16,8 (3 lần) / 33,2–33,3 (4 lần) | 15–38 |
| Nhiều, tắt animation ghế (A/B) | 16,7 | 16,8 | 6 |

**Còn mở:**
- "Nhiều" tệ hơn 1.6 (7–13 khung chậm): ~18 animation/ghế (≈ 295 trên 16 ghế) làm Layerize đắt hơn khi có flyer đi chơi. Hướng giảm: gộp 2 tay thành 1 hộp, bỏ lớp mặt blink riêng, không animate phần chỉ hiện 1 nhịp khi đang có flyer. Cần người dùng xem trên máy thật.
- Mascot thay ngay từ 2/3 sang chính diện khi về sidebar (46 px, khó thấy).
- Đồ nghề khá nhỏ ở thẻ thấp; thẻ checklist ẩn hạt.
- "Bí" chỉ suy ra từ "không tool > 15 phút trong cột" (dữ liệu không có tín hiệu bí thật).
