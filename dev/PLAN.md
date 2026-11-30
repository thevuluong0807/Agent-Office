# PLAN — Agentic Office, bước 4 (vòng song song Design / Animation / Feature)

Thư mục gốc: `<thư mục plugin>/` (mọi đường dẫn dưới đây tính từ đây).
Nguyên tắc: **làm việc/prompt vẫn ở CLI, office chỉ để NHÌN**. Không thư viện ngoài. UI tiếng Việt. File `.office` cũ phải mở được.

---

## 1. Phân tích yêu cầu

| # | Hạng mục (từ tầm nhìn) | Khả thi? | Vòng này | Ghi chú / lý do |
|---|---|---|---|---|
| A | Mỗi nhóm tab CLI → một office riêng, chạy độc lập | Đã có | — | Mỗi file `.office` là một office; worker chỉ ghi `live`, không đụng `config`. |
| B | Nhiều **phòng/khu** trong 1 office: tạo, đổi tên, gán thành viên, **ghép, tách**, tự chia theo workspace | Có | Feature | Chỉ là dữ liệu trong `config.rooms`. |
| C | Ghép/tách **giữa các file** `.office` | Không | Để sau | Frame chỉ sửa được document của chính nó; không đọc/ghi file khác. Thay thế: ghép/tách phòng trong một file (B). |
| D | Sắp xếp bố cục: kéo thả bàn/đồ đạc, thêm/xoá từ bảng, xoay | Có | Feature | Commit lúc thả chuột (debounce 400 ms) để không chạm giới hạn 60 edit/10 s. |
| E | Thiết lập đồ hoạ: màu sàn/tường theo phòng, nội thất, mascot | Có | Design (+Feature lưu config) | |
| F | Ảnh tuỳ chỉnh: logo, tranh treo tường, ảnh đại diện agent | Có, có điều kiện | Feature | Chỉ được dùng `data:` (CSP `img-src data:`), **không dùng `URL.createObjectURL`** (blob: bị chặn). Dùng `createImageBitmap(file)` → canvas thu nhỏ → `toDataURL('image/webp',0.8)`. Hộp chọn file `<input type=file>` trong iframe sandbox **chưa kiểm chứng** → bắt buộc có đường dự phòng: dán (Ctrl+V) và kéo-thả ảnh vào panel. |
| G | Zoom/pan, lọc theo trạng thái | Có | Feature | Giữ trong bộ nhớ (không có localStorage, không đáng tốn applyEdit). |
| H | Nhân vật đẹp, đa dạng; hoạt cảnh agent↔agent, agent↔môi trường, môi trường | Có | Design + Animation | Một vòng rAF duy nhất. |
| I | Nút trên card agent (chuyển phòng, ảnh đại diện, kiểu nhân vật, rời văn phòng) | Có | Feature | Chỉ thay đổi `config`. |
| J | "Quản lý agent trực tiếp": gửi prompt, duyệt tool, dừng agent, giao việc | **Không** | Loại | Không có kênh frame → agent; worker chỉ có quyền `agent:read`; và trái nguyên tắc "prompt vẫn ở CLI". |
| K | Bấm nhân vật → focus tab terminal | **Không** (vòng này) | Để sau | Frame không có API focus; kênh frame→worker chỉ qua file và worker chỉ thấy **sau khi người dùng Ctrl+S**; chưa rõ CLI có lệnh focus. Trễ + phải bấm lưu → trải nghiệm kém. |
| L | Thông báo khi agent chuyển sang "Cần duyệt/Chờ bạn" (`host.call('notifications.show')`) | Có | Để sau (nếu Feature còn thời gian) | Chưa kiểm chứng tham số của call. |
| M | Undo/redo, tìm đường né đồ đạc, nhiều tầng, xuất ảnh, sprite mascot tự tải lên | Có | Để sau | Ngoài sức 1 phiên. |

---

## 2. Bước 0 — tách module (TUẦN TỰ, trước khi chạy song song, ~15 phút)

**Người làm: Feature-Agent.** Design và Animation chưa sửa `src/` cho tới khi Bước 0 xong (được đọc code, phác thảo trong scratchpad). Bước 0 **không đổi hành vi**: ảnh `dev/out/step0.png` phải giống `dev/out/baseline.png`.

1. `build.mjs`: ghép `src/*.css` rồi `src/*.html` rồi `src/*.js`, mỗi loại theo thứ tự tên file. Sau khi ghép JS, kiểm tra cú pháp bằng `new (await import('node:vm')).Script(js)`; lỗi (ví dụ trùng `const` giữa 2 file) → in lỗi, `process.exit(1)`.
2. Đổi tên `src/styles.css` → `src/00-base.css`, `src/body.html` → `src/00-body.html`. Trong `#bar` thêm `<span id="tools"></span>` ngay sau 2 label Sàn/Tường.
3. `90-boot.js`: thêm `window.onerror = (m) => setStatus('Lỗi: ' + m)`; trong `draw()` bọc thân bằng try/catch, lỗi → `setStatus` một lần, vẫn gọi `requestAnimationFrame(draw)` (để lỗi hiện ra trên ảnh chụp headless).
4. Chuyển code hiện có sang đúng file đích (bảng mục 3), giữ nguyên logic, đổi tên theo hợp đồng mục 4 (`person` → `drawMascot` + `drawBubble`, khối vẽ tường/sàn → `drawRoomShell`, bàn/màn hình/bàn họp → `drawFurniture`, easing `pos` → `animStep`/`animPos`, phong bì → `drawFlights`, lưới bàn → `getLayout`). Các hàm hợp đồng chưa có logic thì viết **stub trả giá trị trung tính** ngay trong file của chủ sở hữu.
5. `node build.mjs && node dev/shot.mjs step0` → so với baseline. Báo "Bước 0 xong" cho Orches → bắt đầu song song.

---

## 3. Quyền sở hữu file (chỉ chủ sở hữu được sửa)

| File | Chủ | Nội dung |
|---|---|---|
| `build.mjs`, `dev/shot.mjs` | Feature (chỉ Bước 0) | Sau Bước 0: đóng băng. |
| `worker.mjs` | Không ai | Vòng này không cần sửa worker. |
| `worker.test.mjs` | Feature | Thêm 1 assert: config có `rooms/furniture/images` đi qua `mergeLive` không đổi. |
| `src/00-base.css` | **Design** | Toàn bộ token màu, toolbar, card, panel, chip, nút. |
| `src/00-body.html` | **Design** | Khung DOM. Phải giữ các id: `bar name pick floor wall tools status c empty members detail log`. |
| `src/10-core.js` | **Feature** | Document channel, `commit`, `normalizeConfig`, `members()`, camera `iso/view/screenToWorld`, `STATE_VI`, `toolIcon`, `bubbleFor`, `MSG_ICON/MSG_VI/FLY_MS/MEET_MS`, `TW/TH`. |
| `src/12-ui.js` | Feature | Toolbar, panel Thành viên, card chi tiết (+nút), nhật ký. |
| `src/15-theme.js` | **Design** | `PALETTE`, `colorOf`, `shade`, `mix`, `icon(name)`. |
| `src/20-render.js` | Design | `poly`, `box`, `label`, `drawBubble`. |
| `src/22-world.js` | Design | `FURNITURE` (catalog), `drawRoomShell`, `drawFurniture`. |
| `src/25-mascot.js` | Design | `mascotTraits`, `drawMascot`. |
| `src/30-scene.js` | Feature | `meetingSet`, `draw()` (pipeline), sự kiện chuột trên canvas. |
| `src/35-anim.js` | **Animation** | `animStep`, `animPos`, `animPose`, `furnitureFx`, `roomFx`, `drawFlights`, `drawLighting`. |
| `src/40-layout.js` | Feature | `getLayout`, `defaultLayout`, `invalidateLayout`. |
| `src/45-edit.js` | Feature | Chế độ "Sắp xếp": kéo thả, bảng đồ đạc, xoá, xoay, `drawEditOverlay`. |
| `src/50-rooms.js` | Feature | Panel Phòng: tạo/đổi tên/màu/kích thước, gán, ghép, tách, chia theo workspace. |
| `src/55-images.js` | Feature | `pickImage`, `imageOf`, `pruneImages`. |
| `src/50-feature.css`, `src/50-panels.html` | Feature | Chỉ quy tắc bố cục riêng của panel Feature; **dùng lại class của Design**, không định nghĩa màu. |
| `src/90-boot.js` | Feature | Khởi động. |
| `dev/fixture-design.office` / `-anim` / `-feature` | Design / Animation / Feature | Fixture riêng. `dev/fixture.office` (cũ) đóng băng = bài kiểm tra tương thích ngược. |
| `dev/out/<vai>-*.js` | chủ vai đó | Script tương tác trước khi chụp. |

**Quy tắc global scope chung** (mọi file JS cùng 1 scope):
- Tên public = đúng tên trong hợp đồng mục 4. Tên private top-level phải có tiền tố: Design `ds_`, Animation `an_`, Feature `ft_`.
- Không code top-level nào gọi hàm của module khác (trừ `90-boot.js`). Chỉ khai báo.
- **Hợp đồng đóng băng trong vòng này.** Chỉ được *thêm* trường tuỳ chọn vào object `opt`/`pose`/`fx`/layout; bên đọc phải bỏ qua trường lạ và chịu được trường thiếu. Cần hàm mới của module khác → tự viết fallback private trong file mình, ghi chú để tích hợp.
- Không sửa file của người khác kể cả "sửa nhanh 1 dòng" → báo Orches.

---

## 4. Hợp đồng giao tiếp

### 4.1 Toạ độ & hằng số
- Toạ độ thế giới: ô isometric `(x, y)` số thực, `z` bằng px. `iso(x,y,z)` → px thế giới (trước camera). `TW=64, TH=32`.
- Đồ đạc lưu toạ độ **tương đối với gốc phòng**; layout trả toạ độ **tuyệt đối** (`wx, wy`).
- `hits[]` (Feature) chứa `{id, x, y, r}` theo px thế giới; `screenToWorld(px,py)` → px thế giới; `worldToTile(px,py)` → `{x,y}` trên sàn (z=0).

### 4.2 Schema `office.config` (mọi trường mới đều tuỳ chọn)
```js
config = {
  name: 'Phòng Alpha', members: ['t1:l1', ...],           // như cũ — vẫn là nguồn chọn thành viên
  theme: { floor:'#d8c6a5', wall:'#8fa3b8', light:'auto' }, // light: 'auto'|'day'|'night' (mới)
  rooms: [ { id:'r1', name:'Phòng chính', x:0, y:0, w:13, d:9,
             floor?:'#hex', wall?:'#hex', members:['t1:l1'] } ],
  furniture: [ { id:'f1', type:'desk', room:'r1', x:1, y:1, rot:0, agent?:'t1:l1', img?:'i1' } ],
  images: { i1: 'data:image/webp;base64,...' },
  logo?: 'i1',                       // treo trên tường sau phòng đầu tiên
  avatars: { 't1:l1': 'i2' },
  mascot:  { 't1:l1': { hair?:0..4, top?:0..5, acc?:'none'|'glasses'|'headphones'|'cap'|'scarf', skin?:0..3 } }
}
```
Mặc định cho file cũ (`normalizeConfig`, KHÔNG ghi ra file cho tới khi người dùng sửa bố cục):
- Không có `rooms` → 1 phòng ảo `{id:'main', name:config.name, x:0,y:0}` chứa toàn bộ `members`, kích thước theo công thức hiện tại (`cols*4+1` × `rows*4+5`).
- Không có `furniture` → `defaultLayout()` sinh bàn (mỗi thành viên 1 bàn, lưới 3 cột, bước 4 ô), 1 bàn họp phía trước, 1 máy cà phê, 1 cây, 1 đồng hồ, 1 cửa sổ.
- Thành viên chưa có trong phòng nào → phòng đầu tiên. Thành viên chưa có bàn → tự đặt vào ô trống của phòng. Bàn có `agent` không còn là thành viên → vẽ bàn trống.
- Lần sửa bố cục đầu tiên → "vật chất hoá" toàn bộ layout ảo vào `rooms` + `furniture` rồi commit.
- `images` không ai tham chiếu → xoá khi commit (`pruneImages`). Giới hạn: avatar 96 px, logo 192 px, tranh 320 px cạnh dài; tổng `images` ≤ 1,5 MB, vượt → `setStatus('Ảnh quá lớn…')` và từ chối.

### 4.3 Catalog đồ đạc (Design cung cấp `FURNITURE`, Feature đọc)
```js
FURNITURE[type] = { vi:'Cây xanh', w:1, d:1, layer:'floor'|'flat'|'wall', img?:true }
```
`type` cố định vòng này: `desk`(2×1, có ghế+màn hình, `agent`), `meeting`(2×1.3, kèm ghế), `plant`, `coffee`, `shelf`(2×0.5), `sofa`(2×1), `whiteboard`(2×0.3), `lamp`(0.5×0.5), `rug`(3×2, `flat`), `window`, `clock`, `art`(`img`), `logo`(`img`) — 4 loại cuối `layer:'wall'`: `rot:0` treo tường sau (dọc x tại y=0), `rot:1` tường trái (dọc y tại x=0). Đồ `floor`: `rot` 0/1 đổi chiều w↔d.

### 4.4 Layout (Feature → mọi người)
```js
getLayout() → L   // cache; tính lại khi config/members/agents đổi (invalidateLayout())
L = {
  rooms: [{ id, name, x, y, w, d, floor, wall, members:[agentId], door:{x,y} }],   // tuyệt đối
  items: [{ id, type, room, wx, wy, w, d, rot, agent, img, def }],                // def = FURNITURE[type]
  seat(agentId) → {x,y}|null          // chỗ ngồi ở bàn
  subSpot(agentId, k) → {x,y}         // chỗ đứng subagent thứ k cạnh bàn sếp
  meetingSeats(roomId) → [{x,y}]      // ghế quanh bàn họp của phòng
  spots(type, roomId?) → [{x,y}]      // điểm đứng trước đồ đạc (coffee, plant, shelf...)
  roomOf(agentId) → roomId, door → {x,y} (cửa phòng đầu), bounds → {minX,minY,maxX,maxY}
}
```

### 4.5 Animation → scene/Design
```js
animStep(now, dt, L, meeting)   // gọi 1 lần/frame; cập nhật trạng thái nội bộ (Map tái sử dụng, không cấp phát lớn)
animPos(id) → {x,y}|null        // vị trí hiện tại (đã đi bộ) của agent/subagent
animPose(id) → pose             // object tái sử dụng, Design chỉ đọc
pose = { act:'sit'|'stand'|'walk', step:0..1, face:1|-1, bob:px,
         arms:'idle'|'type'|'raise'|'wave'|'up'|'carry'|'point'|'talk'|'cup', armT:0..1,
         point?:{dx,dy}, mood:'none'|'happy'|'sad', alpha:0..1 }
furnitureFx(item, now) → fx     // fx = { screen:0..1, screenColor?, sway:-1..1, steam:0..1, open:0..1, clock?:{h,m,s} }
roomFx(room, now) → { doorOpen:0..1 }
drawFlights(now, L)             // phong bì/hồ sơ bay giữa các agent, cửa cho người ngoài
drawLighting(L, now)            // phủ sáng ngày/đêm theo giờ thật (theme.light ghi đè) + quầng sáng màn hình/đèn
```

