# feature — L2 (ghi chú làm việc + handoff)

## Phản tư theo mốc (≤ 3 dòng mỗi mốc: khớp / lệch / sửa)
- Bước 0: khớp baseline (chỉ khác nhịp nhún); lệch: bong bóng che phong bì → theo DECISION 09:17, drawFlights giờ vẽ sau bong bóng/nhãn.
- Layout/commit: khớp 4.2/4.4; file cũ mở không ghi gì (applyEdit=0, không thêm rooms/furniture); lệch: dev/fixture.office bị worker thật ghi đè → dùng fixture .office.json.
- Sắp xếp/Phòng/Ảnh/Zoom/Card: khớp; sửa: thả vào chỗ va chạm → trả về, KHÔNG commit; tách phòng chỉ nhận thành viên của phòng nguồn; toolbar tràn → filter + zoom chuyển sang thanh nổi góc dưới phải (#ft-view).

- V2 layout: khớp 9.1 (phòng họp kính góc sau-trái, kệ sách + cà phê + lounge + cửa sổ thành phố tường sau, cụm bàn đôi + vách, cây góc, planter mép trước); lệch: bàn đôi là cạnh nhau (desk chỉ quay +y) → REQ Design; sửa: cụm bàn đặt dưới dải phòng họp/lounge, căn giữa.
- V2 REQ Animation: theme.light thiếu → nút "Đêm" (không ghi file, compat vẫn applyEdit=0); ANSWER items.door đã ghi decisions.
- V2 facing: khớp ANSWER 10:01 — cụm bàn đôi đối mặt (facing −1/+1, vách giữa), seat/subSpot theo facing; ảnh feature2-layout.png cho thấy hai dãy người ngồi đối diện.
- V2 hiệu năng: bake lớp tĩnh 0 lần/300 frame khi không đổi; HUD Ctrl+Shift+D hiện ms/fps/bake. Không đo được ms thật trong headless → người dùng đo bằng HUD trong Orca.
- V2 lỗi ngoài: 25-mascot (Design đang dở) có ds_g=null → ảnh feature2-* dùng shim trong script chụp (chỉ dev/out, không đụng src).

- 9.7: khớp — phòng co theo thành viên (6 người: 16×11; cụm ≤4 bàn đối mặt, lối 2 ô, người lẻ ngồi bàn đơn), camera vừa nội dung, nhãn chỉ hover/chọn/blocked/waiting + chấm, lan can gọi drawFrontRail, ô màu toolbar mặc định đêm. Lệch: mép trước vẫn còn dải sàn trống ~1,5 ô (chừa planter). Kiểm lại: compat applyEdit=0, kéo thả 1, bake 0/300.

- Bug 0.4.0 "không chọn được thành viên": nguyên nhân gốc = Orca đẩy text trên đĩa (config cũ + live mới do worker ghi) đè config chưa lưu. Sửa ở ft_mergeConfig (10-core) cho MỌI thay đổi config; feature-sticky.js: tick → 1 applyEdit, doc cũ → vẫn chọn + 1 applyEdit áp lại, config lạ → nhận; compat vẫn 0.

- 9.9/9.8/9.10A: khớp — 5 khổ (1280/900/640/420/320×300) đủ mọi nút (feature4-ui-sizes.png, -narrow.png chụp qua iframe vì Chrome headless không thu cửa sổ < 500 px); room vừa khung trong vùng giữa 2 thanh nổi; không còn nét nối agent. Lệch: #log của Design đè thanh dưới ở 1280 → REQ.
- 9.11: khớp phần Feature (dữ liệu, nút, opt.skin, prune); ảnh chưa hiện vì drawMascot chưa vẽ skin (Design).

- 9.12: khớp — 600 frame thật (không virtual time, chrome --disable-gpu) với 3 doc live: TB 3,18 · p95 5,00 · max 12,2 ms; xử lý doc 0,7–1,3 ms; layout dựng lại 0, bake 0. Lệch: max 12 ms (1 frame) chưa rõ nguồn — có thể GC/Design; đo lại bằng HUD trong Orca.

- 10.6 Bước 0: khớp — 3D hiển thị fixture (hộp xám + capsule), bong bóng/nhãn/chọn/kéo thả (applyEdit=1)/zoom/lọc/sticky chạy như cũ, fallback 2D khi NO3D=1. Lệch: đo ms/frame chỉ có SwiftShader (CPU): q3 186 ms, q2 351, q1 307, q0 1,2 ms/frame — không đại diện GPU; tự hạ bậc nên chụp headless về q0. Cần đo bằng HUD trong Orca thật.

- 10.7: khớp — B: 1 sàn, open space phía sau + 3 khu project (rug, biển tên, cụm ≤4), lối đi 2 ô (feature8-zones.png, Q=3). A: thanh kho 1 dòng thay thanh dưới, chip phân loại, cuộn ngang 4 px, thumbnail 3D thật từ buildItem, kéo vào sàn có bóng mờ 3D + khung xanh/đỏ, R xoay khi kéo; đặt = 1 applyEdit, Delete/kéo vào kho = +1 kho (feature8-drop.js). Lệch: rug chưa có màu project, sign là hộp xám + nhãn overlay → REQ Design.

- Ghế/seat (ưu tiên trước 10.7): khớp ANSWER 11:38 — seat 0,35 theo facing, seatGap cho Design, root bám seat theo pose.sit; feature9-seat.png (Q=3, zoom 2,8×): mascot ngồi trong ghế sát bàn. Sửa thêm: test kéo thả chờ frame 3D thật + điểm bấm trên mặt bàn; pick 3D bỏ qua người.

- Co sàn + 10.8: khớp — fixture 3 project (Alpha 4 + 3 subagent): sàn 15,5×17,9 thay 26,9×11,1, khu xếp cột chồng, mỗi khu có cây/đèn/kệ cây; subagent ngồi bàn riêng cạnh sếp (p0 6,7 · s1/s2/s3 cùng cụm). Lệch: nhân vật vẫn nhỏ hơn ảnh tham chiếu vì camera vừa cả tường 2,7 (ảnh tham chiếu cắt khung); #log ẩn khi Sắp xếp (!important vì log đặt display inline).

- 10.9: khớp — khung mặc định cận theo cụm bàn + người (cắt tường/lan can), lần 2 toàn cảnh, zoom 6×, bậc chất lượng có trễ theo p95, HUD renderer.info; pack sạch (dist 6 file, editor/index.html 1,194 MB ≤ 1,2 MB — sát trần). Lệch: 2295 draw call/1,9 M tam giác ở q3 → báo Design.

- 10.10: thanh kho dưới thanh trên; AA theo bậc + setLook; khu chức năng xen giữa + hangingSign + trackLight/downlight; tối ưu (GTAO/bloom ½, GTAO bỏ người, gộp tĩnh, bóng chỉ đồ lớn, overlay chỉ vẽ khi đổi). Đo: Q0 482→390 call, Q3 1353→~790–945. Lệch: chưa đạt mục tiêu (Q0 ≤150, Q3 ≤400) — phần lớn là mesh nhân vật (167) và bàn (88) → REQ Design. SMAA bỏ vì vượt 1,2 MB.

- 10.11–10.14 + yêu cầu phụ: kho 2 hàng; khu project bao kính + 1 cửa + doorSign, bỏ thảm/biển treo; items.walk; setLook bloom + lightLevel; bỏ card Sắp xếp → dải gợi ý; deskDir/deskAnchors + R 4 hướng; phòng sát nhau (walls/openings/curtainSide/corridors) + kéo/xoay phòng có hút cạnh; avatar Robot mặc định; agent cùng tab ngồi cùng cụm. Lệch: desk-rotate.png 3D chờ Design/Animation; phòng kéo đi thì người đi bộ theo sau (không dịch tức thời).

## Artifact
- dev/fixture-feature.office.json (3 phòng, 11 đồ, ảnh data:, 1 ảnh mồ côi), dev/fixture-feature-compat.office.json (dữ liệu fixture cũ p0..p5)
- dev/out/feature-compat.{js,png} (applyEdit=0), feature-rooms.png, feature-edit.{js,png}, feature-drag.{js,png} (1 applyEdit, f6 y 1→4, ảnh mồ côi bị prune), feature-ws.{js,png}, feature-merge.{js,png}, feature-card.{js,png}, feature-img.{js,png}, feature-imglimit.js, feature-empty.png

- V2: dev/fixture-feature2.office.json (tông tối), dev/out/feature2-layout.{js,png}, feature2-static.js (bake=0/300), feature2-hud.{js,png}, feature2-notify.js (notify=1 khi working→blocked, 0 lúc mở)

## Handoff vòng 2
- File đã sửa: src/10-core.js (g đổi được, notify), 12-ui.js (ô Loài), 30-scene.js (bake + HUD), 40-layout.js (defaultLayout 9.1, fallback type mới, spots kẹp sàn, cửa phòng phía trước), 45-edit.js/50-rooms.js (ft_onWall cho pendant), 55-images.js (ft_imgLoads).
- Hợp đồng thêm: xem decisions.md (bake/type sống, pendant tự do, items.door, L.ver, notify, items.facing + seat/subSpot theo facing).
- Kiểm tra: `node worker.test.mjs` → ok; `node dev/shot.mjs feature2-{layout|hud|static|notify} dev/fixture-feature2.office.json` (#status: bake 0/300, notify=1); vòng 1 vẫn đạt: feature-drag (1 applyEdit), feature-compat (applyEdit=0).
- Còn mở: glass/bookshelf/coffeeTable/planter/partition/cityWindow/pinboard/pendant đang vẽ bằng fallback cho tới khi Design thêm vào FURNITURE; notifications.show chưa thử trong Orca thật; đo ms bằng HUD trong Orca thật.

- 9.7: dev/out/feature3-layout.png, feature3-compare.png (cạnh ảnh thiết kế), feature3-eleven.png (11 agent, dev/fixture-feature3.office.json)

## Handoff khựng + compile + 10.17
- File: src3d/engine.mjs (phases/lastEvent/compileStats/ready, compileAsync cảnh + rig có timeout 2 s/1,5 s, bỏ khi không có KHR_parallel, warm material/loài, initTexture dần, ≤2 rig/khung, checkShaderErrors off, thumbAsync + biến thể, pick người trước/bỏ walk, FOV 19, setLook bloom*, lightLevel), src/30-scene.js (HUD khựng theo pha + khởi động + compile, 'Đang chuẩn bị…', nền theme.outside, zoom 0,25), src/10-core.js (đo doc, DEFAULT_BUBBLES ẩn không ghi file), src/40-layout.js (L.blockers, hành lang 3 ô, lối 2,5, wallSeg/rug cỡ tuỳ ý, pattern/kind/frame/ar), src/45-edit.js (công cụ Thảm/Tường, poster + pickImage, mục kho mới, thumbnail theo biến thể), src/55-images.js (ft_imgSrc, ft_ownBubbles), src/12-ui.js (ô 'Nền'), build.mjs (window.DEFAULT_BUBBLES), dev/shot.mjs (NOWARM, COMPILE_MS), dev/cdp.mjs (đo THỜI GIAN THẬT qua CDP).
- Lưu ý đo: `--dump-dom` + virtual time gần như không phát rAF (cả 2D) → an_frame đứng là ảo; dùng `node --experimental-websocket dev/cdp.mjs <url> <ms>` (EXPR/SHOT/WS).
- Kiểm tra: loop-proof (thời gian thật: t5 an_frame 4 hiện 6/6, t10 an_frame 9 hiện 13/13, dựng rig 1 lần/id); robots-proof-timeout0.png; feature17-tools (rug sọc 3×2,5 + tường kính 3,5 dài rot1, blockers +1); feature16-jank (HUD theo pha).

## Handoff xoay camera + 10.16 + sửa log/khung
- File: src3d/engine.mjs (setYaw/getYaw, camDir theo yaw, fit theo yaw), src/30-scene.js (Q/E, kéo phải/Alt xoay, fill theo chế độ, #log trên thanh dưới, drop nhiều ảnh, drawBubble ảnh + crossfade), src/12-ui.js (↺/↻, đúp Vừa khung), src/55-images.js (ft_shrink, BUBBLE_KEYS, ft_bubbleKeyOf, ft_importBubbles, ft_removeBubble, prune bubbles), src/50-rooms.js (mục Ảnh bong bóng), src/40-layout.js (DESK_ANCHOR), dev/shot.mjs (YAW).
- Kiểm tra: `NO3D=1 node dev/shot.mjs bubbles-img dev/fixture-feature3.office.json` → <title>: huy 3 · can-duyet 1 · cho-ban 1 · lap-ke-hoach 3 · suy-nghi 3 · lam-viec 3 · xong 1 · ranh-roi 3, không khớp anh-meo.png, IMG_2024.png; feature-drag (2D đạt; 3D YAW 45/135 chạy dump-dom --virtual-time-budget=60000); ảnh dev/out/feature12-frame.png, feature12-glass.png, feature15-yaw.png, bubbles-img.png (Q=3, fixture dev/fixture-bubbles.office.json: config.bubbles 8 khoá × 2 ảnh giả PIL). Nạp ảnh bất đồng bộ trong headless có khi chưa xong lúc chụp → ảnh dùng fixture dựng sẵn.

## Handoff 10.11–10.14
- File: src/40-layout.js (khu kính + doorSign, walk, deskDir/deskAnchors/L.desk, ft_linkRooms → walls/openings/curtainSide/corridors, ft_tabOf + gom tab, auto-desk gần tab), src/45-edit.js (dải gợi ý thay card, R 4 hướng cho bàn, chọn/kéo/hút/xoay phòng), src/50-rooms.js (ft_pack sát nhau, Avatar mặc định), src/12-ui.js (ô Avatar, ft_avatarOpts), src/30-scene.js (insets cho dải gợi ý), src/50-panels.html + 50-feature.css (kho 2 hàng, #ft-hint), src3d/engine.mjs (setLook bloom*, lightLevel, screenRight, sàn hành lang).
- Kiểm tra: `NO3D=1 node dev/shot.mjs rooms-drag dev/fixture-feature.office.json` (#status: r3 hút sát dưới r1, tường chung, ô thông, 1 applyEdit); rooms-connected (fixture-feature-compat, chia theo workspace); feature14-tabs (fixture-feature14: 2 tab × (2 pane + 2 sub)); desk-rotate-0..3 (deskDir 2→3→0…); ảnh Q=3: dev/out/rooms-connected.png, rooms-drag.png, feature14-tabs.png, feature12-glass.png; regress compat/drag/sticky/drop; worker.test; pack.
- Còn mở: Design vẽ tường chung thấp/kính + ô thông theo openings; Animation A* theo walls/openings/corridors; chụp desk-rotate.png 3D khi 2 vai kia xong.

## Handoff 10.10
- File: src3d/engine.mjs (AA, pixel ratio theo bậc, setLook/grade, GTAO/bloom ½ + aoCam layer 0, mergeStatic/DYNAMIC/CASTERS, try/catch rig, dispose texture), build.mjs (minify src/*.js), src/30-scene.js (thanh kho dưới thanh trên, overlay vẽ khi đổi), src/40-layout.js (khu chức năng, hangingSign, trackLight/downlight, fallback type mới), src/50-feature.css, vendor/three (+FXAAPass, SMAAPass, BufferGeometryUtils — SMAA chưa dùng).
- Kiểm tra: `Q=3 node dev/shot.mjs feature11-perf dev/fixture-feature3.office.json 1280 760 1000` rồi dump-dom --virtual-time-budget=40000 (title: Q0/Q3 calls + mesh theo nhóm); ảnh dev/out/feature11-inv.png (kho dưới thanh trên + khu chức năng); regress compat/drag/sticky/drop; worker.test ok; pack sạch.

## Handoff 10.9
- File: src/30-scene.js (ft_workBounds, ft_fitView 2 bước, zoom 6×, HUD renderer.info), src3d/engine.mjs (fitCamera yTop, adaptQuality p95 có trễ, stats mở rộng), src/12-ui.js (title nút Vừa khung), dev/shot.mjs (GLASS → window.O3D_GLASS).
- Kiểm tra: `Q=3 node dev/shot.mjs feature10-frame dev/fixture-feature9.office.json 1280 760 14000` (dev/out/feature10-frame-compare.png), `feature10-full` (toàn cảnh); `node pack.mjs` → dist/ 6 file; regress compat/drag/sticky/drop; worker.test ok.

## Handoff co sàn + 10.8 (bàn subagent)
- File: src/40-layout.js (ft_subsOf, defaultLayout co sát + đóng gói cột, desks/seat cho subagent, auto desk gần sếp), src/10-core.js (khoá present gồm subagent), src/30-scene.js (người/ bounds gồm subagent), src3d/engine.mjs (bám ghế cả subagent), src/50-feature.css (ẩn #log khi Sắp xếp), dev/shot.mjs (timeout chrome 240 s khi máy tải nặng). Fixture: dev/fixture-feature9.office.json (p0 + 3 subagent).
- Kiểm tra: `Q=3 node dev/shot.mjs feature9-zones dev/fixture-feature9.office.json 1280 760 14000` → dev/out/feature9-zones-compare.png; #status in L.seat p0 và 3 subagent; regress compat/drag/sticky/drop; worker.test ok.
- Còn mở: Animation cần chuyển subagent sang L.seat (đang dùng subSpot).

## Handoff 10.7 (kho đồ + khu theo project)
- File: src/40-layout.js (defaultLayout theo khu wsId, rug cỡ tuỳ chỉnh f.w/f.d cho đồ flat, tint/text, auto-desk gần bàn cùng project, seat 0,35 ở 3D), src/45-edit.js (thanh kho, ft_placement, kéo từ kho, kéo vào kho/Delete → inventory, panel bên chỉ khi chọn đồ), src/30-scene.js (sự kiện kéo kho, ft_drawSigns, insets tính cả #ft-inv), src/50-rooms.js (nút 2 bước "Chia khu theo project"), src/50-panels.html + 50-feature.css (#ft-inv), src3d/engine.mjs (thumb(), ghost(), khoá item thêm tint/text). Fixture: dev/fixture-feature8.office.json (3 project × 4/3/2).
- Kiểm tra: `Q=3 node dev/shot.mjs feature8-zones dev/fixture-feature8.office.json 1280 760 12000`; dev/out/feature8-inventory.png (1280/640/420, đang kéo); `node dev/shot.mjs feature8-drop dev/fixture-feature8.office.json` (#status: đặt 1 applyEdit, Delete → kho {"plant":1}); regress compat 0 / drag 1 / sticky; worker.test ok.
- Còn mở: thumbnail chụp ở góc camera mặc định (def.thumbYaw nếu Design cần). Design đã vẽ sign + rug tint (thấy trong feature9-seat.png).
- Ghế: dev/out/feature9-seat.js / feature9-seat.png / feature9-seat-crop.png (Q=3).

## Handoff 3D camera / hiệu năng
- File: src3d/engine.mjs (PerspectiveCamera + fit nhị phân + view offset, zoomCenter, shadow tĩnh + markShadows + checkLights, blob shadow người, rebuildInstances theo userData.instanceKey, stats.calls/tris/instanced), src/30-scene.js (zoom 3D dùng O3D.zoomCenter).
- Kiểm tra: `Q=3 node dev/shot.mjs feature7-camera dev/fixture-feature2.office.json 1280 760 12000` → dev/out/feature7-camera-compare.png; `node dev/shot.mjs feature7-zoom dev/fixture-feature2.office.json` (#status: zoom lệch 0,0 px, 191 draw call ở q3, instanced 0 vì Design chưa gắn instanceKey); regress compat 0 / drag 1; worker.test ok.
- Còn mở: tường/nền tối là do stub ánh sáng/vật liệu (Animation/Design); đo GPU thật bằng HUD; instancing có hiệu lực khi Design gắn instanceKey.

## Handoff 10.6 (Bước 0 — 3D)
- File: build.mjs (esbuild → IIFE window.O3D, $ESBUILD), dev/shot.mjs (SwiftShader, NO3D=1, Q=0..3, chờ 6000 ms), vendor/three/* (r186, 20 file + LICENSE + package.json tối giản), src3d/main.mjs, src3d/engine.mjs; stub: src3d/materials|furniture|mascot|faces.mjs (Design), rig|fx3d|lighting.mjs (Animation); src/10-core.js (ft_3d, iso/screenToWorld/worldToTile qua O3D), 30-scene.js (ft_draw3d, zoom 3D, HUD), 45-edit.js (ft_wallAt), 90-boot.js (O3D.init), 50-feature.css (#c3d dưới #c trong suốt).
- Hợp đồng: decisions.md mốc 10.6.
- Kiểm tra: `node dev/shot.mjs step3d-0 dev/fixture-feature2.office.json 1280 760 8000`; `NO3D=1 node dev/shot.mjs step3d-fallback dev/fixture-feature2.office.json`; ms/frame: `node dev/shot.mjs step3d-perf …` rồi dump-dom không virtual time (lệnh trong dev/out/step3d-perf.js); regress feature-compat 0 / feature-drag 1 / feature-sticky; worker.test ok.
- Còn mở: số đo GPU thật; GTAO nhận kích thước qua composer.setSize khi đổi khung.

## Handoff 9.12 (jank)
- File: src/10-core.js (onDocument: chỉ invalidate khi config/thành viên đổi; ft_canon không serialise ảnh), 12-ui.js (khoá dựng lại panel/card/log), 30-scene.js (dt clamp, HUD p95/max).
- Kiểm tra: `node dev/shot.mjs feature-jank dev/fixture-feature2.office.json` rồi `google-chrome --headless=new --no-sandbox --dump-dom file://$PWD/dev/out/feature-jank.html | grep -o 'id="jank">[^<]*'` (thời gian thật); regress compat 0 / drag 1 / bake 0 / sticky đạt; worker.test ok.

## Handoff 9.9 / 9.8 / 9.10A / 9.11
- File: src/50-feature.css (glass/floatbar, #ft-view giữa dưới, media 900/560), 50-panels.html (class glass/floatbar), 12-ui.js (ft-lbl ẩn chữ khi hẹp, setStatus title, màu ô mặc định mới, nút ảnh nhân vật, ft_speciesOf), 30-scene.js (ft_insets + fit ≤4%, bỏ empty hint, bỏ nét đứt, opt.skin), 55-images.js (prune skins).
- Kiểm tra: `node dev/shot.mjs feature4-ui-1280 dev/fixture-feature2.office.json` + dev/out/feature4-wrap-<w>.html chụp bằng chrome --allow-file-access-from-files (xem ảnh feature4-ui-sizes.png); `node dev/shot.mjs feature-skin dev/fixture-feature2.office.json`; regress compat 0 / drag 1 / bake 0 / sticky 3 bước; worker.test ok.
- Còn mở: skin chờ Design vẽ; #log đè thanh dưới (Design).

## Handoff bug sticky config
- File: src/10-core.js (ft_mergeConfig, ft_stale/ft_mineCfg/ft_docCfg, ft_rateLimit), src/12-ui.js (gợi ý Ctrl+S). Fixture: dev/fixture-feature-sticky.office.json.
- Kiểm tra: `node dev/shot.mjs feature-sticky dev/fixture-feature-sticky.office.json 1280 760 4000` → #status 3 bước; regress compat 0 / drag 1 / bake 0; worker.test ok.
- Còn mở: chưa thử trong Orca thật; nếu Orca giữ buffer và ghép live vào buffer thì gợi ý "Ctrl+S" có thể tắt sớm (không phân biệt được đã lưu).

## Handoff vòng chỉnh 9.7
- File: src/40-layout.js (defaultLayout co theo thành viên), 30-scene.js (ft_contentBounds, ft_drawLabels + hover, drawFrontRail), 12-ui.js (ô màu đêm).
- Kiểm tra: `node dev/shot.mjs feature3-layout dev/fixture-feature2.office.json`, `feature3-eleven dev/fixture-feature3.office.json`; regress: feature-compat (applyEdit=0), feature-drag (1), feature2-static (bake 0); `node worker.test.mjs` ok.
- Còn mở: labelDot chờ Design (đang dùng chấm tạm).

## Handoff
- File đã sửa: src/10-core.js, 12-ui.js, 30-scene.js, 40-layout.js, 45-edit.js, 50-rooms.js, 55-images.js, 50-feature.css, 50-panels.html, 90-boot.js; worker.test.mjs (+1 assert config mới qua mergeLive).
- Trường hợp đồng đã thêm: xem decisions.md mốc Feature (items.w/d đã xoay, wall wx/wy, items.virtual, fx.active, hy). Scene gọi `animCamera()` (nếu có, rung chỉ khi vẽ), `sfxBind()` trong boot, `PERSONALITIES`/`personalityOf` (ẩn ô nếu chưa có), `animPose(id).activity` → dòng "Hoạt động" trên card. Pipeline: … lighting → bong bóng/nhãn/tên phòng → drawFlights (trên cùng) → vòng chọn → drawEditOverlay.
- Cách kiểm tra: `node worker.test.mjs` (ok); `node dev/shot.mjs feature-{compat|ws|merge} dev/fixture-feature-compat.office.json`; `node dev/shot.mjs feature-{rooms|edit|drag|card|img|imglimit} dev/fixture-feature.office.json`; `node dev/shot.mjs feature-empty templates/empty.office`. Kết quả số đọc ở #status (dump-dom).
- Vấn đề còn mở: (1) hộp chọn file, dán, kéo-thả ảnh chưa thử trong sandbox Orca; (2) đo draw ≤ 6 ms không làm được trong headless (virtual time đóng băng performance.now) → đo trong Orca thật hoặc chụp không dùng --virtual-time-budget; (3) việc 10 (notifications.show) chưa làm; (4) phòng xếp một hàng ngang, nhiều phòng → cảnh dài chéo (ponytail, ghi trong PLAN); (5) chọn đồ dùng bounding box (ponytail ghi trong 45-edit.js).

## Handoff bug kéo kho (reload ảnh + giật)
- Thanh kho: đặt/cất chỉ gọi `ft_updateInv()` (đổi chữ số lượng, class chọn); giữ nguyên ô, `<img>`, cuộn, tab. Ảnh cache `ft_thumbSrc` theo type|variant; list chỉ dựng lại khi đổi tab hoặc mở Sắp xếp (lúc đó dùng ảnh từ cache, không render 3D lại).
- engine.sync: sửa ≤ 6 món, phòng/theme không đổi → không gộp lại toàn cảnh. `patchGroups()` gom đỉnh của món bỏ/dời trong nhóm gộp về 1 điểm (1 dải buffer) và scale 0 instance; món mới vẫn là object riêng tới lần dựng toàn bộ sau. Shadow tĩnh làm 1 lần 0,4 s sau khi thả, không làm lúc đang kéo. queueTextures chỉ duyệt object mới. Dời < 0,02 ô không tính (ft_store làm tròn).
- Khung camera khoá trong lúc Sắp xếp. Vách kính nhường món phía sau (pick + bbox).
- Đo `dev/out/feature19-invjank.js` (cdp, fixture-feature8, kéo cây ra rồi vào 5 lần): trước TB 26 / max 184 ms (7×, sync 104 ms: group 84 + tex 11); sau TB 4,9 / max 8,9 ms (1,8×), lúc nghỉ TB 4,5 / max 9,8. Ảnh kho giữ nguyên (cùng phần tử, cùng src). applyEdit 10 = 5 lần đặt + 5 lần cất.

## Handoff khởi động lạnh (Orca remount frame mỗi lần đổi tab)
- **Lỗi nặng đã sửa:** lần sửa kéo kho xoá mất `DYNAMIC`/`CASTERS` trong engine.mjs → sync đầu ném ReferenceError, cảnh không có đồ. Số đo kéo kho hôm trước vì vậy không hợp lệ (đã đo lại, xem dưới).
- engine.mjs:
  - `bootStep()`: mesh có vật liệu chưa sẵn sàng nằm ở layer 5 (camera không thấy, vẫn pick được). Có KHR_parallel: `renderer.compile()` các mesh mới rồi chờ `isReady()` (≤ 1,5 s mỗi vật liệu). Không có: 2–4 chữ ký program mới mỗi frame (`progSig` xấp xỉ khoá program). Nhóm lớn trước, ≤ 150k đỉnh tải lên mỗi frame.
  - Bloom/AO tắt tới khi cảnh đủ: program full-screen làm ấm trước (vào RT 1×1), rồi bật mỗi frame một pass. ½ pixel ratio tới khi xong. Không hạ bậc chất lượng trong lúc khởi động.
  - Dựng đồ lúc khởi động ~20 ms/frame (phòng trước, ≥ 1 món/frame), đồ giữ ẩn tới khi `mergeStatic(10)` gộp xong qua nhiều frame rồi hiện một lần. Đổi theme sau khởi động vẫn dựng một lần như cũ.
  - PMREM RoomEnvironment 64, không blur (2,6 s → 0,6 s trên SwiftShader). Context `antialias:false` (composer có MSAA riêng). Nhân vật: 0 ở frame đầu, 1/frame lúc khởi động.
  - `O3D.bootTimes()` = { init, first, full, done, slow[] } (ms từ lúc điều hướng).
- 30-scene.js: chưa có tài liệu thì không vẽ gì (hết dựng cảnh theme mặc định rồi dựng lại, hết nháy "File này không phải văn phòng hợp lệ").
- 10-core.js: `ft_saveUi({topCollapsed, bottomCollapsed})` cho Design → `config.ui`, chỉ ghi khi đổi, bỏ qua readOnly.
- Đo (fixture-feature18b, Q=3, 1280×760, trung vị A/B xen kẽ):
  - GPU (iGPU Intel qua ANGLE GL, có KHR_parallel), 3 vòng: frame đầu 2374 → 665 ms; đủ chất lượng 7541 → 2913 ms; task dài nhất trước frame đầu 1291 → 423 ms; sau frame đầu 14 task, dài nhất 213 ms (trước: 3 task, ≤ 80 ms, vì mọi thứ dồn vào trước frame đầu).
  - SwiftShader, 2 vòng: frame đầu 11,8 → 3,15 s; task dài nhất 9,5 → 2,1 s.
  - Chưa đạt: frame đầu < 300 ms (parse ~120 + init ~110 + frame đầu ~350, trong đó makeMaterials ~150 → REQ Design), đủ chất lượng ≤ 1,5 s (dựng đồ ~1 s CPU, rải 20 ms/frame), task > 50 ms còn ở lúc nhân vật đầu tiên mỗi loài, lúc nướng shadow tĩnh (program depth biên dịch đồng bộ), lúc gộp xong.
- Kiểm: `GPU=1 sh dev/boot-ab.sh dev/out/feature20-base.html dev/out/feature20-boot.html 3` (base = engine trước khi sửa, có DYNAMIC/CASTERS); `sh dev/boot-measure.sh <trang> [cổng] [ms]`; `dev/cdp.mjs` thêm PRE (chạy trước trang), PROF (CPU profile theo cửa sổ), GPU=1. Ảnh: dev/out/feature20-base.png và feature20-boot.png (giống nhau). worker.test ok; feature-drag applyEdit=1; compat applyEdit=0.
- Đo lại kéo kho (có đồ thật): TB 9,9 / max 17,1 ms (1,7×), ảnh kho giữ nguyên, applyEdit 10, pick trúng cây.

## Handoff làm ấm bloom/AO/shadow song song (REQ Design 10:46)
- engine.mjs:
  - `prewarm()` ở frame đầu (chỉ khi có KHR_parallel): phát link, không chờ, cho program full-screen của bloom/AO, normal override của GTAO và MeshDepthMaterial của shadow (3 side × mesh thường/instanced). Compile vào RT 1×1 nên trùng khoá program với pass thật.
  - Lúc xong cảnh chỉ kiểm `isReady`. Shadow bake có frame riêng, không trùng frame bật bloom.
  - `warmStep` không còn compileAsync tuần tự: phát link vật liệu chung ngay; mỗi loài một rig mỗi frame, bắt đầu sau khi xong cảnh; warmBusy tới khi mọi program báo sẵn sàng (≤ 3 s).
- Thử rồi bỏ: để đèn của đồ đang giữ ẩn được đếm từ đầu (giữ ẩn bằng layer, hoặc dựng đèn trước). Số đèn đổi theo từng frame hoặc frame đầu phải compile với đủ 8 đèn đều chậm hơn. Hiện số đèn đổi một lần, lúc đồ hiện.
- Đo A/B xen kẽ 4 vòng, GPU, cổng 9472, fixture-feature18b, Q=3 (base = cây mã sau thay đổi của Design): first 517 → 542 ms (nhiễu); đủ chất lượng 4074 → 2724 ms; task dài nhất trước frame đầu 265 → 281 ms; sau frame đầu 14 task, dài nhất 203 → 196 ms.
- Kiểm: `GPU=1 sh dev/boot-ab.sh dev/out/feature21-base.html dev/out/feature20-boot.html 4`. worker.test ok, compat applyEdit=0, drag applyEdit=1, pack: dist 1305 KB.