### 4.6 Design → scene
```js
PALETTE, colorOf(id) → css color   // phải phân tán màu tốt (hiện p0..p5 cùng màu tím!)
shade(hex, f), mix(a, b, k), icon(name) → '<svg ...>' (inline, currentColor, 18px)
  // tên icon tối thiểu: users palette layout plus trash rotate room merge split image zoom-in zoom-out fit filter sun moon close check
poly, box, label(x, y, text, color), drawBubble(sx, sy, text, kind)   // kind: 'normal'|'alert'
drawRoomShell(room, t, rfx)       // sàn, 2 tường sau, chân tường, cửa (rfx.doorOpen)
drawFurniture(item, t, fx, img)   // img: HTMLImageElement|null cho art/logo
mascotTraits(agent, override) → { hair, top, acc, skin, colors }   // xác định theo id + agentType
drawMascot(x, y, agent, pose, t, opt) → { sx, sy, hx, hy, r }
  // opt = { small, avatar: HTMLImageElement|null, traits, dim:bool }; hx,hy = đỉnh đầu để đặt bong bóng; r = bán kính hit
```
CSS class Feature được dùng (Design định nghĩa): `.card .panel .panel h4 .row .btn .btn-icon .btn.on .chip .chip.on .tile-grid .tile .muted .danger`. Ô nhập/nút cao ≥ 30 px; các card mở cùng hàng (`#members`, `#detail`, panel của Feature) dùng **cùng `top` và cùng `height`**.

### 4.7 Pipeline `draw(t)` (30-scene, Feature)
1. Resize canvas theo DPR, clear, `hits.length = 0`, kiểm tra empty state.
2. `L = getLayout()`; camera = vừa khung × `ft_zoom` + `ft_pan` (Feature).
3. `meeting = meetingSet(now)`; `animStep(now, dt, L, meeting)`.
4. Mỗi phòng (sắp theo `x+y`): `drawRoomShell(room, t, roomFx(room, now))`, rồi đồ `layer:'wall'` và `'flat'` của phòng.
5. Đồ `floor` + người (agent & subagent, vị trí `animPos`) gộp 1 mảng tái sử dụng, sắp theo độ sâu (`x+y` tâm) → `drawFurniture(...)` / `drawMascot(...)`; agent bị lọc → `opt.dim=true`. Scene đẩy `hits`.
6. Nét đứt subagent → sếp (scene).
7. `drawFlights(now, L)`.
8. `drawLighting(L, now)`.
9. `drawBubble` + `label` (trên cùng, không bị tối).
10. Vòng chọn; `drawEditOverlay(L)` khi đang ở chế độ Sắp xếp.
11. `requestAnimationFrame(draw)`.

Ngân sách: `draw()` ≤ 4 ms trung bình với 12 agent + 30 đồ đạc. Không tạo Map/array mới mỗi frame ngoài vài mảng nhỏ tái sử dụng; gradient/Path2D tĩnh thì cache.

---

## 5. Brief từng agent

### 5.1 Design-Agent
**Mục tiêu:** văn phòng trông "có hồn": nhân vật đa dạng, nội thất đủ bộ, UI toolbar/card gọn và nhất quán.
**File:** `00-base.css`, `00-body.html`, `15-theme.js`, `20-render.js`, `22-world.js`, `25-mascot.js`, `dev/fixture-design.office`, `dev/out/design-*.js`.
**Việc:**
1. `PALETTE` (ấm, dễ nhìn trên nền tối/sáng của Orca); sửa `colorOf` dùng FNV-1a + bước hue 137,5° để 6 agent liền nhau khác màu rõ.
2. `icon(name)`: ~16 icon SVG inline (stroke `currentColor`), dùng cho toolbar và panel.
3. Toolbar: nhóm [tên] | [Thành viên, màu Sàn/Tường] | `#tools` | status; nút = icon + chữ, `title` tiếng Việt, cao ≥ 30 px. Card chi tiết, panel, chip, tile-grid (class mục 4.6). Card cùng hàng cao bằng nhau.
4. `mascotTraits` + `drawMascot`: đầu/tóc (5 kiểu), áo (6 màu từ palette, `agentType` quyết định kiểu áo: claude/codex/gemini/khác), phụ kiện (kính, tai nghe, mũ, khăn), 4 tông da; vẽ đúng mọi `pose.act`/`pose.arms`/`mood`/`face`/`step` (chân bước theo `step`, tay gõ phím theo `armT`); subagent nhỏ, đơn giản hơn; `opt.avatar` → ảnh tròn thay mặt; `opt.dim` → mờ.
5. `FURNITURE` + `drawFurniture` cho đủ 13 type mục 4.3, dùng `fx` (màn hình sáng theo `fx.screen`, cây nghiêng theo `fx.sway`, hơi cà phê `fx.steam`, kim đồng hồ `fx.clock`). `drawRoomShell`: sàn, tường, chân tường, cửa mở theo `rfx.doorOpen`.
6. `drawBubble` đẹp hơn (đuôi bong bóng, `kind:'alert'` viền đỏ).
**Tự kiểm tra:** `node build.mjs && node dev/shot.mjs design-all dev/fixture-design.office` (fixture có đủ trạng thái, ≥3 `agentType`, 2 subagent, `config.furniture` liệt kê đủ 13 type). Để xem từng pose khi Animation chưa xong: `dev/out/design-poses.js` ghi đè tạm `animPose` (định nghĩa lại hàm trong script phụ — chỉ trong shot, không trong `src/`). Chụp thêm `node dev/shot.mjs design-compat` (fixture cũ).
**Xong khi:** build sạch; 3 ảnh trên không lỗi status; 6 agent fixture cũ khác màu; mọi type đồ đạc nhận ra được; nút ≥ 30 px.

### 5.2 Animation-Agent
**Mục tiêu:** nhìn là biết agent đang làm gì, đang tương tác với ai, mà không tốn CPU.
**File:** `35-anim.js`, `dev/fixture-anim.office`, `dev/out/anim-*.js`.
**Việc:**
1. Trạng thái nội bộ `an_rec: Map<id,{x,y,tx,ty,dist,prevState,ev,evT,idleT,...}>` tái sử dụng; xoá bản ghi agent đã biến mất.
2. Đi bộ tốc độ đều ~1,6 ô/s (thay easing mũ), `step` theo quãng đường, `face` theo hướng; đường thẳng (ponytail: chưa né đồ đạc).
3. Theo trạng thái: `working` ngồi gõ phím; `blocked` đứng giơ tay vẫy; `waiting` ngồi ngả, giơ tay chậm; chuyển sang `done/success` → ăn mừng 2 s (`arms:'up'`, nhảy, `mood:'happy'`); `failure` → gục 3 s (`mood:'sad'`). Chỉ kích hoạt khi **thấy chuyển trạng thái** sau frame đầu (mở file không làm mọi người ăn mừng).
4. Rảnh (`done`/`waiting` > 20 s): đi tới `L.spots('coffee')`, cầm cốc (`arms:'cup'`) 8 s rồi về bàn. Có hàng đợi đơn giản: tối đa 2 người tại máy.
5. Họp: thành viên trong `meeting` đi tới `L.meetingSeats(room)`; người gửi tin mới nhất của thread `arms:'talk'`.
6. Tin nhắn (`live.messages`, tuổi < `FLY_MS`): người gửi `dispatch/handoff` cầm hồ sơ (`carry`) rồi chỉ tay (`point` về phía người nhận); người nhận vẫy chào khi phong bì tới; tin từ/đến người ngoài đi qua cửa → `roomFx.doorOpen`. Subagent mới xuất hiện đi vào từ cửa tới `L.subSpot`.
7. `furnitureFx`: màn hình sáng + nhấp nháy dòng code khi chủ bàn `working`, đỏ nhấp nháy khi `blocked`, tối khi khác; cây đung đưa (pha theo id); đồng hồ giờ thật; hơi cà phê khi có người đứng.
8. `drawLighting`: theo giờ địa phương — ngày (7–17h) không phủ; bình minh/hoàng hôn phủ ấm; đêm phủ xanh đậm alpha ≈ 0,35, sau đó vẽ quầng `lighter` tại màn hình sáng và đèn. `config.theme.light` ghi đè.
**Tự kiểm tra:** fixture có tin `ageMs` 500–5000, 1 thread họp, 1 agent vừa chuyển `done`. Chụp ở nhiều thời điểm: `node dev/shot.mjs anim-1s dev/fixture-anim.office 1280 760 1000`, rồi `... 4000`. Đêm: `dev/out/anim-night.js` đặt `office.config.theme.light='night'`. Đo hiệu năng: `dev/out/anim-perf.js` đo trung bình `draw` qua 300 frame và ghi vào `#status` → đọc trên ảnh.
**Xong khi:** ảnh thấy rõ đi bộ (chân lệch), gõ phím, giơ tay, ăn mừng, họp, cà phê, đêm/ngày; `draw` ≤ 4 ms; không lỗi status.

### 5.3 Feature-Agent
**Mục tiêu:** người dùng tự bày văn phòng, chia phòng, gắn ảnh, điều hướng — an toàn với file cũ và với worker đang ghi.
**File:** Bước 0 (`build.mjs`, chuyển code), `10-core.js`, `12-ui.js`, `30-scene.js`, `40-layout.js`, `45-edit.js`, `50-rooms.js`, `55-images.js`, `50-feature.css`, `50-panels.html`, `90-boot.js`, `worker.test.mjs`, `dev/fixture-feature.office`, `dev/out/feature-*.js`.
**Việc (theo thứ tự ưu tiên):**
1. Bước 0 (mục 2).
2. `normalizeConfig` + `getLayout`/`defaultLayout` theo mục 4.2/4.4; file cũ ra hình như baseline.
3. Commit an toàn: `ft_markDirty()` → debounce 400 ms, tối đa 1 applyEdit đang bay; khi `onDocument` tới lúc đang dirty/kéo thì **giữ config cục bộ**, chỉ nhận `live`. Mọi tham chiếu đồ đạc/phòng theo `id`, không giữ object.
4. Chế độ **Sắp xếp** (nút trong `#tools`, tắt khi `readOnly`): kéo bàn/đồ đạc (snap 0,5 ô, giới hạn trong phòng; đồ `wall` chạy dọc tường), bảng đồ đạc (`tile-grid` từ `FURNITURE`, bấm rồi bấm sàn để đặt), Delete/nút Xoá, R/nút Xoay, Esc thoát. `drawEditOverlay`: lưới, khung chọn, bóng mờ khi kéo, đỏ khi va chạm.
5. **Phòng** (panel): thêm, đổi tên, màu sàn/tường, w/d (ô số), xoá (thành viên về phòng đầu), gán thành viên, **Ghép** (B vào A: chuyển thành viên + đồ đạc, A nới rộng `w += B.w`, dịch đồ của B), **Tách** (chọn thành viên → phòng mới đặt bên phải), **Chia theo workspace** (1 phòng/workspace). Phòng mới đặt cạnh nhau, cách 1 ô.
6. **Ảnh**: `pickImage(maxPx) → Promise<dataURL>` (input file + dán + kéo-thả), `imageOf(id)` (cache `HTMLImageElement`), `pruneImages()`; dùng cho logo, tranh (`art`), avatar.
7. Zoom (bánh xe, quanh con trỏ, 0,5–3× so với vừa khung), pan (kéo nền khi không ở chế độ Sắp xếp), nút Vừa khung; lọc trạng thái bằng chip (Tất cả/Đang làm/Cần duyệt/Chờ bạn/Xong) → agent ngoài lọc vẽ mờ. Hit-test và kéo thả dùng `screenToWorld`.
8. Card agent thêm nút: Chuyển phòng (select), Ảnh đại diện / Xoá ảnh, Đổi kiểu nhân vật (xoay vòng `config.mascot[id]`), Rời văn phòng (bỏ khỏi `members`). Nút `theme.light` (Tự động/Ngày/Đêm) trên toolbar.
9. `worker.test.mjs`: thêm assert config mới đi qua `mergeLive` nguyên vẹn. Chạy `node worker.test.mjs`.
10. (Nếu còn giờ) thông báo `notifications.show` khi thành viên chuyển sang blocked/waiting.
**Tự kiểm tra:** `node dev/shot.mjs feature-rooms dev/fixture-feature.office` (2–3 phòng, đồ đạc, 1 ảnh data: nhỏ); `dev/out/feature-edit.js` bật chế độ Sắp xếp + chọn 1 đồ; `dev/out/feature-drag.js` giả lập mousedown/move/up rồi in `config.furniture` vào `#status`; `node dev/shot.mjs feature-compat` (fixture cũ) và với `templates/empty.office`.
**Xong khi:** file cũ hiển thị đúng và **không** bị ghi gì nếu không chỉnh bố cục; kéo thả ra đúng 1 applyEdit mỗi lần thả; ghép/tách/chia phòng đúng; ảnh hiện và bị chặn khi quá cỡ; `node worker.test.mjs` → ok.

---

## 6. Phối hợp

**Thứ tự:** Bước 0 (Feature, tuần tự) → 3 agent song song → tích hợp.

**Chạy song song khi thiếu hàm của nhau:** Bước 0 đã tạo stub cho mọi hàm hợp đồng trong file của chủ sở hữu, nên build luôn chạy được.
- Design chưa có pose thật → dùng `dev/out/design-poses.js` ghi đè `animPose` chỉ khi chụp.
- Animation chưa có mascot mới → stub hiện tại vẫn vẽ được `act/bob/arms:'raise'`; kiểm tra phần còn lại bằng vị trí/hiệu ứng.
- Animation chưa có layout nhiều phòng → `getLayout()` từ Bước 0 đã có `seat/meetingSeats/spots/door`; `spots('coffee')` trống thì Animation bỏ qua đi cà phê (bắt buộc chịu được mảng rỗng).
- Feature chưa có `FURNITURE` đủ type → stub catalog Bước 0 có `desk, meeting`; Feature viết bảng đồ đạc đọc động từ `FURNITURE`, type lạ → `drawFurniture` vẽ hộp xám.

**Tích hợp (Orches hoặc Feature làm cuối):**
1. Lấy file mới nhất của cả 3 (không cần merge vì không chung file).
2. `node build.mjs` (kiểm tra cú pháp/trùng tên).
3. Chụp: `final-compat` (`dev/fixture.office`), `final-design`, `final-anim`, `final-feature`, và `templates/empty.office`; đọc ảnh, status không có "Lỗi:".
4. `node worker.test.mjs` (Feature chạy trong phiên, Orches chạy lại lúc tích hợp).
5. Rà: tiếng Việt, nút ≥ 30 px, card cùng hàng cao bằng nhau, đo `draw` ≤ 4 ms.
6. Người dùng thử trong Orca thật: chọn file ảnh (hộp chọn file có mở được trong sandbox không), kéo thả khi worker đang ghi.

**Rủi ro → xử lý**
| Rủi ro | Xử lý |
|---|---|
| Trùng tên global giữa các file làm hỏng cả trang | Tiền tố `ds_/an_/ft_`; build kiểm tra bằng `vm.Script`. |
| Lệch hợp đồng (pose/fx/layout) | Hợp đồng đóng băng, chỉ thêm trường tuỳ chọn; bên đọc có mặc định. |
| Exception trong rAF làm đứng hình, chụp headless không thấy lỗi | try/catch trong `draw` + `window.onerror` → `#status`. |
| Worker ghi `live` trong lúc kéo thả → mất thay đổi/xung đột | Giữ config cục bộ khi dirty; retry conflict có sẵn trong `commit`; tham chiếu theo id. |
| Vượt 60 edit/10 s | Commit lúc thả chuột, debounce 400 ms, đổi màu chỉ commit ở `change`. |
| Hộp chọn file bị sandbox chặn | Dán / kéo-thả ảnh; ghi rõ cho người dùng. |
| File phình to vì ảnh → worker parse/ghi chậm mỗi 2 s | Thu nhỏ + webp, trần 1,5 MB, prune ảnh mồ côi. |
| Hoạt cảnh tốn CPU | Một rAF, Map tái sử dụng, cache gradient, đo ≤ 4 ms. |
| Bước 0 kéo dài làm chặn 2 agent kia | Giới hạn: chỉ di chuyển code + stub, không thêm tính năng; quá 20 phút → Orches nhận làm nốt. |
| Tường phòng trước che sai người phòng sau | ponytail: phòng xếp theo hàng ngang mặc định; phòng không ở hàng đầu vẽ vách thấp 20 px. |

---

## 7. Yêu cầu bổ sung của người dùng (ưu tiên CAO, áp dụng cho Design + Animation, Feature hỗ trợ)

Nguyên văn: *"thiết kế tuân theo mô hình 2.5D, phong cách mascot dễ thương, với nhiều kiểu tính cách phụ thuộc vào agent (vui vẻ, tức giận, lầm lì, hóm hỉnh, cợt nhả, buồn bã, thiếu sức sống, mưu mô,... ít nhất 15 loại tính cách riêng biệt), thiết kế phải cực mượt mà, tạo cảm giác như nhân vật meme nổi trên mạng hiện nay"* và *"chuyển động… phải cực smooth, ví dụ nhân vật đập bàn thì bàn phải nảy tưng lên, hiệu ứng va chạm mạnh ở điểm đập tay, âm thanh và hình ảnh không lệch; ném tài liệu vào tường xong pạch nảy ra giấy rơi lả tả xuống đất; agent đưa tài liệu và agent khác nhận lấy… các điểm chạm, các hiệu ứng phải ăn khớp"*.

### 7.1 Phong cách (Design)
- 2.5D isometric giữ nguyên. Mascot **chibi**: đầu ≈ 55% chiều cao, thân tròn, mắt to bóng (2 điểm sáng), viền ngoài 2 px tối màu, màu phẳng + 1 lớp đổ bóng mềm, má hồng. Biểu cảm phóng đại kiểu meme (mắt lườm nửa mí, gân tức, giọt mồ hôi, mắt lấp lánh, đường u ám, mây mưa nhỏ…).
- **Nhân vật gốc tự thiết kế.** KHÔNG vẽ lại / nhái nhân vật meme có thật (Pepe, Doge, Wojak, Cheems, Among Us…): chỉ lấy *tinh thần* biểu cảm phóng đại.
- Mượt: mọi hình vẽ theo `devicePixelRatio`, khử răng cưa, đường cong (bezier/arc) thay vì hình khối thô; squash & stretch theo `pose.squash`; chuyển động phụ (tóc/khăn/ăng-ten lắc trễ theo `pose.lag`).

### 7.2 Tính cách — ≥ 15 loại (Design sở hữu dữ liệu ngoại hình, Animation sở hữu hành vi)
`PERSONALITIES` (Design, `25-mascot.js`) — mảng ≥ 15 phần tử `{ id, vi, eyes, brows, mouth, blush, idleExpr, accent }`, tối thiểu:
`cheerful` (vui vẻ), `grumpy` (tức giận / cáu kỉnh), `stoic` (lầm lì), `witty` (hóm hỉnh), `cheeky` (cợt nhả), `sad` (buồn bã), `lethargic` (thiếu sức sống), `scheming` (mưu mô), `anxious` (lo âu), `smug` (tự mãn), `chaotic` (hỗn loạn), `diligent` (chăm chỉ), `dramatic` (làm quá), `sleepy` (buồn ngủ), `zen` (bình thản), `nerdy` (mọt sách), `hyper` (tăng động).
`personalityOf(agent)` (Design) → id: `config.mascot[agent.id].personality` nếu có, ngược lại băm `agent.id` (ổn định). Feature thêm ô chọn tính cách trên card agent (ghi `config.mascot[id].personality`).
Biểu cảm `pose.expr` (Animation đặt, Design vẽ cho MỌI tính cách): `neutral happy laugh angry rage sad cry tired sleep smug scheme shock focus proud`. Tính cách quyết định biểu cảm mặc định và mức độ phản ứng.

### 7.3 Hoạt cảnh có điểm chạm (Animation sở hữu, Design vẽ theo)
Mọi hoạt cảnh là **timeline keyframe theo thời gian thực (dt)**, easing (easeOutBack, spring, anticipation → action → follow-through). Mỗi hoạt cảnh có **marker `contact`**: tại đúng frame đó, trong CÙNG một lần gọi, Animation kích hoạt đồng thời: (1) xung lực cho đồ vật bị chạm (`furnitureFx(item).bounce/squash/tilt` theo lò xo tắt dần), (2) hiệu ứng va chạm tại **toạ độ điểm chạm** (vòng sóng, tia, hạt, rung camera nhẹ), (3) âm thanh `sfx(name, {pan, gain})`. Toạ độ điểm chạm do Animation quyết định và truyền cho Design qua `pose.reach = {x, y, z, hand:'L'|'R'}` → Design vẽ cánh tay **chạm đúng** điểm đó (không đoán).
Hoạt cảnh tối thiểu, **kích hoạt từ sự kiện thật** (chuyển trạng thái / tin nhắn), mức độ theo tính cách:
- `blocked` (cần duyệt): grumpy/dramatic/chaotic → **đập bàn**: tay giơ cao (anticipation) → đập xuống mặt bàn; bàn + màn hình + cốc nảy lên rồi lắc tắt dần; vòng va chạm + bụi ở điểm tay; "BỤP". Tính cách khác: giơ tay vẫy / gõ ngón tay / thở dài.
- `failure`: vò giấy → **ném vào tường** theo cung parabol → "pạch" va chạm tường (bẹp + vòng) → bật ngược → **giấy vụn rơi lả tả** (hạt xoay, đung đưa theo gió, rơi chậm) → nằm trên sàn mờ dần 20 s. sad/lethargic → gục đầu xuống bàn, mây mưa.
- `success`: ăn mừng theo tính cách (nhảy, đấm tay, nhấp cà phê tự mãn, xoay ghế, pháo giấy).
- Tin `dispatch/handoff/worker_done/merge_ready` giữa 2 thành viên cùng phòng: người gửi cầm tài liệu đi tới người nhận → đưa tay ra → người nhận đưa tay đón → **tài liệu chuyển tay đúng khoảnh khắc hai tay chạm** (contact) → "sột" → ai về chỗ nấy. Khác phòng / người ngoài: qua cửa (cửa mở, tiếng cửa).
- `question`: đi tới bàn người kia, vỗ vai (contact) → người kia quay lại.
- Họp: ngồi quanh bàn họp, cử chỉ nói; `escalation` + tính cách nóng → đập bàn họp (bàn họp nảy).
- Rảnh: cà phê (tiếng rót, hơi nước), vươn vai, ngủ gật (sleepy/lethargic, chữ Z), tán gẫu ở máy cà phê khi ≥ 2 người cùng rảnh (agent ↔ agent), nghịch điện thoại.
- Môi trường ↔ môi trường: gió từ cửa sổ làm cây và giấy trên sàn lay; cửa mở → luồng gió đẩy giấy vụn; đồng hồ tích tắc; đèn bàn/ màn hình hắt sáng lên mặt nhân vật ban đêm; hơi nước máy cà phê.
- Mỗi agent tối đa 1 hoạt cảnh lớn tại một thời điểm, còn lại xếp hàng; không phát hoạt cảnh cho trạng thái có sẵn lúc mở file.

### 7.4 Âm thanh (Animation, file mới `src/37-sfx.js`)
- Tổng hợp bằng **Web Audio API** (oscillator + noise buffer + envelope), KHÔNG file ngoài: `thump/slam, paper-crumple, whoosh, splat, paper-rustle, swish (đưa tài liệu), tap (vỗ vai), door, pour, pop (ăn mừng), sigh-ish, typing (rất nhỏ), tick`.
- `sfx(name, {pan?: -1..1 theo vị trí màn hình, gain?})` phát **ngay trong frame có contact** (`audioCtx.currentTime`, `latencyHint:'interactive'`) → hình và tiếng khớp. Giới hạn đồng thời ≤ 8 voice, typing gom nhóm.
- Mặc định **tắt** (chính sách autoplay cần thao tác người dùng). Nút `#sound` trong toolbar (Design thêm vào `00-body.html`, icon `sound`/`mute`); Animation cung cấp `sfxBind()` gắn sự kiện nút; Feature gọi `sfxBind()` trong `90-boot.js`. Âm lượng giữ trong bộ nhớ. Chưa kiểm chứng âm thanh trong iframe sandbox của Orca → lỗi thì nút hiện trạng thái tắt, không văng lỗi.

### 7.5 Bổ sung hợp đồng (chỉ THÊM trường tuỳ chọn, mục 4 vẫn giữ)
- `pose` += `expr`, `squash` (−0.3..0.3), `lean` (rad), `lag` (−1..1), `reach?:{x,y,z,hand}`, `holding?: 'doc'|'cup'|'ball'|'phone'|null`, `fx?: 'sweat'|'vein'|'sparkle'|'gloom'|'zzz'|'rain'|null`.
- `drawMascot` trả thêm `hand:{x,y}` (px thế giới của bàn tay đang dùng) — để Animation kiểm tra khớp khi chụp.
- `fx` (furnitureFx) += `bounce` (px nảy lên), `squash`, `tilt` (rad); `drawFurniture` áp dụng cho cả đồ trên bàn (màn hình, cốc).
- Animation thêm `animCamera() → {dx, dy}` (rung camera); Feature áp vào camera trong `draw()` bước 2. `drawFlights(now, L)` vẽ luôn hạt (giấy vụn, bụi, vòng va chạm, pháo giấy) — không đổi pipeline.
- `personalityOf`, `PERSONALITIES` (Design); `sfx`, `sfxBind` (Animation).
- Ngân sách `draw()` nâng lên ≤ 6 ms (12 agent, 30 đồ đạc, ≤ 300 hạt). Hạt dùng pool cố định, không cấp phát mỗi frame.

### 7.6 Tự kiểm tra bổ sung
- Design: `dev/out/design-personas.js` dựng lưới 17 tính cách × 4 biểu cảm (ghi đè `members/animPose` chỉ khi chụp) → `node dev/shot.mjs design-personas dev/fixture-design.office 1600 1000`. Phải nhận ra từng tính cách khác nhau.
- Animation: script chụp từng pha của 1 hoạt cảnh bằng cách cố định `performance.now`/thời gian (`dev/out/anim-slam-*.js`): trước va chạm, đúng frame va chạm (tay chạm mặt bàn, bàn bắt đầu nảy, vòng va chạm tại tay), sau 300 ms (bàn đang nảy). Tương tự ném giấy (bay, chạm tường, giấy rơi) và đưa tài liệu (hai tay chạm, tài liệu đổi chủ). Log thời điểm `sfx()` và thời điểm contact vào `#status` → phải trùng frame.

### 7.7 Hoạt cảnh theo VIỆC ĐANG LÀM — đa dạng, ngẫu nhiên, theo tính cách (bổ sung lần 2)
Nguyên văn: *"hoạt cảnh gắn với sự việc đang làm, và thể hiện theo nhiều cách đa dạng, có tính ngẫu nhiên và phụ thuộc 1 phần vào tính cách (VD: agent lầm lì sẽ hạn chế hành động quá khích); đang đọc thì là giở sách tìm kiếm, tra cứu bằng máy tính, internet; đang làm là gõ phím pạch pạch, ghi chép; đang suy nghĩ thì là hành động đang nghĩ (cắn bút / bút gác tai, vắt chân lên bàn, xoay xoay ghế…)"*.

**Hoạt động (activity) suy từ dữ liệu thật** `state` + `tool` (Animation):
| Activity | Điều kiện | Biến thể (chọn ngẫu nhiên có trọng số) |
|---|---|---|
| `read` | working + Read/Grep/Glob/LS/NotebookRead | lật sách tìm (lật trang), cuộn màn hình đọc, lấy sách ở kệ (`spots('shelf')`), dò ngón tay trên giấy |
| `web` | working + WebSearch/WebFetch/mcp__* | tra trình duyệt (màn hình kiểu web), cầm điện thoại tra, nheo mắt sát màn hình |
| `write` | working + Edit/Write/MultiEdit/NotebookEdit | **gõ phím pạch pạch** (tay nhanh, tiếng phím), ghi chép sổ tay bằng bút, gõ + liếc giấy |
| `run` | working + Bash | gõ lệnh rồi khoanh tay chờ / ngả người nhìn màn hình / gõ ngón tay lên bàn |
| `delegate` | working + Task/Agent | gọi điện / vẫy subagent / chỉ tay |
| `think` | working + không có tool, **hoặc** tool không đổi > 12 s (heuristic, chưa kiểm chứng dữ liệu `ps` có cập nhật toolName giữa các lượt) | cắn bút, bút gác tai, chống cằm, vắt chân lên bàn, xoay ghế, nhìn trần, gãi đầu, gõ bút lên bàn |
| `blocked/waiting/done/idle` | như 7.3 | như 7.3 |

**Ngẫu nhiên có kiểm soát:** RNG có seed theo `agent.id` (mỗi agent khác nhịp, không đồng loạt); đổi biến thể mỗi 8–20 s với chuyển cảnh mượt (blend pose 300–500 ms), không lặp lại biến thể vừa dùng; có "micro-action" xen kẽ (uống nước, vươn vai, liếc người bên cạnh).
**Tính cách quyết định trọng số + cường độ:** mỗi tính cách có `intensity` 0..1 và trọng số biến thể. Ví dụ: `stoic/zen` intensity thấp → không vắt chân, không xoay ghế, không đập bàn, gõ phím đều; `hyper/chaotic` → xoay ghế, gõ cực nhanh, đập bàn; `lethargic/sleepy` → chậm, ngả người, ngáp; `nerdy/diligent` → ưu tiên sách, ghi chép; `scheming` → xoa tay, cười gian khi đọc; `cheeky` → vắt chân, xoay bút. Hành động quá khích (đập bàn, ném giấy) chỉ khi `intensity ≥ 0.6` (tính cách khác dùng biến thể nhẹ: thở dài, gục đầu, lắc đầu).

**Bổ sung hợp đồng (chỉ thêm trường tuỳ chọn):**
- `pose.act` += `'lean'` (ngả ghế), `'feetUp'` (vắt chân lên bàn), `'spin'` (xoay ghế, kèm `pose.chairRot` rad).
- `pose.arms` += `'book'` (cầm sách mở, `pose.page` 0..1 = lật trang), `'write'` (bút + sổ), `'chin'` (chống cằm), `'scratch'` (gãi đầu), `'phone'`, `'penMouth'`, `'penEar'`, `'fold'` (khoanh tay), `'mouse'`, `'tapPen'`.
- `pose.look` = `'screen'|'book'|'up'|'side'|{dx,dy}` (hướng mắt); `pose.speed` 0..2 (Design dùng cho tốc độ tay gõ nếu tự tính chu kỳ).
- `pose.activity` (chuỗi, để debug/hiển thị) — Feature có thể hiện trong card ("Đang đọc tài liệu", "Đang suy nghĩ"…).
- `furnitureFx(desk)` += `screenMode: 'code'|'doc'|'web'|'term'|'off'` để màn hình hiển thị đúng loại việc.
- Âm thanh: `typing` theo nhịp tay (mỗi lần ngón chạm phím có contact nhỏ → click), `page` (lật sách), `pen` (sột soạt), `chair` (xoay ghế kẽo kẹt nhẹ).

## 8. Quy trình phối hợp qua kho trạng thái (bắt buộc)
Xem `dev/team/`. `STATE.md` (mỗi vai cập nhật dòng của mình ở mỗi mốc), `decisions.md` (L1, nối thêm; REQ gửi vai khác qua đây, Orches trả lời), `<vai>.md` (L2: phản tư mỗi mốc ≤ 3 dòng, danh sách artifact, handoff khi xong). Bộ nhớ phân tầng: L0 PLAN → L1 decisions → L2 <vai>.md → L3 ngữ cảnh riêng (không dùng để truyền thông tin cho vai khác). Chỉ đọc ghi chú vai khác ở mốc (bắt đầu, mỗi mốc, trước handoff). Tối đa 2 vòng REQ/ANSWER mỗi vấn đề rồi Orches quyết. Báo cáo cuối trong chat ngắn, trỏ tới khối handoff.

---

## 9. VÒNG 2 — Phong cách theo ảnh thiết kế + mascot theo bộ mẫu (L0 mới, đóng băng trong vòng)

Tài liệu tham chiếu (người dùng cung cấp, đọc bằng Read): `Screenshot from 2026-11-27 09-44-18.png` (ảnh thiết kế) và thư mục `mascot sample/` (10 ảnh; bảng tổng hợp: chạy lại lệnh ghép ảnh nếu cần). Người dùng yêu cầu **"follow tuyệt đối theo phong cách thiết kế / mức độ chi tiết"** của ảnh thiết kế và **"thiết kế lại các mascot theo các nhân vật trong mascot sample"**.

### 9.1 Phân tích ảnh thiết kế (Design làm theo, Feature dựng layout mặc định theo)
- **Góc nhìn:** isometric từ góc trước-trái, nhìn cao. Cả văn phòng là **một khối sàn (slab) dày ~14 px**, mép tối, lơ lửng trên nền navy rất tối (`#0b1018`–`#101723`). Không có trần. Tường trước bị cắt (cutaway).
- **Bảng màu:**
  - Nền và bóng tối: `#05060e #0b1018 #101723 #151824`.
  - Tường và vách: than xám `#221e26 #282938 #2f3750 #423d4a`.
  - Sàn: bê tông xám ấm đậm `#3a3d44`–`#57484e`, có thảm sẫm hơn dưới cụm bàn.
  - Điểm nhấn ấm: gỗ `#8f7c89` → nâu cam (bàn họp, kệ sách), ánh đèn vàng `#ffcf8a`.
  - Điểm nhấn lạnh: màn hình xanh `#3d7bff`/cyan, cửa sổ thành phố đêm xanh tím có chấm vàng.
  - Cây xanh đậm `#2f5d3a`. Sofa xanh rêu `#3f6b46`.
- **Vật liệu và ánh sáng:**
  - Mỗi mặt khối có gradient: mặt trên sáng nhất, mặt trái trung bình, mặt phải tối. Mép trên có viền highlight 1 px.
  - Bóng đổ mềm dưới mọi đồ vật (ellipse/polygon mờ). AO (vệt tối) ở chân tường và dưới gầm bàn.
  - Đèn ấm (đèn tường, đèn cây, đèn bàn) có quầng radial `lighter`. Màn hình hắt sáng xanh xuống mặt bàn và lên mặt nhân vật.
  - Ban đêm là mặc định.
- **Vách kính:**
  - Phòng họp và mép ngoài văn phòng là kính trong suốt: fill rgba trắng xanh rất nhạt (alpha 0,06–0,12).
  - Khung nhôm đen dày 3–4 px, chia ô đứng. Vài vệt phản chiếu chéo trắng mờ.
  - Có cửa kính có tay nắm. Đồ vật phía sau kính vẫn thấy được, hơi tối.
- **Khu vực (layout mặc định):**
  1. Cụm bàn làm việc giữa phòng: bàn đôi đối diện có vách ngăn thấp. Mỗi chỗ có **2 màn hình** viền đen, màn hình sáng xanh có dòng code, bàn phím, chuột, cốc, cây nhỏ trên bàn. Ghế công thái học đen có chân sao 5 bánh.
  2. Phòng họp sau vách kính: bàn gỗ dài, 6 ghế, bảng ghim trên tường, đèn thả ấm, cây góc.
  3. Góc lounge: sofa xanh, bàn tròn gỗ, thảm, tranh và đèn tường ấm.
  4. Tường có kệ sách gỗ nhiều ngăn: sách màu, chậu cây, hộp.
  5. Cửa sổ kính lớn trên tường phải: thành phố đêm (khối nhà, chấm đèn vàng, gradient xanh tím).
  6. Nhiều cây lớn lá rời trong chậu trắng/xám ở các góc và dọc kính. Kệ thấp cạnh kính.
- **Mức chi tiết:** cao. Mỗi bàn có ≥ 5 đồ nhỏ (2 màn hình, phím, chuột, cốc/cây/giấy). Lá cây vẽ từng chiếc. Sách có gáy màu. Ghế có tựa, đệm và chân sao.
- **KHÔNG** sao chép logo hoặc chữ "Agent Office" và biểu tượng xanh lá của ảnh. Mascot robot trong ảnh **không** dùng; mascot lấy theo 9.2.

### 9.2 Mascot theo bộ mẫu — nhân vật GỐC lấy cảm hứng (bắt buộc)
Bộ mẫu có nhân vật có bản quyền (Pepe the Frog, Chiikawa, Loopy, Bubu & Dudu, nhân vật trứng bác thảo vẽ tay). **Không vẽ lại các nhân vật đó**: không cùng tạo hình đặc trưng, không cùng phối màu nhận diện, không tên. Thay vào đó vẽ **các loài vật gốc** mang đúng tinh thần, biểu cảm meme, nét vẽ dễ thương kiểu sticker. Nét viền nâu sẫm, mềm, hơi run tay. Màu pastel phẳng + 1 lớp bóng. Thân tròn mập, đầu to.

`SPECIES` (Design, ≥ 10 loài):
- `dog`: chó lông vàng lười, mắt híp, dáng "relax". Cảm hứng ảnh 0.
- `frog`: ếch xanh tròn, mí mắt nặng, miệng nhỏ. KHÔNG môi dày kiểu Pepe. Ảnh 1.
- `chihuahua`: nâu sẫm, mắt lồi to bóng, tai dựng. Ảnh 2.
- `pig`: heo hồng, kính râm tròn gọng mảnh, mặt ngầu. Ảnh 3.
- `mochi`: cục bột trắng tròn, má hồng, mắt chấm. Không tai và bờm kiểu Chiikawa. Ảnh 4.
- `beaver`: hải ly nâu cam, răng cửa to, mặt gian. KHÔNG màu hồng như Loopy. Ảnh 5.
- `bear`: gấu, hai biến thể màu kem và nâu, đi cặp được. Ảnh 6.
- `screamcat`: mèo trắng đốm đen, miệng há hét, mắt nhắm tịt. Ảnh 7.
- `smugcat`: mèo cam, mắt lim dim cười đểu. Ảnh 8.
- `blob`: cục xanh xám tròn, khóc tuôn nước mắt. Đặt tạo hình mới, không lấy nhân vật vẽ tay ảnh 9.

**Tính cách → loài mặc định:**
| Tính cách | Loài |
|---|---|
| lethargic, zen, sleepy | dog |
| sad | blob |
| anxious, dramatic | chihuahua |
| smug, cheeky | pig |
| scheming | beaver |
| cheerful, hyper | mochi |
| diligent, nerdy | bear |
| chaotic, grumpy | screamcat |
| witty | smugcat |
| stoic | frog |

`config.mascot[id].species` ghi đè. Feature thêm ô chọn loài trên card. Mỗi loài vẽ đủ 14 `expr` và mọi pose ở 7.5/7.7. Biểu cảm phóng đại theo đúng ảnh mẫu: mắt lồi khi `shock/anxious`, há hét khi `rage`, lim dim khi `smug`, nước mắt tuôn khi `cry`.

### 9.3 Hiệu năng (bắt buộc vì chi tiết tăng)
- **Feature:** bake lớp tĩnh vào offscreen canvas: khối sàn, tường, cửa sổ, đồ `layer:'wall'` và `'flat'`, thảm. Chỉ vẽ lại khi layout, theme, zoom hoặc kích thước đổi. Mỗi frame chỉ `drawImage` lớp đó rồi vẽ đồ `floor` + người theo độ sâu. Thêm HUD hiệu năng bật/tắt bằng `Ctrl+Shift+D`: ms/frame trung bình, fps. Người dùng dùng HUD này để đo trong Orca thật.
- **Design:**
  - Cache sprite cho phần tĩnh của mascot (đầu + mặt theo `(species, colorKey, expr, face, small)`) và cho đồ đạc tĩnh (cây, kệ sách, sofa) theo `(type, rot, zoomBucket)`, vẽ bằng `drawImage`.
  - Phần động (tay, chân, prop, tail/ear) vẽ trực tiếp.
- Ngân sách: `draw()` ≤ 6 ms với 12 nhân vật + 40 đồ đạc trên máy có GPU.

### 9.4 Hợp đồng bổ sung (chỉ thêm trường tuỳ chọn)
- Design: `SPECIES[id] = { vi, parts: { ears?:'flop'|'up'|'round'|null, tail?:'curl'|'flat'|'thin'|null }, palette }`. `mascotTraits(...).species`. `speciesOf(agent)`.
- `pose` += `tail` (−1..1 vẫy), `ear` (−1..1 cụp/dựng), `blink` (0..1). Animation đặt. Design vẽ, mặc định 0.
- `FURNITURE` thêm: `glass` (vách kính 1 ô, `w:1,d:0.1`, `rot` đổi chiều; có biến thể cửa `door:true`), `coffeeTable`, `bookshelf` (kệ cao nhiều ngăn; `shelf` cũ vẫn giữ), `pendant` (đèn thả, `layer:'wall'`, phát sáng), `floorLamp`, `cityWindow` (cửa sổ lớn thành phố đêm, `layer:'wall'`), `pinboard` (bảng ghim), `planter` (kệ thấp có cây), `partition` (vách ngăn thấp giữa bàn đôi), `desk` có `monitors: 2`.
- `drawRoomShell` vẽ khối sàn dày + tường than + AO. `theme.glass: true` (mặc định) cho mép trước là lan can kính thay vì không có gì.
- Feature: `defaultLayout()` mới theo 9.1 (cụm bàn đôi, phòng họp kính, lounge, kệ sách, cửa sổ thành phố, cây). File cũ đã có `furniture` thì giữ nguyên. File cũ không có `furniture` thì dùng layout mới.

### 9.5 Việc còn mở từ vòng 1 (giao luôn)
- Animation: **né đồ đạc khi đi** (lưới 0,5 ô, A* nhỏ, cache theo layout version). Sửa người bị máy cà phê che. Tai và đuôi chuyển động phụ theo loài (`pose.tail/ear/blink`). Cảnh môi trường theo ảnh: đèn thả lắc nhẹ, phản chiếu kính lướt chậm, đèn thành phố nhấp nháy, cây lay.
- Feature: điểm đứng máy cà phê nằm trong sàn. `notifications.show` khi thành viên chuyển sang blocked/waiting (thử tham số `{title, body}`; lỗi thì tắt êm, ghi decisions). HUD hiệu năng (9.3).
- Design: sprite cache (9.3).

### 9.6 Tự kiểm tra vòng 2
- Design: `design2-env.png` (layout mặc định, đêm, so sánh cạnh ảnh thiết kế: tự ghép 2 ảnh cạnh nhau bằng script phụ rồi Read). `design2-species.png`: lưới 10 loài × 6 biểu cảm. `design2-compat.png`: fixture cũ.
- Animation: `anim2-path.png` (overlay đường đi né bàn), `anim2-tail.png`, `anim2-env.png`. Đo hiệu năng.
- Feature: `feature2-layout.png`, `feature2-static.js` (in số lần bake lớp tĩnh trong 300 frame vào `#status`, phải ≤ 1 khi không đổi gì), `feature2-hud.png`.

### 9.7 Vòng chỉnh (sau tích hợp vòng 2) — Orches so `design2-compare.png` / `final2-compat.png` với ảnh thiết kế
Lệch còn lại (ưu tiên theo thứ tự):
1. **Tỷ lệ và mật độ:**
   - Ảnh thiết kế có phòng vừa khít nội dung, bàn và nhân vật chiếm phần lớn khung hình.
   - Hiện tại phòng quá rộng và trống, nhân vật nhỏ và dồn cục giữa phòng.
   - Feature: `defaultLayout` co kích thước phòng theo số thành viên (không chừa khoảng trống lớn). Chia thành viên vào nhiều cụm bàn đôi (≤ 4 người/cụm, cụm cách nhau 2 ô lối đi), rải như ảnh: 2–3 cụm + 1 bàn đơn sát kính. Khi mở file, camera vừa khung nội dung (bounds đồ đạc + người), không vừa khung cả phòng rỗng.
   - Design: tăng tỷ lệ mascot so với bàn ×1.3. Bàn và màn hình phải đọc rõ: màn hình cao hơn đầu nhân vật đang ngồi một chút, như ảnh.
2. **Nhãn tên chồng nhau, che bàn:**
   - Mặc định chỉ hiện nhãn khi hover, khi được chọn, hoặc khi agent `blocked/waiting`.
   - Nhãn còn lại thu thành chấm màu nhỏ dưới chân.
   - Khi nhiều nhãn cùng hiện, đẩy nhãn tránh chồng bằng dịch dọc đơn giản.
   - Feature sở hữu logic hiện/ẩn và hover. Design sở hữu hình nhãn và chấm.
3. **Lan can kính đè đồ sát mép:**
   - Design: tách lan can kính phía trước thành `drawFrontRail(room)`.
   - Feature: gọi `drawFrontRail` sau khi vẽ người và đồ `floor`, trước bong bóng. Lan can phía trước là kính mờ nên vẽ đè là đúng chiều sâu.
   - Hoặc: Feature không đặt đồ trong 1 ô sát mép trước.
4. **Ô màu toolbar:** khi theme chưa đặt, hiện màu mặc định đêm `#5d535b` / `#4a4552` (REQ của Design). Owner: Feature.
5. **Chi tiết động trong sprite đầu bị đóng băng** (lấp lánh, mắt xoáy): Design vẽ các chi tiết động ngoài sprite, như nước mắt.

### 9.8 Vòng chỉnh 2 — độ sáng và khung hình (so `dev/out/final3-compare.png`)
1. **Tổng thể tối hơn ảnh tham chiếu.** Trong ảnh: nội thất sáng ấm; sàn bê tông xám ấm sáng; tường xám nâu ấm; nhiều vùng sáng vàng hắt từ đèn thả, đèn tường, đèn cây xuống sàn; màn hình xanh sáng rõ. Chỉ nền ngoài văn phòng là tối.
   - Animation (`drawLighting`): giảm lớp phủ đêm *bên trong* sàn. Phủ navy chỉ mạnh ở nền ngoài. Thêm vũng sáng ấm lớn trên sàn dưới mọi nguồn đèn. Màn hình hắt xanh rõ hơn.
   - Design: sáng màu sàn/tường mặc định đêm lên khoảng +25% luminance, ngả ấm. Mặt trên đồ đạc có highlight rõ hơn.
2. **Khung hình rộng:** văn phòng chiếm khoảng 60% khung, ảnh tham chiếu lấp gần kín. Feature: camera vừa khung nội dung với lề nhỏ (≤ 4%) và zoom ban đầu tối đa tới mức nội dung chạm lề. Sau khi sửa bug sticky config.
Tự kiểm tra: ghép ảnh cạnh ảnh tham chiếu, `*4-compare.png`.

### 9.9 Giao diện co giãn + thanh nổi kính mờ (yêu cầu người dùng, ưu tiên CAO)
Nguyên văn: *"fix move tab to split, khi ô bé quá mất luôn 1 số nút (như nút âm lượng), căn giữa các thanh bar trong cửa sổ, lơ lửng ở giữa trông như hiệu ứng kính mờ trên iphone"*.
- **Không được mất nút ở bất kỳ kích thước nào.** Kiểm tra ở các khổ 1280, 900, 640, 420, 320 px rộng và 300 px cao, vì người dùng kéo tab sang split.
- **Thanh trên:**
  - Canvas tràn toàn khung (inset 0). Toolbar thành viên thuốc nổi căn giữa phía trên: `top:10px; left:50%; translate(-50%)`, `max-width: calc(100% - 16px)`.
  - Kính mờ kiểu iOS: `backdrop-filter: blur(18px) saturate(170%)`, nền `rgba(28,30,38,0.42)`, viền `1px rgba(255,255,255,0.14)`, viền trên highlight `rgba(255,255,255,0.22)`, bo 16 px, đổ bóng mềm.
- **Thanh dưới:** `#ft-view` (lọc + zoom) nổi căn giữa phía dưới, cùng kiểu kính mờ.
- **Nhật ký và card:** cùng kiểu kính mờ. Nhật ký thu gọn được.
- **Co giãn** dùng container query (`container-type:inline-size`), không JS:
  - ≥ 900 px: nút có chữ.
  - 560–900 px: chỉ icon, chữ đưa vào `title`.
  - < 560 px: thanh tự **xuống dòng (flex-wrap, căn giữa)** thành 2–3 hàng, vẫn đủ mọi nút. Tên văn phòng thu ngắn (ellipsis). Status thu thành chấm + `title`.
  - Nút ≥ 30 px. Nút loa luôn hiện.
- **Phân việc:**
  - Design sở hữu `00-base.css`/`00-body.html`: định nghĩa class `.glass` và `.floatbar`, áp cho `#bar`, card, `#log`.
  - Feature sở hữu `50-feature.css`/`12-ui.js`: áp `.glass .floatbar` cho `#ft-view` và các panel của Feature; bỏ định vị riêng xung đột; đảm bảo hit-test và kéo nền không bị thanh nổi chặn sai; panel mở ra không vượt khung khi cửa sổ nhỏ (`max-height: calc(100% - 120px)`, cuộn được).
- **Tự kiểm tra:** chụp 5 khổ (`dev/shot.mjs <tên> <fixture> <w> <h>`), ghép thành 1 ảnh `ui-sizes.png`; mọi nút phải thấy được ở mọi khổ.

### 9.10 Bỏ nét đứt + mascot khối 2.5D/3D (yêu cầu người dùng)
Nguyên văn: *"bỏ cái thiết kế nối tương tác giữa các agent đi (đường nét đứt, trông không chuyên nghiệp); các thiết kế mascot đang là 2D, chuyển thành 2.5D hoặc 3D theo như ảnh mẫu thiết kế (screenshot)"*.

**A. Bỏ mọi đường nối** (Feature, `30-scene.js`): bỏ nét đứt subagent → sếp, và mọi đường nối giữa agent. Quan hệ giao việc chỉ thể hiện bằng vị trí (subagent đứng sau ghế sếp) và hoạt cảnh (đưa tài liệu, phong bì bay). Card chi tiết vẫn liệt kê subagent.

**B. Mascot khối (Design, `25-mascot.js`).** Tham chiếu là nhân vật trong ảnh thiết kế: khối mập kiểu đồ chơi vinyl, nhìn **góc 3/4 isometric** đúng phối cảnh phòng, ngồi quay vào màn hình. Giữ 10 loài và tính cách, chỉ đổi cách dựng hình:
- **Khối:**
  - Đầu và thân là khối tròn/hộp bo góc có thể tích: mặt trên sáng, mặt trước trung bình, mặt bên tối.
  - Dùng gradient cầu/trụ theo **một hướng sáng thống nhất với phòng**: đèn ấm phía trên-trái, viền sáng lạnh (rim light) xanh từ màn hình phía trước.
  - Có AO ở cổ, nách, dưới cằm. Bóng đổ mềm xuống ghế và sàn.
  - Tai, mõm, đuôi, chân tay là khối riêng có bóng.
  - Bỏ viền nâu dày kiểu sticker. Nếu cần viền thì 1 px tối hơn màu khối, như ảnh render.
- **Mặt:** vẫn biểu cảm meme, nhưng mắt và miệng nằm **trên mặt cong** của đầu. Dịch và co theo hướng nhìn: ở góc 3/4, mắt xa hẹp hơn mắt gần. Mắt bóng có highlight phản chiếu.
- **4 hướng** theo phối cảnh isometric: `pose.dir` = `'SE'|'SW'|'NE'|'NW'`.
  - SE/SW: thấy mặt.
  - NE/NW: thấy lưng/gáy, như các nhân vật ngồi quay vào màn hình trong ảnh.
  - Chỉ cần vẽ 2 hướng (SE, NE), 2 hướng còn lại lật gương.
  - Ngồi ở bàn quay về hướng màn hình. Đi bộ quay theo hướng đi.
- **Tỷ lệ:** chunky, đầu ≈ 45–50% chiều cao, như ảnh.
- **Hiệu năng:** sprite cache theo `(species, colorKey, expr, dir, small)`. Ngân sách giữ nguyên.

**C. Hướng nhân vật** (Animation, `35-anim.js`): đặt `pose.dir`.
- Ngồi: hướng về màn hình của bàn. Bàn `facing` 1 (màn hình ở −y so với ghế) → `NE`/`NW`. Bàn `facing` −1 → `SE`/`SW`. Chọn trái/phải theo vị trí so với tâm bàn.
- Đi bộ: theo vector vận tốc.
- Tương tác (đưa tài liệu, vỗ vai, họp): quay mặt về phía đối phương.
- Đặt cả `pose.face` (±1) để tương thích. Design ưu tiên `dir` khi có.

**Tự kiểm tra:** `design5-compare.png` ghép ảnh thiết kế cạnh bản render (cận cụm bàn có người ngồi quay lưng và quay mặt); `design5-species.png` 10 loài × 4 hướng × 3 biểu cảm.

### 9.11 Độ nhận diện mascot (yêu cầu người dùng: "follow tuyệt đối các nhân vật cung cấp")
Quyết định của Orches:
- Nhân vật có bản quyền (Pepe, Chiikawa, Loopy, Bubu & Dudu, nhân vật trứng bác thảo vẽ tay) vẫn KHÔNG vẽ lại.
- Các meme là **con vật thật** (ảnh chụp) thì bám sát tuyệt đối biểu cảm, màu lông, tỷ lệ mặt.
- Thêm tính năng để người dùng tự đưa ảnh của mình làm mascot.

**Design (cùng lúc với 9.10B, mascot khối 3/4).** Nghiên cứu kỹ từng ảnh trong `mascot sample/`, mỗi loài phải nhận ra ngay khi đặt cạnh ảnh:
- `chihuahua` (ảnh `d31ce98b…`): lông nâu sô-cô-la, mắt lồi rất to bóng ướt hướng hơi lệch nhau, tai to dựng nghiêng, mõm ngắn, mũi đen, miệng cười nhăn mép, cằm nhỏ.
- `pig` (`images (1)`): heo con hồng nhạt có lông tơ, kính râm tròn đen gọng mảnh vàng đồng, mũi hếch hồng đậm có 2 lỗ rõ, tai nhỏ cụp, vẻ mặt "ngầu".
- `screamcat` (`images.jpeg`): mèo trắng có mảng lông đen trên đỉnh đầu như tóc, mắt nhắm tịt hình cung, miệng há cực to hồng, lưỡi hồng, ria trắng. Đây là biểu cảm mặc định của loài này.
- `smugcat` (`meme-meo-cuoi-5`): mèo cam mặt to bè, mắt lim dim nửa mí nhìn xuống, mép nhếch cười đểu, má phúng phính, vằn cam đậm trên trán.
- `dog` (`5c4ae3c6…`): chó vàng lông xù, mắt híp, tai cụp dài, dáng uể oải "relax" (ngồi bệt, nằm bồn tắm, cầm bảng). Chỉ lấy tinh thần; không chép nét vẽ của hoạ sĩ.
- `frog`, `mochi`, `beaver`, `bear`, `blob`: giữ thiết kế gốc hiện tại (nguồn là nhân vật có bản quyền).
Chụp `design6-fidelity.png` ghép từng ảnh mẫu (con vật thật) cạnh loài tương ứng ở góc 3/4 và mặt chính diện.

**Feature: "Ảnh làm mascot".**
- `config.skins = { [speciesId|agentId]: imageId }`. Ảnh lấy qua `pickImage` có sẵn: chọn file, dán, kéo-thả. Giữ alpha (PNG/WebP), cạnh dài ≤ 256 px.
- UI: trên card agent thêm nút "Ảnh làm nhân vật" (gán cho agent) và nút "Áp cho cả loài" (gán theo loài); thêm nút "Bỏ ảnh".
- Hợp đồng: `drawMascot` nhận `opt.skin` (HTMLImageElement). Khi có skin, Design vẽ ảnh như billboard đứng trên chân nhân vật, kèm bóng đổ, nhún (`pose.bob`, `squash`), lật theo `face`/`dir`, mờ khi `dim`. Bong bóng, nhãn và các lớp `fx` (mồ hôi, gân, zzz, nước mắt) vẫn vẽ chồng lên như thường. Ghế và bàn phím vẫn vẽ.
- Giới hạn ảnh chung 1,5 MB giữ nguyên. Ảnh không ai dùng thì bị dọn.
Chụp `feature-skin.png` dùng một ảnh PNG giả có alpha do bạn tự vẽ bằng canvas. Không dùng ảnh trong `mascot sample/` cho fixture.

### 9.12 Độ mượt và chân thực của chuyển động (người dùng báo trong Orca thật, ưu tiên CAO)
Nguyên văn: *"các animation cứ giật giật, thô và không có cảm giác thật; ví dụ gõ phím phải ngồi vào bàn, mặt hướng vào máy tính, tay gõ lên bàn phím"*.

**Feature: loại bỏ khựng (jank).**
- Đo `max` và p95 frame time trong HUD (`Ctrl+Shift+D`), không chỉ trung bình.
- Kiểm tra mỗi lần doc tới chỉ đổi `live` (worker ghi ~2 s/lần): KHÔNG được `invalidateLayout`, không bake lại lớp tĩnh, không dựng lại lưới A*, không xoá sprite cache. `L.ver` chỉ tăng khi config, members hoặc kích thước đổi.
- `JSON.parse` doc lớn và dựng lại DOM panel chỉ làm khi panel đang mở và dữ liệu đổi.
- rAF: `dt` clamp ≤ 50 ms; khi tab ẩn thì không tích luỹ.
- Script chứng minh: 600 frame có 3 lần doc `live` mới, ghi max/p95 vào status.

**Animation: chuyển động mềm, có quán tính.**
- Mọi trường số của `pose` đi qua bộ làm mượt lò xo tới hạn (critically damped spring theo `dt`). Không trường nào được nhảy cóc.
- Đổi `arms`/`act`/biến thể → crossfade ≥ 250 ms qua `pose.blend`. Hướng `dir` khi đi đổi mượt: xoay qua hướng trung gian, giữ tối thiểu 150 ms.
- Đi bộ: tăng tốc và giảm tốc (ease-in/out ~0,3 s). Nhịp bước khớp quãng đường (không trượt chân). Thân nhún 2 lần/chu kỳ. Lúc đến chỗ: kéo ghế → ngồi xuống (0,5 s). Lúc rời đi: đứng dậy (0,4 s).
- **Gõ phím:**
  - Ngồi tại ghế, `dir` quay vào màn hình, thân nghiêng về trước ~8°, đầu hơi cúi, mắt nhìn màn hình (thỉnh thoảng liếc bàn phím).
  - **Hai bàn tay đặt trên bàn phím**: `pose.reach` cho tay phải, thêm `pose.reach2` cho tay trái, toạ độ thế giới trên mặt bàn phím của bàn đó.
  - Ngón gõ: mỗi tay nhấp lên–xuống 2–4 px ở tần số 6–10 Hz, lệch pha giữa hai tay, có quãng nghỉ ngẫu nhiên. Mỗi lần ngón chạm phím là một contact nhỏ: phím lún (`fx.keys`) + tiếng click.
  - Gõ nhanh hay chậm theo tính cách (`pose.speed`).
- Các activity khác cũng dùng `reach`/`reach2` để tay chạm đúng: chuột, sách, sổ, cốc, điện thoại.
- **Bằng chứng:** dựng `dev/out/filmstrip.js` (cố định thời gian từng bước 1/60 s, chụp canvas mỗi 3 frame thành lưới 4×6 trong 1 ảnh). Mỗi cảnh một ảnh: gõ phím, đi rồi ngồi xuống, đổi biến thể. Nhìn filmstrip phải thấy chuyển tiếp liên tục, không nhảy.

**Design: tay và tư thế ngồi (gộp vào 9.10B).**
- Cánh tay 2 đoạn có khuỷu (IK 2 xương) tới `reach`/`reach2`, bàn tay úp lên phím.
- Nhân vật ngồi trên ghế, sau mép bàn, đúng phối cảnh. Hướng NE thấy lưng và hai tay vươn tới bàn phím. Hướng SW thấy mặt, màn hình che một phần ngực.
- Bàn phím trên bàn đủ to để thấy tay đặt lên. Phím lún theo `fx.keys`.
- `drawMascot` hỗ trợ `pose.reach2` (tuỳ chọn) và `pose.lean` theo trục nhìn.

---

## 10. VÒNG 3 — Chuyển phần vẽ sang 3D thật (WebGL / Three.js)  — L0 mới, đóng băng trong vòng

Lý do: người dùng yêu cầu độ chân thực như ảnh render (`Screenshot from 2026-11-27 09-44-18.png`): đường cong, bóng đổ mềm, góc cạnh, phản chiếu, ánh sáng, nhất là đồ vật. Canvas 2D vẽ tay không đạt được. Đã kiểm chứng: Three.js r186 có sẵn tại `<một dự án local có sẵn node_modules>/node_modules/three` (MIT, có `examples/jsm` gồm `RoundedBoxGeometry`, `UnrealBloomPass`, `GTAOPass`/`SSAOPass`, `OutputPass`, `RoomEnvironment`); esbuild tại esbuild có sẵn trong `node_modules` của dự án local đó; Chrome headless render WebGL2 với `--use-angle=swiftshader --enable-unsafe-swiftshader`. CSP của frame không chặn WebGL.

### 10.1 Kiến trúc
- **Giữ nguyên:** worker, document channel, sticky config, UI DOM (toolbar, panel, card, log), `getLayout()` L, logic trạng thái/hoạt cảnh/âm thanh của Animation (`animStep`, `animPose`, `animPos`, `sfx`). `pose` vẫn là hợp đồng giữa logic và hình.
- **Thay:** phần vẽ canvas 2D của scene → Three.js. Overlay 2D trong suốt chồng trên canvas WebGL để vẽ bong bóng, nhãn, chấm (dùng lại `drawBubble/label/labelDot` của Design, toạ độ chiếu từ 3D).
- **Fallback:** nếu không tạo được WebGL2 thì chạy renderer 2D cũ (giữ nguyên các file 2D, không phát triển thêm).
- **Build:**
  - Mã 3D là ES module trong `src3d/*.mjs`. Vendor Three vào `vendor/three/` (chỉ phần cần: `build/three.module.js` + các addon dùng + LICENSE).
  - `build.mjs` gọi esbuild bundle `src3d/main.mjs` thành IIFE minified, gán `window.O3D`, chèn **trước** các script `src/*.js` trong `editor/index.html`.
  - Tìm esbuild theo đường dẫn trên, cho phép ghi đè bằng biến môi trường `ESBUILD`.
- **`dev/shot.mjs`:** dùng cờ swiftshader thay `--disable-gpu`; thêm tham số chờ đủ để shader biên dịch.

### 10.2 Phong cách 3D (theo ảnh)
- Camera orthographic isometric (xoay 45°, nghiêng ~35°), giữ zoom/pan/vừa khung hiện có.
- `ACESFilmicToneMapping`, sRGB, môi trường IBL nhẹ (`RoomEnvironment` + PMREM) cho phản chiếu.
- Bóng: `PCFSoftShadowMap`, ánh trăng/ambient xanh lạnh + đèn ấm (point/spot) có bóng ở đèn thả/đèn cây.
- Hậu kỳ: GTAO hoặc SSAO, `UnrealBloom` nhẹ cho màn hình/đèn, `OutputPass`.
- **Bậc chất lượng tự động** theo frame time: tắt AO → giảm shadow map → tắt bloom. Ngân sách ≤ 8 ms/frame trên GPU.
- Vật liệu PBR có texture thủ tục vẽ bằng canvas (không tải file):
  - bê tông sàn có vân và đốm, gỗ có vân, vải sofa;
  - kim loại khung đen nhám;
  - kính `MeshPhysicalMaterial` (transmission/roughness thấp, có phản chiếu);
  - màn hình emissive có dòng code động;
  - cửa sổ thành phố đêm emissive.
- Đồ vật bo góc thật (`RoundedBoxGeometry`), độ chi tiết như ảnh:
  - ghế công thái học 5 chân bánh xe;
  - bàn có 2 màn hình chân đế, bàn phím (từng hàng phím), chuột, cốc, cây nhỏ;
  - kệ sách nhiều cuốn màu;
  - cây lá instanced;
  - đèn thả có chao phát sáng.

### 10.3 Mascot 3D
- Mô hình kiểu đồ chơi vinyl dựng từ primitive mềm (sphere/capsule/rounded box) với khung xương phân cấp: `root → hips → torso → head (ears, tail theo SPECIES.parts) ; shoulderL/R → upperArm → forearm → hand ; legs`.
- Vật liệu nhựa mờ có highlight.
- **Mặt meme** = texture canvas dán lên mặt trước đầu (decal/plane cong). Vẽ lại theo `expr` và loài, cache theo `(species, expr)`. Giữ nguyên tinh thần các loài vòng 2 và yêu cầu 9.11 (bám sát meme con vật thật; không vẽ lại nhân vật có bản quyền).
- `config.skins`: billboard sprite 3D (plane hướng camera) có bóng đổ.
- Tay IK 2 xương tới `pose.reach`/`reach2` (toạ độ thế giới ô → đổi sang 3D). Hướng theo `pose.dir`. Ngồi đúng ghế.

### 10.4 Quy ước toạ độ (dùng chung)
- Ô `(x, y)` của L → thế giới 3D `(X = x, Z = y)`, `Y` là chiều cao.
- 1 ô = 1 đơn vị. Chiều cao: bàn 0,75; ghế ngồi 0,45; tường 2,6; mascot ngồi đầu ở ~1,05.
- Hàm chung (Feature): `tileTo3(x, y, z) → THREE.Vector3`, `worldToScreen(v3) → {x, y}` cho overlay, `pick(px, py) → {kind:'agent'|'item'|'floor', id, tile}`.

### 10.5 Quyền sở hữu file
| File | Chủ | Nội dung |
|---|---|---|
| `build.mjs`, `dev/shot.mjs`, `vendor/three/*` | Feature | Bước 0; sau đó đóng băng. |
| `src3d/main.mjs`, `src3d/engine.mjs` | Feature | Renderer, camera, hậu kỳ, bậc chất lượng, overlay, pick, đồng bộ scene graph theo L (tạo/cập nhật/huỷ theo id), vòng lặp gọi `animStep` + rig. Export `window.O3D = { init, frame, ... }`. |
| `src3d/materials.mjs`, `src3d/furniture.mjs`, `src3d/mascot.mjs`, `src3d/faces.mjs` | Design | `makeMaterials(theme)`; `buildItem(item, mats) → Object3D` (+ `userData.fx(fx)` để Animation áp nảy/sáng); `buildMascot(agent, traits, mats) → rig` với `rig.joints`; `drawFace(ctx, species, expr, t)`. |
| `src3d/rig.mjs`, `src3d/fx3d.mjs`, `src3d/lighting.mjs` | Animation | `applyPose(rig, pose, dt)` (IK, spring đã có từ `animPose`), particle/phong bì/giấy vụn 3D (instanced), ánh sáng ngày/đêm toàn cục + hiệu ứng môi trường (đèn lắc, kính glint, đèn thành phố). |
| `src/*.js` cũ | như cũ | Scene 2D chỉ còn là fallback. `30-scene.js` (Feature) chọn renderer. |

### 10.6 Bước 0 (tuần tự, Feature, trước khi chạy song song)
1. Vendor Three + build esbuild + IIFE `window.O3D` + shot swiftshader.
2. `engine.mjs`: renderer, camera iso, hậu kỳ, overlay, pick, đồng bộ L.
3. **Stub** mọi hàm của Design/Animation ở file của chủ sở hữu: hộp xám theo kích thước đồ đạc; mascot = capsule màu `colorOf` có hướng; `applyPose` đặt vị trí từ `animPos`.
4. Hiển thị fixture cũ ở 3D với hộp xám + capsule; bong bóng, nhãn, chọn, kéo thả, zoom/pan, lọc chạy như trước. Fallback 2D khi ép tắt WebGL.
5. Chụp `step3d-0.png` và `step3d-fallback.png`, đo ms/frame, báo Orches.

### 10.7 Kho đồ khi Sắp xếp + chia khu theo project (yêu cầu người dùng)
**A. Kho đồ (Feature).** Nguyên văn: *"khi nhấn sắp xếp, hiển thị kho dạng thanh ngang 1 dòng, có phân loại, có cuộn (mỏng, đồng thiết kế), kéo thả từ kho để sắp xếp đồ vật còn trong kho; với các đồ vật ở ngoài thì chỉ cần kéo thả trên giao diện"*.
- **Bố cục thanh kho:**
  - Khi bật Sắp xếp, hiện thanh kho kính mờ (`.glass .floatbar.bottom`) **1 dòng**, ngay trên thanh dưới hoặc thay chỗ thanh dưới trong lúc sắp xếp.
  - Đầu thanh: các chip phân loại `Bàn làm việc · Ghế & sofa · Cây · Đèn · Kính & vách · Tường & trang trí · Tiện ích` (máy cà phê, kệ, bảng…).
  - Thân thanh: dãy ô đồ vật **cuộn ngang**, thanh cuộn mảnh 4 px cùng tông kính, cuộn được bằng bánh xe chuột (dọc → ngang) và kéo.
- **Ô đồ vật:**
  - Mỗi ô là ảnh thu nhỏ 3D render thật từ `buildItem` (render offscreen một lần, cache dataURL), có tên tiếng Việt.
  - Số lượng còn trong kho: đồ đã xoá khỏi sàn quay về kho (+1). Catalog gốc không giới hạn (∞).
- **Đặt đồ mới:** kéo ô từ kho thả vào cảnh. Khi kéo hiện bóng mờ đồ 3D đúng chỗ (raycast sàn hoặc tường), đỏ khi va chạm, snap 0,5 ô, R để xoay trong lúc kéo. Thả là đặt (1 applyEdit). Thả ra ngoài cảnh thì huỷ.
- **Đồ đã đặt:** kéo thả trực tiếp trên cảnh như hiện có. Kéo thả ngược vào thanh kho hoặc bấm Delete thì đưa về kho.
- **Dữ liệu:** kho lưu trong `config.inventory = { [type]: count }` (tuỳ chọn, chỉ đồ đã xoá). Tương thích ngược.

**B. Chia khu theo project (Feature; worker đã có `live.agents[].wsId`).** Nguyên văn: *"các cli chung project thì trong cùng 1 phòng, các cli khác project thì tách ra (không nhất thiết cách nhau bởi tường hay cửa, chỉ tách working space, không ngồi chung khu), có 1 open space chung cho tất cả"*.
- **Mặc định** (khi chưa có `rooms`/`furniture` do người dùng tự sắp): MỘT sàn chung, chia thành:
  - **khu làm việc theo project**: mỗi `wsId` một khu, gom thành viên cùng project vào cụm bàn đôi của khu đó;
  - **một open space chung** cho tất cả: lounge, sofa, máy cà phê, kệ sách, phòng họp kính.
- **Phân tách khu bằng không gian, không dùng tường:**
  - lối đi 2 ô;
  - thảm riêng mỗi khu (màu thảm theo màu project);
  - kệ cây thấp hoặc vách ngăn thấp ở rìa khu nếu hợp;
  - **biển tên project** nhỏ đứng trên sàn ở đầu khu (Design vẽ `sign` nếu có, không thì Feature đặt label overlay).
- **Thứ tự khu:** theo số thành viên giảm dần, xếp lưới quanh open space. Thêm hoặc bớt thành viên thì khu co giãn theo.
- **Khi người dùng đã tự sắp** (`furniture` đã vật chất hoá): thành viên mới vào khu cùng `wsId` nếu có chỗ trống; không có thì mở khu mới ở rìa sàn. Không đụng đồ người dùng đã đặt.
- Panel Phòng: nút "Chia khu theo project" làm lại bố cục khu (hỏi xác nhận bằng nút 2 bước, không dùng `confirm()`).
- Subagent đi theo khu của sếp (cùng `wsId`).

Tự kiểm tra:
- `feature8-inventory.png`: thanh kho ở 3 khổ, đang kéo một ô vào cảnh.
- `feature8-zones.png`: fixture 3 project × 2–4 agent, thấy rõ 3 khu + open space, `Q=3`.
- Các điều kiện cũ (applyEdit, sticky, worker.test).

### 10.8 Mỗi agent và subagent một bàn riêng (yêu cầu người dùng)
Nguyên văn: *"mỗi agent/sub-agent phải là 1 bàn làm việc riêng tương ứng (hiện đang tụ hết ở bàn của agent orches)"*.
- **Feature (`40-layout.js` + engine):**
  - Subagent đang sống của mọi thành viên cũng được cấp **bàn riêng**, cùng khu project (`wsId`) và **liền cạnh bàn sếp**: cùng cụm, ghế kế bên hoặc cụm bàn mới sát bên.
  - Bàn của subagent sinh và mất theo vòng đời subagent khi bố cục là tự động.
  - Khi người dùng đã tự sắp: đặt vào chỗ trống gần bàn sếp nhất; subagent biến mất thì bàn đó không xoá khỏi config nhưng để trống.
  - `L.seat(subId)` trả chỗ ngồi của bàn đó.
  - Bỏ `subSpot` khỏi luồng mặc định; chỉ giữ làm fallback khi hết chỗ.
  - Nhãn bàn và card vẫn cho biết ai là sếp.
- **Animation (`35-anim.js`):** subagent dùng `L.seat(id)` như agent thường: đi tới bàn, ngồi, gõ phím hay đọc theo activity luân phiên. Hết việc (`done`) thì đứng dậy, đi ra cửa rồi biến mất mượt (fade).
- **Design (`mascot.mjs`):** subagent cùng tỷ lệ với agent hoặc nhỏ hơn rất ít (×0,9), có dấu hiệu nhận biết nhỏ: ăng-ten, hoặc huy hiệu cùng màu sếp. Không còn là nhân vật tí hon.

### 10.9 Vòng hoàn thiện (sau 0.5.0) — so `dev/out/feature9-zones-compare.png` với ảnh thiết kế
**Feature:**
1. **Khung hình mặc định như ảnh:**
   - Ảnh tham chiếu cắt sát, văn phòng tràn khung, nhân vật to rõ.
   - Mở file → camera vừa khung theo **cụm bàn + người** (không theo cả tường). Cho phép tường và lan can bị cắt ở mép.
   - Nút "Vừa khung" bấm lần 2 thì xem toàn cảnh.
   - Zoom tối đa nâng lên 6×.
2. **Hiệu năng thật:**
   - HUD thêm `renderer.info` (draw calls, triangles, textures, programs).
   - Tự hạ bậc chỉ khi p95 > 12 ms trong 3 s liên tục (tránh dao động). Tự nâng lại khi p95 < 6 ms trong 10 s.
   - Kiểm tra `editor/index.html` ≤ 1,2 MB sau đóng gói. Nếu vượt thì báo Orches.
3. `node pack.mjs` chạy sạch. `dist/` không chứa file dev.

**Design:**
1. Mũ và khăn khớp với loài tai to (chihuahua, dog): neo theo `SPECIES.parts`, tai xuyên qua mũ thì khoét hoặc dời.
2. Hiệu ứng gloom và rain đặt đúng trên đầu.
3. Kính: ở bậc 3 trên GPU thật dùng transmission (`MeshPhysicalMaterial`) có roughness nhẹ. Bậc thấp hơn giữ bản hiện tại. Headless chụp ở Q=3 nếu quá 60 s thì cho phép ghim bậc kính riêng bằng biến `GLASS=0`.
4. `def.thumbYaw` cho ảnh thu nhỏ kho: tranh, logo, cửa sổ, biển tên nhìn chính diện.
5. Tổng thể so ảnh thiết kế: tường sau có panel và ánh đèn hắt ấm như ảnh; tăng mật độ đồ nhỏ trên bàn (giấy, cây mini, cốc) theo seed.

**Animation:**
1. **Cân ánh sáng:**
   - Đèn sàn và đèn thả hiện quá chói (quầng trắng lớn). Giảm cường độ, quầng ấm vàng như ảnh.
   - Bloom chỉ ở chao đèn và màn hình.
   - Sàn không cháy sáng.
2. **Hoạt cảnh open space:**
   - Agent rảnh > 20 s thỉnh thoảng ra lounge ngồi sofa, lấy sách ở kệ, đứng cửa sổ ngắm thành phố. Trong phòng họp kính thì ngồi đúng ghế.
   - Có đường đi qua cửa kính phòng họp. Cửa mở khi đi qua.
3. Chụp ở `Q=3`: `anim10-lounge.png`, `anim10-light-compare.png` (ghép cạnh ảnh tham chiếu).

Mọi vai: kiểm lại các điều kiện cũ (applyEdit, sticky, worker.test, contact trùng frame) trước khi báo xong.

### 10.10 Phản hồi người dùng sau 0.5.0 (ưu tiên CAO)
Nguyên văn: *"thanh kho phải ngay dưới thanh tác vụ phía trên; ánh sáng phản chiếu trên kính phòng họp cứ di chuyển, phải cố định theo góc máy, khi xoay mới đổi; các line bị sharp quá, không mượt, tương phản chưa ổn; đèn trong ảnh là đèn trần chiếu xuống; biển khu nên gắn trên trần hoặc chỗ thông minh; các khu tách nhau bằng khu vực sáng tạo, khu cây xanh open space, khu trò chơi… tự sáng tạo theo văn phòng hiện đại cho GenZ nhưng cực kỳ chuyên nghiệp, cao cấp; tối ưu lại vì hơi lag"*.

1. **Thanh kho** (Feature): nằm ngay dưới thanh công cụ trên (`top: bar.bottom + 8px`), căn giữa, cùng kiểu kính mờ. Thanh dưới (lọc, zoom) vẫn ở dưới. Co giãn như 9.9.
2. **Phản chiếu kính cố định theo góc nhìn** (Animation, `lighting.mjs`):
   - Bỏ vệt glint chạy theo thời gian.
   - Phản chiếu chỉ phụ thuộc camera: dùng env map (PMREM) + `envMapIntensity`, hoặc vệt highlight tính từ hướng camera.
   - Chỉ đổi khi camera xoay hoặc pan. Đèn thành phố nhấp nháy giữ ở mức rất nhẹ, không làm vệt sáng di chuyển trên kính.
3. **Mượt nét + tương phản:**
   - Feature: khử răng cưa.
     - Bậc 3: MSAA 4× trên render target của composer (`samples: 4`).
     - Bậc 2: SMAA pass.
     - Bậc 1: FXAA pass.
     - Clamp pixel ratio ≤ 1,5 (bậc 3) / 1,25 (bậc 2) / 1 (bậc ≤ 1).
     - Tone mapping `AgXToneMapping` hoặc ACES, exposure qua `O3D.setLook({exposure, contrast, saturation})` (pass grading nhẹ: contrast + vignette rất nhẹ).
   - Animation: chọn giá trị look cho ngày/đêm khớp ảnh: đêm thì nền sâu, nội thất ấm, highlight không cháy.
   - Design: geometry cạnh bo (`RoundedBox` radius ≥ 0,02), không có mép răng cưa ở mặt bàn và màn hình.
4. **Đèn trần chiếu xuống như ảnh** (Design + Animation):
   - Design: thêm `downlight` (đèn âm trần tròn, đặt trên trần ảo, chỉ thấy vầng sáng) và `trackLight` (ray đèn treo dây mảnh) phía trên mỗi cụm bàn, mỗi khu chức năng và phòng họp.
   - Animation: `SpotLight` ấm chiếu xuống tạo vũng sáng mềm trên bàn và sàn. Chỉ 2–4 đèn đổ bóng, còn lại không bóng hoặc dùng texture vũng sáng (decal) để rẻ.
   - Đèn cây chỉ là phụ.
5. **Biển khu treo trần + khu chức năng** (Design vẽ, Feature bố cục):
   - Biển tên project là `hangingSign`: tấm acrylic mờ/kim loại treo bằng 2 dây mảnh từ trần ảo, chữ phát sáng nhẹ màu project, phía trên cụm bàn của khu. Bỏ biển đứng sàn.
   - Giữa các khu project là **khu chức năng** (Feature chọn theo số khu, xoay vòng), mỗi khu có thảm hoặc sàn riêng.
     - **Khu sáng tạo:** bảng trắng kính, ghế lười (beanbag), bàn đứng, bảng ghim.
     - **Khu xanh:** tường rêu (moss wall), bồn cây lớn, ghế băng gỗ.
     - **Khu giải trí:** bàn bi lắc hoặc bóng bàn, máy arcade tối giản, ghế sofa thấp.
     - **Quầy café/bar:** quầy đá, ghế cao, máy espresso.
     - **Phone booth:** buồng kính cách âm 1 người.
   - Phong cách GenZ nhưng **cao cấp**: vật liệu gỗ sồi, đá, kim loại đen nhám, vải nỉ. Màu trầm. Điểm nhấn neon rất tiết chế (1 dải mảnh). Không loè loẹt.
   - Design thêm các type: `beanbag, standingDesk, glassBoard, mossWall, bench, foosball, pingpong, arcade, barCounter, barStool, espresso, phoneBooth, hangingSign, downlight, trackLight, neonStrip`.
   - Agent rảnh dùng các khu này (Animation): chơi bi lắc 2 người, ngồi ghế lười, đứng quầy café, vào phone booth.
6. **Tối ưu (hơi lag), mỗi vai phần của mình:**
   - **Feature:**
     - GTAO nửa độ phân giải.
     - Bloom ở 1/2 hoặc 1/4 độ phân giải.
     - Shadow map 1024 ở bậc 2.
     - Gộp geometry tĩnh theo phòng (`mergeGeometries` theo material) thành vài draw call.
     - Frustum culling.
     - Cập nhật overlay 2D chỉ khi có thay đổi.
     - Đo trước/sau bằng `renderer.info` (draw calls, triangles) và ghi vào decisions.md.
   - **Design:**
     - Giảm segments (sphere ≤ 16×12, cylinder ≤ 12).
     - LOD cho mascot ở xa.
     - Dùng chung geometry và material.
     - Texture ≤ 512 px.
     - `instanceKey` cho mọi đồ lặp.
   - **Animation:**
     - Pool hạt nhỏ hơn.
     - Không tạo object mỗi frame.
     - Đèn động không đổ bóng.
     - Không gọi `markShadows` liên tục.
   - Mục tiêu: draw calls ≤ 150, triangles ≤ 300k cho 12 agent; HUD p95 trên GPU thật.

### 10.11 Phản hồi người dùng sau 0.6.0 (ưu tiên CAO)
Nguyên văn: *"các tab phân loại thanh kho phải nằm phía dưới các đồ vật thay vì bên trái; fix lỗi nhân vật đi xuyên đồ vật; các vùng nền ô đen thay vì nền gạch như bình thường (giới hạn các vùng project có border màu) → bỏ cái này, thay hết bằng vách kính, bên ngoài cửa có biển tên Project (chọn màu phù hợp cả Tối, Sáng, Tự động); buổi sáng sao vẫn bật đèn, chói quá, giảm chói chung đi"*.

1. **Thanh kho** (Feature): 2 hàng trong cùng thanh kính mờ. Hàng trên là dãy đồ vật cuộn ngang. **Hàng dưới là các tab phân loại**, căn giữa, chip nhỏ. Vẫn nằm dưới thanh công cụ trên, co giãn như 9.9.
2. **Khu project bằng vách kính** (Feature bố cục, Design vẽ):
   - BỎ thảm và viền màu của khu project. Sàn chung một loại.
   - Mỗi khu project được bao bởi **vách kính khung đen** (type `glass`, cao như vách phòng họp) có **một cửa kính** quay ra lối đi chung.
   - **Biển tên project gắn ngoài cửa**: type mới `doorSign`, tấm nhỏ gắn trên vách kính cạnh cửa, hướng ra lối đi. Bỏ `hangingSign` trên cụm bàn.
   - Màu biển: chữ và viền dùng màu project, **tự đọc rõ ở mọi chế độ sáng**:
     - Đêm: nền kính tối, chữ phát sáng nhẹ màu project.
     - Ngày: nền mờ sáng, chữ màu project đậm hơn (giảm độ sáng 25%, tăng tương phản ≥ 4.5:1).
     - Tự động: theo giờ.
     - Design dùng `lightLevel` (0 = ngày … 1 = đêm) do Animation cung cấp qua `O3D.lightLevel()` hoặc `theme.light`.
   - Khu chức năng giữa các khu project giữ nguyên (không vách, hoặc vách thấp tuỳ loại).
   - `L.items` của vách và cửa có cờ `door` cho tìm đường.
3. **Nhân vật đi xuyên đồ vật** (Animation, có Feature hỗ trợ):
   - Lưới A* phải lấy **footprint thật** của MỌI item trong `L.items`, kể cả các type mới ở 10.10 (beanbag, foosball, pingpong, arcade, barCounter, phoneBooth, mossWall, bench, standingDesk…) và vách kính. Item có `def.walk === true` (thảm, đèn trần, biển, đồ treo trần) thì không chặn.
   - Cửa (`door`) mở đường. Đích (ghế, sofa, máy) lấy ô đứng trước item, không xuyên.
   - Kiểm bằng overlay vẽ ô chặn + đường đi ở 3D (`anim11-path.png`): đi từ cửa tới bàn trong khu kính, tới quầy café, tới phone booth, không cắt qua item hay vách.
   - Agent đang ở chỗ bị chặn (do layout đổi) thì tìm ô trống gần nhất.
4. **Ánh sáng theo chế độ + giảm chói** (Animation, Feature):
   - **Ngày:**
     - TẮT đèn trần, đèn bàn, đèn cây (chao không phát sáng, không vũng sáng).
     - Ánh sáng chính là nắng qua cửa sổ (DirectionalLight ấm nhẹ, có bóng) + ambient trời.
     - Màn hình vẫn sáng nhưng yếu hơn.
   - **Hoàng hôn:** bật một phần.
   - **Đêm:** như hiện tại nhưng giảm cường độ.
   - **Giảm chói chung:**
     - Exposure thấp hơn.
     - Bloom threshold cao hơn, strength thấp hơn (chỉ màn hình và chao đèn hơi toả).
     - Highlight không cháy.
     - Vũng sáng sàn mềm, alpha thấp.
     - Animation chọn giá trị `setLook` cho từng chế độ. Feature đảm bảo `setLook` áp được bloom threshold và strength.
   - Chụp so sánh 3 chế độ: `anim11-day.png`, `anim11-dusk.png`, `anim11-night.png`.

### 10.12 Xoay bàn phải xoay cả màn hình + ghế + chỗ ngồi (bug người dùng)
Nguyên văn: *"tôi xoay bàn máy tính nhưng hướng của màn hình, chỗ ngồi không xoay theo"*.
Gốc lỗi: hướng bàn tách thành `rot` (0/1 đổi w↔d) và `facing` (±1). Phần dựng màn hình, ghế và `L.seat` chỉ đọc `facing`.

**Hợp đồng mới: `deskDir(item)` ∈ {0, 1, 2, 3}** = hướng người ngồi nhìn vào màn hình, theo trục 3D (phía bàn có ghế).
- 0: ghế ở +y (= rot 0, facing 1).
- 1: ghế ở −x (= rot 1, facing 1).
- 2: ghế ở −y (= rot 0, facing −1).
- 3: ghế ở +x (= rot 1, facing −1).
- Feature định nghĩa hàm này trong `40-layout.js` (đọc từ `rot`/`facing` hiện có, file cũ không phải đổi).

**Phân việc:**
- **Feature:**
  - Phím R hoặc nút Xoay trên bàn xoay vòng 4 hướng (0→1→2→3), ghi lại `rot`/`facing` tương ứng.
  - `L.seat`, `subSpot`, điểm phím/chuột tính theo `deskDir`.
  - Kiểm va chạm theo w/d sau xoay.
- **Design:** `buildItem(desk)` đặt màn hình, bàn phím, chuột, đồ nhỏ và ghế theo `deskDir` (4 hướng), không chỉ ±y.
- **Animation:**
  - Hướng ngồi (`pose.dir`/`heading`) lấy từ seat → tâm màn hình, đúng cả 4 hướng.
  - Điểm `reach` tới phím/chuột theo `deskDir`.
- **Kiểm:** script xoay một bàn có người ngồi qua đủ 4 hướng, chụp 4 ảnh ghép `desk-rotate.png` ở Q=3. Trong cả 4 ảnh, màn hình, ghế và người phải quay đúng, tay trên phím.

### 10.13 Nối các phòng + tường kính toàn phần nhìn thành phố (người dùng)
Nguyên văn: *"tách phòng ok nhưng chưa thấy nối với nhau (như 2 phòng ở 2 không gian riêng biệt); mặt tường góc 3h chuyển thành full kính, ngoài là cảnh thành phố cao tầng tương ứng sáng/tối"*.

1. **Một toà nhà, các phòng thông nhau** (Feature, `40-layout`/`50-rooms`/engine):
   - Các phòng (`config.rooms`) đặt **sát nhau** (bỏ khoảng cách 1 ô) trên **một khối sàn chung** liền mạch. Không còn nhiều slab rời.
   - Ở mỗi đoạn tường chung giữa hai phòng có **ít nhất một ô thông**: cửa kính hoặc khung cửa mở rộng 1,5 ô, đặt giữa đoạn chung.
   - Phòng không có tường chung với phòng nào thì nối bằng **hành lang** 2 ô cùng vật liệu sàn.
   - Tường giữa các phòng thấp hơn tường ngoài, hoặc là vách kính, để nhìn xuyên được như một không gian mở.
   - A* đi được qua các ô thông (Animation dùng cờ `door`).
   - Ghép/tách phòng trong panel Phòng giữ quy tắc này.
2. **Tường "3 giờ" thành vách kính toàn phần** (Feature xác định, Design dựng, Animation hiệu ứng):
   - "3 giờ" = bức tường sau nằm **bên phải màn hình** ở góc camera mặc định. Feature xác định theo `DIR` của camera và đánh dấu `L.rooms[i].curtainSide` cho cạnh tường ngoài tương ứng của khối nhà.
   - Áp cho toàn bộ chiều dài cạnh đó trên mọi phòng nằm ở cạnh ngoài.
   - **Design:**
     - Kính cao sát trần, khung nhôm đen mảnh chia ô đứng mỗi 1 ô và một thanh ngang thấp. Bỏ tường gạch/panel ở cạnh đó. `cityWindow` cũ trên cạnh này thì bỏ.
     - Bên ngoài là **thành phố cao tầng** dựng thủ thuật: 2–3 lớp toà nhà ở xa dần (lớp gần to và chi tiết hơn), mỗi toà có lưới cửa sổ.
     - **Ngày:** trời xanh nhạt gradient, toà nhà màu kính xanh xám phản sáng, cửa sổ không sáng.
     - **Hoàng hôn:** trời cam tím, một phần cửa sổ sáng.
     - **Đêm:** trời navy, cửa sổ sáng vàng/trắng rải rác, đèn đỉnh toà đỏ nhấp nháy rất chậm.
     - Đọc `O3D.lightLevel()`. Rẻ: texture canvas vẽ một lần cho mỗi mức sáng (cache) trên vài plane, không dựng từng toà bằng mesh.
   - **Animation:** đổi texture/độ sáng theo `lightLevel` mượt. Đèn đỉnh toà nhấp nháy chậm. Kính chỉ phản chiếu theo camera (như 10.11, không vệt chạy). Nắng ban ngày chiếu xiên qua vách kính này (DirectionalLight hướng từ cạnh đó vào).
3. **Kiểm:**
   - Feature: `rooms-connected.png` (3 phòng sau khi tách: chung slab, có lối thông, nhân vật đi qua).
   - Design: `curtain-day.png`, `curtain-dusk.png`, `curtain-night.png` ở Q=3.

### 10.14 Mascot mặc định = robot hộp dễ thương; loài vật là avatar tuỳ chọn (người dùng)
Nguyên văn: *"thiết kế 3D mặc định đổi hết về agent như theo screenshot (hình hộp, trông cute robot), phân biệt theo màu thôi, nào muốn đổi sang avatar khác thì cho chọn"*.
- **Design (`mascot.mjs`, `faces.mjs`):** species mới `robot`, là thiết kế gốc theo tinh thần ảnh thiết kế (không chép chi tiết hay logo):
  - **Đầu:** hộp bo góc lớn (RoundedBox, bo ~0,08), chiếm ~55% chiều cao. Mặt trước là **màn hình kính tối** (visor) bo góc, viền mỏng.
  - **Mắt:** 2 mắt pixel phát sáng (emissive) trên visor. Biểu cảm bằng hình mắt pixel: `neutral` ▮▮, `happy` ^ ^, `laugh` ^ ^ + miệng, `angry` > <, `sad` ╥╥, `tired` – –, `sleep` – – + zzz, `smug` ▬ ▬ lệch, `shock` O O, `focus` mắt hẹp, `proud` ★. Vẽ bằng texture canvas cache. Chớp mắt bằng cách co mắt.
  - **Thân:** hộp bo nhỏ hơn đầu, tay chân ngắn dạng trụ/cầu bo, ăng-ten ngắn hoặc 2 tai núm (tuỳ chọn).
  - **Màu:** cả thân và đầu theo `colorOf(agent)` (pastel bão hoà vừa như ảnh: xanh dương, xanh lá, cam, tím, trắng…), vật liệu nhựa mờ có viền sáng. Subagent ×0,9, ăng-ten màu sếp.
  - Cùng khung xương (`root…handL/R…`) để Animation dùng ngay. Gộp mesh như 10.10 (≤ 4 mesh).
  - Hiệu ứng đầu (mồ hôi, gân, zzz) đặt theo khối hộp.
- **Feature:**
  - `speciesOf`/mặc định trả `robot` cho mọi agent khi `config.mascot[id].species` chưa đặt. Bỏ ánh xạ tính cách → loài làm mặc định; tính cách vẫn ảnh hưởng hoạt cảnh và biểu cảm.
  - Card agent: ô **"Avatar"** (thay "Loài") gồm Robot (mặc định) + 10 loài + "Ảnh của bạn" (skin 9.11). Thêm tuỳ chọn cấp văn phòng "Avatar mặc định" trong panel Phòng hoặc menu (`config.defaultSpecies`).
  - File cũ chưa chọn loài → robot. Không ghi gì vào file khi mở.
- **Animation:** robot không có đuôi/tai mềm: `tail/ear` = 0. Thêm nhịp phát sáng nhẹ của mắt khi `working`, mắt nhìn theo `look`, ăng-ten lắc theo quán tính.
- **Kiểm:** `robot-compare.png` ghép ảnh thiết kế (ảnh tham khảo của người dùng, không có trong repo) với cụm bàn robot ở Q=3; `robot-expr.png` lưới màu × biểu cảm.

### 10.15 Tỷ lệ mascot/bàn + màn hình theo công việc (người dùng)
Nguyên văn: *"các model 3D khi gõ phím tay dài ngoằng ra trông buồn cười, cho kích thước lớn lên tương ứng; màn hình máy tính không hiển thị theo công việc hiện tại (viết code phải có giao diện code, tìm kiếm/research có giao diện tìm kiếm, thiết kế có giao diện thiết kế); có thể chạy cố định các hình loop để không tốn tài nguyên vẽ lại"*.

1. **Tỷ lệ** (Design + Animation):
   - Design tăng tỷ lệ tổng của mascot (robot và mọi loài) sao cho khi ngồi giữa đệm ghế, tay ở độ dài tự nhiên chạm tới bàn phím: vai cao ngang hoặc hơi trên mặt bàn, khoảng cách vai → phím ≤ chiều dài tay.
   - Có thể chỉnh nhẹ chiều cao ghế/bàn nếu cần. Ghi tỷ lệ mới vào `rig.dims`.
   - Animation: giới hạn kéo dãn IK ≤ 1,05 (gần như không dãn). Thiếu tầm thì nghiêng thân hoặc dịch ghế lại gần, không kéo dài tay.
   - Kiểm: ảnh cận gõ phím của robot và 2 loài, tay có tỷ lệ bình thường.
2. **Màn hình theo công việc** (Design vẽ, Animation chọn):
   - Design dựng bộ **texture vòng lặp** cho màn hình. Mỗi chế độ 4–8 khung vẽ một lần bằng canvas (≤ 256×160), cache dùng chung cho mọi màn hình. Màn hình chỉ đổi `map`/offset theo khung, ~4 khung/giây, không vẽ lại canvas mỗi frame.
   - Các chế độ (`fx.screenMode`):
     - `code`: editor tối, số dòng, mã nhiều màu, con trỏ nháy, dòng mới xuất hiện dần.
     - `search`: trình duyệt có thanh tìm kiếm, ô nhập đang gõ, danh sách kết quả nhấp nháy, thanh cuộn.
     - `doc`: tài liệu trắng có tiêu đề, đoạn văn, con trỏ.
     - `design`: công cụ thiết kế có thanh layer, canvas với khối hình và chọn khung xanh di chuyển.
     - `term`: terminal đen có lệnh chạy, log trôi, thanh tiến trình.
     - `chat`: khung hội thoại AI có bong bóng.
     - `review`: diff đỏ/xanh.
     - `alert`: cửa sổ xin duyệt nhấp nháy.
     - `idle`: màn hình chờ hoặc logo tối.
     - `off`: tắt.
   - Animation chọn `screenMode` theo dữ liệu thật:
     - `tool` + đuôi file trong `toolInput`:
       - Edit/Write/MultiEdit file mã → `code`;
       - `.md/.txt/.docx/.pdf` → `doc`;
       - `.css/.scss/.svg/.png/.jpg/.fig/.pptx/.html` (sửa giao diện) → `design`;
       - git diff/review → `review`.
     - Read/Grep/Glob → `code` hoặc `doc` theo đuôi file.
     - WebSearch/WebFetch/mcp tìm kiếm → `search`.
     - Bash → `term`.
     - Suy nghĩ/không tool → `chat`.
     - `blocked` → `alert`.
     - `waiting`/`done` → `idle`.
     - Rảnh lâu hoặc vắng → `off`.
     - Mỗi agent lệch pha khung (seed) cho khỏi đồng bộ.
   - Cả 2 màn hình của bàn cùng chế độ, màn phụ khác khung (ví dụ code + terminal).
   - Kiểm: `screens.png`, lưới 10 chế độ cận ở Q=3, và cảnh văn phòng có ≥ 4 chế độ khác nhau cùng lúc.

### 10.16 Ảnh bong bóng trạng thái do người dùng nạp, theo tên file (người dùng)
Nguyên văn: *"hình ảnh trên đầu mỗi agent theo trạng thái hiện tại có thể thay thế bằng những ảnh mới tôi thêm vào mascot sample dựa trên tên ảnh (nếu 1 hành động có nhiều thì luân phiên), bong bóng to hơn chút để nhìn rõ ảnh"*.
Ảnh mẫu người dùng đặt tên: `lam-viec1..3`, `suy-nghi1..3`, `lap-ke-hoach-1..3`, `ranh-roi1..3`, `huy1..3`. **Không đóng gói ảnh vào plugin.** Người dùng tự nạp qua UI; ảnh lưu trong `config.images`, giống skin 9.11.

- **Bảng khoá trạng thái** (Animation cung cấp `bubbleKey(agentId)`, trả khoá theo dữ liệu thật, ưu tiên từ trên xuống):
  | Khoá | Tiền tố tên file | Khi nào |
  |---|---|---|
  | `huy` | `huy` | lượt vừa kết thúc `cancellation`, `interruption` hoặc `failure` (giữ 20 s) |
  | `can-duyet` | `can-duyet` | `blocked` |
  | `cho-ban` | `cho-ban` | `waiting` |
  | `lap-ke-hoach` | `lap-ke-hoach` | tool `TodoWrite`/`ExitPlanMode`/`EnterPlanMode`/`Task`/`Agent` hoặc activity `delegate` |
  | `suy-nghi` | `suy-nghi` | activity `think` |
  | `lam-viec` | `lam-viec` | `working` với tool khác |
  | `xong` | `xong` | `done` + `success` (giữ 20 s) |
  | `ranh-roi` | `ranh-roi` | rảnh: `done`/`waiting` lâu, hoặc đi cà phê/lounge |
  - Không có ảnh cho khoá thì rơi về emoji hiện tại. Khoá `can-duyet`/`cho-ban` không có ảnh thì giữ emoji ✋/❓ để không mất tín hiệu quan trọng.
- **Feature:**
  - Nút **"Nhập ảnh bong bóng"** (panel Phòng hoặc menu): chọn nhiều file (`<input type=file multiple>`), hoặc dán, hoặc **kéo-thả nhiều file** vào cảnh hay vào panel.
  - Tên file → khoá: bỏ dấu, lowercase, bỏ số/khoảng/`-`/`_` ở cuối, so tiền tố dài nhất trong bảng.
  - Thu nhỏ cạnh dài ≤ 160 px, webp 0,8, giữ tỉ lệ. Lưu `config.bubbles = { [khoá]: [imageId…] }`.
  - Hiện danh sách theo khoá kèm ảnh nhỏ, xoá được từng ảnh. Không nhận file lạ, báo tên file không khớp.
  - Tổng ảnh vẫn trong trần 1,5 MB.
- **Luân phiên:** khoá có nhiều ảnh thì đổi ảnh khác mỗi lần agent vào khoá đó, và mỗi 8 s nếu ở lâu. Mỗi agent lệch seed để không đồng loạt. Do Animation (cùng `bubbleKey`, trả thêm `bubbleImg(agentId)` → imageId).
- **Design:**
  - Bong bóng ảnh to hơn, khoảng 64 px cạnh dài (cố định theo px màn hình, không theo zoom), bo góc 12, viền mảnh, đuôi bong bóng, nền trắng/kính tối theo `lightLevel`, ảnh fit giữ tỉ lệ.
  - Đổi ảnh có crossfade 200 ms.
  - Bong bóng emoji giữ cỡ hiện tại nhưng tăng nhẹ (+15%).
  - Khi nhiều bong bóng chồng nhau: đẩy tránh như nhãn.
- **Kiểm:**
  - Feature tạo fixture có `config.bubbles` từ ảnh giả vẽ bằng canvas, đặt tên theo các khoá.
  - Script giả lập nạp 15 file có tên như của người dùng, kiểm ánh xạ (in bảng khoá → số ảnh vào status).
  - Chụp cảnh có ≥ 4 khoá khác nhau, `bubbles-img.png`.

### 10.17 Phản hồi người dùng sau 0.7.0 (ưu tiên CAO)
1. **Chọn agent khó, hay trúng biển project** (Feature): `pick()` ưu tiên agent trước item. Bán kính chọn agent rộng hơn (theo px màn hình, ≥ 28 px). `doorSign`, kính, đồ trang trí không được chặn việc chọn người đứng hay ngồi sau chúng (raycast bỏ qua item có `def.walk` hoặc `pickThrough`). Đặc biệt kiểm ở khu sát vách kính phía curtainSide.
2. **Đi xuyên vách kính** (Animation + Feature):
   - Feature: `L.rooms[i].walls` và vách kính khu project phải vào lưới chặn đầy đủ, theo từng đoạn và độ dày 0,15, chỉ trừ ô cửa.
   - Animation: A* dùng các đoạn đó. Thêm kiểm va chạm khi đi (đoạn đường không cắt vách). Cửa kính tự mở khi đi qua.
   - Kiểm bằng overlay đường đi qua khu kính.
3. **Nền thành phố chỉ sau mặt kính + màu nền ngoài văn phòng:**
   - Design: skyline chỉ hiện trong khung vách kính curtainSide (plane đặt ngay sau kính, cắt theo kích thước vách). Không phủ cả nền.
   - Feature: thêm `config.theme.outside` (màu nền ngoài văn phòng), ô màu "Nền" trên toolbar cạnh Sàn/Tường; mặc định navy đêm hiện tại, ngày thì sáng hơn theo `lightLevel` nếu chưa đặt.
4. **Zoom và camera** (Feature):
   - Zoom out tối thiểu 0,25× vừa khung.
   - Giảm méo phối cảnh: FOV 28° → 18–20°, lùi camera tương ứng.
   - Giữ góc nghiêng ~32°.
5. **Hành lang, thảm, tường, tranh:**
   - Feature:
     - Hành lang và lối đi mặc định rộng 3 ô (lối giữa khu ≥ 2,5 ô).
     - Công cụ trong Sắp xếp: **Thảm** (kéo hình chữ nhật trên sàn để trải, chọn mẫu), **Tường** (kéo đoạn tường thẳng theo lưới, chọn tường đặc/kính/vách thấp; bấm Delete để xoá; tường vào lưới chặn), **Khung tranh/poster** (đặt trên tường, import ảnh qua `pickImage`, chọn khung).
     - Mục kho mới: "Thảm", "Tường", "Tranh & poster".
   - Design:
     - Mẫu thảm ≥ 8: trơn nỉ, kẻ sọc, ô caro, hình học, tròn, lông, gỗ ghép, đá.
     - Đoạn tường `wallSeg` (đặc, kính, vách thấp) nối liền mạch ở góc.
     - Khung tranh `poster` ≥ 4 kiểu (gỗ mảnh, kim loại đen, không viền acrylic, canvas), có tỉ lệ theo ảnh.
6. **Ảnh bong bóng mặc định** (Orches đã tạo `src/assets/default-bubbles.json` từ ảnh người dùng; Feature nối):
   - `build.mjs` nhúng file này thành `window.DEFAULT_BUBBLES`.
   - Khi `config.bubbles` chưa có, dùng gói mặc định (không ghi file). Người dùng xoá hay thêm ảnh thì mới vật chất hoá vào `config.bubbles` (+ `config.bubblesDefault: false` khi xoá hết).
   - Panel "Nhập ảnh bong bóng" hiện cả ảnh mặc định, xoá được.
7. **Tay và tư thế** (Animation):
   - Đi bộ: biên độ vung tay nhỏ (≤ 20°), con lắc mềm theo bước, khuỷu hơi gập cố định, tay sát thân. Bỏ vung tay kiểu "gà". Đứng yên: tay thả lỏng hai bên, thở nhẹ.
   - **Tay không xuyên người:** ràng buộc đích IK và khuỷu nằm ngoài khối thân (capsule thân + đầu, đệm 0,02). Khuỷu chọn hướng ra ngoài. Kiểm mọi hoạt cảnh (chống cằm, cầm cốc, sách, khoanh tay, gãi đầu).
   - **Ghế lười:** ngồi lún vào ghế, quay mặt ra phía mở (ngược hướng tựa), hông thấp, chân duỗi ra trước. Tương tự sofa và ghế băng: quay đúng hướng của món đồ (`item.rot`).
   - Kiểm bằng filmstrip đi bộ, ảnh ghế lười/sofa, ảnh các tư thế tay (Q=3).

### 10.18 Đồ vật mới + hoạt động đi kèm (người dùng)
Nguyên văn: *"thêm tivi lớn (dùng cho họp, trình chiếu lúc làm việc, giải trí lúc rảnh), bàn bida (giải trí lúc rảnh), bàn, tủ và khu vực pantry, cây, các thiết kế decor như đèn chùm tròn cách điệu, ghế vòng, bàn bar để phù hợp với ghế cao"*.

**Design (type mới, cao cấp, ≤ 3 mesh mỗi món, `instanceKey` khi lặp):**
- `tv`:
  - TV lớn 75–85" trên chân đế hoặc treo tường (`mount: 'stand'|'wall'`). Viền mỏng đen.
  - Màn hình dùng chung hệ texture vòng lặp 10.15, thêm chế độ `slides` (trình chiếu: tiêu đề, biểu đồ cột, bullet), `meeting` (lưới gọi video nhiều ô có avatar), `movie` (cảnh phim gradient chuyển động chậm), `game` (game pixel), `off`.
  - Hắt sáng nhẹ ra trước khi bật.
- `billiards`: bàn bida mặt nỉ xanh hoặc đỏ rượu vang, khung gỗ óc chó, chân kim loại; bi và cơ trên giá treo tường (`cueRack`).
- **Pantry:**
  - `pantryCounter`: quầy bếp dài có bồn rửa, mặt đá, tủ dưới.
  - `fridge`: tủ lạnh 2 cửa inox.
  - `microwave`, `waterDispenser`.
  - `cabinet`: tủ cao hoặc tủ treo, cửa gỗ hoặc mờ.
  - `diningTable`: bàn ăn gỗ dài cùng ghế.
- `table`: bàn phụ hoặc bàn trà nhiều kiểu (tròn, chữ nhật, gỗ, đá).
- **Cây thêm:**
  - `monstera`, `fiddleLeaf` (bàng Singapore), `snakePlant`.
  - `hangingPlant`: chậu treo trần, `def.walk`.
  - `planterBox`: bồn cây dài.
- **Decor:**
  - `ringChandelier`: đèn chùm vòng tròn cách điệu, 1–3 vòng lồng nhau phát sáng ấm, treo trần, `def.walk`, có `userData.lights`.
  - `hoopChair`: ghế vòng/egg treo hoặc đứng, nệm tròn.
  - `barTable`: bàn bar cao 1,05 đi với `barStool`.
- Thêm vào catalog `FURNITURE` với nhóm kho phù hợp: Giải trí, Pantry, Cây, Decor, Bàn & tủ.

**Feature:**
- Bố cục mặc định thêm **khu pantry** trong open space: quầy bếp, tủ lạnh, bàn ăn, máy nước, tủ treo.
- **TV lớn** trong phòng họp (treo tường) và trong khu giải trí (đứng). **Bàn bida** trong khu giải trí. **Đèn chùm vòng** trên lounge và phòng họp. **Ghế vòng** + **bàn bar + ghế cao** ở quầy café hoặc lounge. Thêm cây mới rải các góc.
- Kho có các nhóm mới. Đồ mới có footprint đúng trong `L.blockers`/lưới (trừ đồ treo trần).

**Animation:**
- **TV:**
  - Khi có họp (`meeting`): TV phòng họp bật `slides` hoặc `meeting`; người nói đứng chỉ tay vào TV.
  - Agent rảnh tụ ở khu giải trí: TV bật `movie` hoặc `game`, người ngồi sofa hoặc ghế vòng nhìn TV, cầm tay cầm khi `game`.
  - Không ai dùng thì `off` sau 30 s.
- **Bida:** 2 agent rảnh chơi luân phiên: cúi người ngắm, đánh cơ (contact: bi lăn, va, tiếng "cạch" khớp frame), đi vòng bàn. Bi lăn có vật lý đơn giản (ma sát, nảy thành). Tối đa 1 ván mỗi bàn.
- **Pantry:** rảnh thì lấy nước, mở tủ lạnh (cửa mở), hâm lò vi sóng (đèn trong lò, tiếng "ting"), ngồi bàn ăn.
- **Ghế vòng / ghế cao:** ngồi đúng tư thế; ghế vòng đung đưa nhẹ nếu là loại treo.
- Đèn chùm vòng: phát sáng theo `lightLevel`, ban ngày tắt.

**Kiểm:**
- Design: `design18-catalog.png`, lưới cận mọi type mới ở Q=3.
- Feature: `feature18-pantry.png`, layout mặc định có pantry, TV, bida, đèn chùm.
- Animation: `anim18-billiards.png` (frame chạm cơ – bi), `anim18-tv.png`, `anim18-pantry.png`.
- Đo bằng `dev/cdp.mjs`, KHÔNG dùng dump-dom.
- Giữ mức draw call; báo số trước/sau.
