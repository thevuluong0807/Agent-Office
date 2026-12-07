# animation — L2 (ghi chú làm việc + handoff)

## Phản tư theo mốc (≤ 3 dòng mỗi mốc: khớp / lệch / sửa)
- M1 (viết 35-anim + 37-sfx): khớp 4.5/7.3/7.7; lệch: chưa có fixture riêng → dựng `dev/fixture-anim.office.json` + thư viện thời gian ảo trong script chụp.
- M2 (chụp): lệch — người đưa tài liệu không đi (đích cũ trong frame bắt đầu) → thêm `an_goto` đổi đích ngay; L.spots('coffee') rơi ra ngoài sàn → `an_front` (đứng trước đồ, hướng tâm phòng).
- M3 (đo): draw 3,6–3,8 ms/frame (13 nhân vật, 175 hạt, 17 đồ), phần Animation ≈ 0,5 ms → khớp ngân sách 6 ms.

- V2-M1 (A* + cà phê): khớp 9.5; lệch: 2 người xếp hàng cùng lúc nhận cùng slot → đếm cả hàng đợi; L chưa mang cờ door của glass → đọc từ config.furniture.
- V2-M2 (tail/ear/blink, môi trường, đêm): khớp; lệch: Design quy ước squash>0 = bẹp → đảo dấu khi xuất; wall layer bị bake → đèn thả/kính/đèn TP do Animation vẽ trong drawLighting.
- V2-M3 (đo): draw 3,7–3,8 ms (13 nhân vật, 175 hạt, 55 đồ), Animation ≈ 0,5 ms; slam/give/splat vẫn trùng frame với sfx.

## Artifact
- Ảnh: `dev/out/anim-{slam-pre,slam-hit,slam-post,throw-fly,throw-hit,throw-fall,give-walk,give-hit,meet,coffee,celebrate,night,act-1,act-2}.png` (+ .js cùng tên). Status bar ghi `contact@frame | sfx@frame`.
- Vòng 2: `dev/out/anim2-{path,tail,env,env-b,coffee}.png/.js`, fixture `dev/fixture-anim2.office.json` (vách kính + cửa, đèn thả, cửa sổ TP).
- Đo: `dev/out/anim-perf.js` (chạy theo hướng dẫn trong file, đọc `#perfout`).

## Handoff
- File đã sửa: `src/35-anim.js`, `src/37-sfx.js` (mới), `dev/fixture-anim.office.json` (mới), `dev/out/anim-*.js`.
- Hoạt cảnh ← sự kiện: blocked → đập bàn (hot & i≥.6: grumpy/dramatic/chaotic/hyper; 2 lần nếu i>.85) / thở dài (i<.3) / vẫy (còn lại); done+failure → vò giấy ném tường (i≥.6, không sad) / gục đầu + mưa (sad/lethargic/sleepy) / thở dài lắc đầu; done khác → ăn mừng jump/confetti/pump/sip/spin/nod theo tính cách; cancellation → thở dài; tin dispatch/handoff/worker_done/merge_ready cùng phòng → đi tới, hai tay chạm, tài liệu đổi chủ; question cùng phòng → vỗ vai; khác phòng/người ngoài → thư bay + cửa mở; escalation trong họp & nóng tính → đập bàn họp; rảnh >20 s → cà phê (≤2 người, tán gẫu)/ngủ gật/điện thoại/vươn vai; subagent mới đi vào từ cửa. Không phát gì cho trạng thái/tin có sẵn lúc mở file.
- Activity 7.7: read(flip, scroll, shelf, finger) web(browser, phone, squint) write(type, notes, typeGlance) run(fold, leanBack, tapFinger) delegate(call, waveSub, pointSub) think(penMouth, penEar, chin, feetUp, spin, lookUp, scratch, tapPen); RNG seed theo id, đổi 8–20 s, không lặp liền; micro-action sip/stretch/glance; subagent không tool xoay read/write/think/run.
- Âm thanh (`sfx`): thump, paper-crumple, whoosh, splat, paper-rustle, swish, tap, door, pour, pop, sigh, typing (theo mỗi phím), tick, page, pen, chair, knock. Mặc định tắt; ≤8 voice; typing gom ≥45 ms.
- Trường hợp đồng đã thêm: xem decisions.md [Animation] (prevArms/blend/talk, look 'phone'/'down', bob<0 = lên, fx.bounce là nảy có trọng lực).
- Cách kiểm tra: `node dev/shot.mjs anim-slam-hit dev/fixture-anim.office.json 1280 760 3000` (tương tự các tên ở trên) → status có `slam@fN | thump@fN` cùng N.
- Vấn đề còn mở: chưa né đồ đạc khi đi (đi xuyên bàn); 2 người ở máy cà phê đôi khi một người bị máy che; âm thanh chưa thử trong iframe Orca thật; heuristic think (>12 s cùng tool) chưa kiểm chứng với dữ liệu ps thật; Design cần vẽ arms mới (book/write/chin/…), act lean/feetUp/spin, holding ball/book.

## Handoff vòng 2
- File đã sửa: `src/35-anim.js`, `dev/fixture-anim2.office.json` (mới), `dev/out/anim2-*.js`.
- Đã làm: A* lưới 0,5 ô (8 hướng, không cắt góc, kéo dây), lưới + cache dựng lại khi L đổi, không tìm được → đi thẳng; đi qua cửa kính `door:true`. Chỗ đứng máy cà phê/kệ: phía +x/+y trong sàn và trống (không bị đồ che), 2 người 2 bên. `pose.tail/ear/blink` theo `SPECIES[...].parts` + tâm trạng (vẫy mừng, cụp buồn, dựng khi giận/sốc, giật tai ngẫu nhiên, chớp đôi). Môi trường: đèn thả lắc (dây+chao+vũng sáng), vệt phản chiếu lướt trên kính, đèn thành phố nhấp nháy, cây/planter lay theo gió. Đêm mặc định: phủ navy 0,24 + quầng ấm đèn, màn hình hắt xanh xuống bàn và lên mặt nhân vật. Cường độ lấy từ `PERSONALITIES[i].intensity` nếu có.
- Hợp đồng thêm: xem decisions.md [09:59] [Animation] (fx.glint, fx.twinkle, sway pendant/planter, squash đổi dấu, def.z/h/z0 tuỳ chọn).
- Cách kiểm tra: `node dev/shot.mjs anim2-path dev/fixture-anim2.office.json 1280 760 3000` (đường xanh né ô đỏ), `anim2-tail` (nhãn tail/ear/blink), `anim2-env`, `anim2-coffee` (fixture-anim). Đo: hướng dẫn trong `dev/out/anim-perf.js`.
- Vấn đề còn mở: đi giữa các phòng tách rời (ngoài sàn) vẫn đi thẳng; REQ Design (chỉ vẽ đế pendant, layer 'wall' cho pendant/cityWindow) và REQ Feature (mang cờ door vào L.items, UI coi light thiếu = Đêm) chưa trả lời; vị trí đèn TP đoán theo z 18..62 nếu Design không khai def.z0/h.

## Vòng chỉnh 2 (9.8 phần 1, drawLighting)
- Phản tư: khớp — phủ navy 0,42 chỉ ở nền ngoài (khối phòng + tường + slab cắt bằng even-odd), bên trong không phủ; thêm lớp ấm trung tính toàn sàn, vũng ấm lớn dưới đèn thả (R 170)/đèn cây (R 150)/tranh + bảng ghim (đèn rọi tường); màn hình hắt xanh mạnh hơn (quầng 2 màn hình + mặt bàn/sàn + mặt nhân vật). Lệch còn lại: ảnh tham chiếu sàn xám sáng hơn — phụ thuộc màu vật liệu của Design.
- Artifact: `dev/out/anim4.png`, `dev/out/anim4-compare.png` (trái: tham chiếu, phải: bản mới, fixture.office, đêm).
- Hiệu năng (đêm, 13 nhân vật, 47 đồ): draw 3,8–4,2 ms, phần Animation 0,7 ms.

## 9.10 C — pose.dir
- Phản tư: khớp. Mọi hướng nhìn đi qua `an_look(r, vx, vy)` (đi bộ = vector vận tốc; ngồi = về tâm bàn theo `desk.facing`, subagent nhìn bàn sếp; tương tác/họp/ném = `an_faceTo` đối phương). `pose.dir` = trục chiếm ưu thế: +x SE, +y SW, −x NW, −y NE; `pose.face` suy cùng vector (giữ tương thích). Liếc ngang (micro glance) xoay dir 90° tạm thời.
- Lệch: ngồi ngay giữa bàn nên "trái/phải theo tâm bàn" luôn ra NE (facing 1) / SW (facing −1); lệch tâm mới ra NW/SE.
- Artifact: `dev/out/anim5-dir.png` (+ `.js`): mũi tên vàng = hướng nhìn, nhãn `dir face act`.

## 9.12 — độ mượt + gõ phím 2 tay
- Phản tư: khớp — lò xo tới hạn cho lean/bob/chairRot; crossfade 300 ms (arms/act/biến thể); dir qua nấc trung gian ≥150 ms; đứng dậy 0,4 s trước khi đi, ngồi xuống 0,5 s khi tới (pose.sit); gõ phím 2 tay `reach`+`reach2` trên phím của đúng bàn, 6–10 Hz theo tính cách, lệch pha 2,4 rad, nghỉ ngẫu nhiên, mỗi lần ngón chạm = fx.keys + click; reach cho chuột, sách (lật trang bằng tay phải), sổ+bút, cốc (bàn→miệng), điện thoại, chống cằm/bút/gãi đầu. Lệch: cảnh tap ở pha 'back' ép 'stand' khi đang đi → sửa (để tư thế nền lo).
- Artifact: `dev/out/filmstrip.js` (lib), `dev/out/anim6-film-{type,walk-sit,standup,variant}.png/.js` (lưới 6×4, 1 khung = 2–3 frame 1/60 s).
- Contact sau khi làm mượt tay vẫn trùng frame: slam@f132/thump@f132, give@f711/swish@f711, splat@f207, tap@f347.
- Ghi chú: shot.mjs mới (swiftshader) chậm hơn → lần chụp lại cỡ 1800×1000 bị timeout; ảnh filmstrip hiện có là bản 1800×900 (hàng cuối bị cắt nhãn). Theo vòng 3, dừng đánh bóng 2D.

## Handoff vòng 3 (3D)
- Phản tư: khớp — applyPose: yaw lò xo tới hạn (nghiệm giải tích, ổn định mọi dt) theo pose.heading + chairRot; ngồi nâng hông lên dims.seatHipY theo pose.sit; thở sin liên tục; lean/squash/lag; đầu theo look; tai/đuôi; chân gập khi ngồi, đánh chân khi đi; IK 2 xương reach/reach2 (gán theo vai gần), tay tổng hợp theo arms crossfade bằng blend; mọi khớp thân lọc mũ τ 60 ms (trước IK); setExpr khi expr/chớp đổi. Lệch đã sửa: lò xo Euler phát tán ở dt 50 ms; lọc thân sau IK làm lệch tay; logic nội suy lại tay khi đổi arms giữa hoạt cảnh (lệch 0,13 đv lúc đập) → chỉ nội suy khi không có hoạt cảnh; điểm đập bàn với bàn quay ngược nằm phía xa.
- File: src3d/rig.mjs, src3d/fx3d.mjs (hạt/vòng/phong bì instanced từ pool logic; nảy đồ qua userData.fx hoặc tự nảy; markShadows khi đồ nảy), src3d/lighting.mjs (ngày/đêm, trăng, pool 6 đèn ấm, đèn thả lắc, quầng màn hình, glint kính, đèn TP); src/35-anim.js (pose.heading, toạ độ phím/chuột/cốc theo bàn 3D, đập bàn bước sát mép, drawFlights bỏ qua khi 3D, sửa nội suy tay); dev/out/anim7-*.js, dev/out/filmstrip.js (ghép #c3d).
- Ảnh: dev/out/anim7-typing.png (lệch tay–đích 0,000 đv, fx.keys 0,77), anim7-slam.png (contact slam@f236 = sfx thump@f236, tay–điểm chạm 0,001 đv), anim7-night.png, anim7-film-sit.png (Q0, ngồi: gõ phím → lật sách → chống cằm, 3 s, 50 ms/bước).
- Kiểm tra: `Q=0 node dev/shot.mjs anim7-typing dev/fixture-anim.office.json 1280 760 15000` (script tự ghim Q3 ở frame cuối); đọc số ở #status (dump-dom). Filmstrip chậm (≈2,5 phút SwiftShader) → chạy chrome trực tiếp với timeout dài (shot.mjs cắt 60 s).
- Vấn đề còn mở: ghế (L.seat cách bàn 0,6) xa bàn phím → mascot trượt ra mép/ trước ghế khi gõ (REQ Feature + Design: seat ≈ mép bàn + 0,35, ghế theo L.seat); đo ms/frame GPU thật chưa có; envelope 3D không còn emoji loại tin.

## Vòng 3 — sửa tiếp (11:5x)
- (1) Tay hất ngang khi đổi đích IK: đích nội suy theo cung quanh vai (slerp hướng + lerp độ dài), giới hạn tốc độ góc vai/khuỷu ≤ 9 rad/s trong 260 ms đổi nguồn, pole khuỷu ra ngoài 0,6 → 0,3; tay buông theo vai hiện tại. Ảnh: dev/out/anim8-film-sit.png (còn lệch nhỏ sát thân ở 2100 ms, không còn hất ngang).
- (2) Biểu tượng loại tin: vẽ ở overlay 2D qua O3D.project, cùng quỹ đạo phong bì 3D (an_icons3d trong 35-anim.js); phong bì 3D to hơn (0,42×0,29). Ảnh: dev/out/anim8-mail.png (📋 ❓ 📦).
- (3) 10.8: subagent có L.seat(id) → đi tới bàn riêng, ngồi, activity luân phiên; done → đứng dậy, ra cửa, mở cửa, mờ 0,6 s, animPos → null. L.seat null → đứng cạnh sếp như cũ. Kiểm: a4#s1 ngồi tại seat (8,10; 6,35), activity read.
- (4) dev/out/anim8-typing.png (Q3, ghế mới seat +0,35): mascot ngồi trên ghế, hai tay trên phím, lệch 0,000 đv; hông trượt 0,3 ra mép ghế vì tay chibi ngắn (0,23).

## Handoff 10.9 → 10.18 + cửa (2026-11-30)
- File: src/35-anim.js, src/37-sfx.js, src3d/rig.mjs, src3d/fx3d.mjs, src3d/lighting.mjs; fixture dev/fixture-anim3.office.json, dev/fixture-anim4.office.json; script dev/out/anim*-*.js (+ thư viện chụp trong scratchpad đã ghép vào từng script).
- Hợp đồng thêm (đều tuỳ chọn, chi tiết decisions.md [Animation]): pose.heading/sit/seatH/reach2/prevAct/eyeGlow/eyeX/eyeY/eyeColor/antenna; furnitureFx: keys, on (đèn, ngày tắt), screenMode/screenMode2/screenPhase, cupHeld, open (cửa/tủ lạnh/phone booth), balls (bida), glint (2D); global bubbleKey/bubbleImg, an_beacon; setLook({exposure, contrast, saturation, vignette, bloomThreshold, bloomStrength, lightLevel}).
- Đã làm: A* chặn mọi footprint + L.blockers + tường chung trừ ô thông; đích trong đồ → ô trống gần nhất rồi bước vào; người kẹt → ra ô trống. Cửa (kính khu, phòng họp, phone booth, cửa phòng qua room.userData.setOpen): mở khi người đang tiến tới trong 1,2 + 0,4·v ô hoặc trong 0,8 ô, lò xo ω 14 (~0,3 s), đóng 0,6 s sau, tiếng door; đường đi chèn 2 điểm qua tâm cửa vuông góc vách; tới cửa mà mở < 0,7 thì chậm/chờ. Ánh sáng ngày/hoàng hôn/đêm + giảm chói; robot mắt/ăng-ten; màn hình theo việc; tay ≤ 1,05×, không xuyên thân, prop gắn bàn tay; ghế sofa/ghế lười/ghế vòng/ghế cao; khu chức năng; TV/bida/pantry/bàn ăn/đèn chùm.
- Kiểm (thời gian thật, cdp cổng riêng 9471, KHÔNG virtual time): `WS=1280,760 SHOT=dev/out/<f>.png node --experimental-websocket dev/cdp.mjs file://$PWD/dev/out/<f>.html 600000 9471` sau khi `Q=0 GLASS=0 node dev/shot.mjs <f> <fixture>` tạo html. Ảnh: anim-door.png (cửa kính khu: mở 0,67 khi còn 1,59 ô, 0,98 ở 1,11 ô, qua tâm, đóng dần sau; cửa phòng: mở 0,97 khi còn 0,82 ô, subagent qua rồi mờ), anim18-billiards.png (frame chạm cơ–bi: contact cue@f = sfx clack@f, dùng bộ 16 bi của bàn), anim18-tv.png (TV movie, người xem cầm tay cầm), anim18-pantry.png (lò vi sóng sáng, a6 cầm cốc). Kiểm logic không trình duyệt: node dev/out/anim-screentest.js, node dev/out/anim-bubbletest.js.
- Còn mở: cửa tủ lạnh không thấy mở trên hình (REQ decisions); ảnh tay 10.17 (chống cằm/gãi đầu/cắn bút) bị màn hình che — chưa đạt; ghế lười chưa thấy rõ chân duỗi; GPU thật chưa đo.
- Lưu ý chụp: cdp.mjs mặc định cổng 9333 dùng chung → chụp nhầm trang agent khác; script chụp đồng bộ phải nhường event loop (anWarm) thì engine mới hiện vật liệu.

## Vòng 0.9 — phản tư theo mốc
- M1 (T1 robot vs thú): khớp — không có khác biệt logic/rig: 0 ngoại lệ setExpr × 11 loài × mọi expr/look (anim09-t1a), tủ lạnh/phone booth/trao tài liệu cho robot, smugcat, dog ra cùng số (open 1,00, lá booth −1,66, prop gắn handR) (anim09-t1b). Lệch: cửa tủ lạnh không đổi hình với MỌI loài (fridge không nằm trong DYNAMIC của engine) → REQ Orches. Sửa thêm: trao/vỗ vai có thể đứng bên kia vách kính.
- M2 (T3 kẹt/xoay): khớp — probe 8 agent qua lại cửa kính 120 s: trước 6 agent kẹt, 30 lần > 3 s, lâu nhất 94,6 s, 8 chuyến, đảo hướng 0,12/s; sau 0 lần > 3 s, 39 chuyến, 0,056/s.
- M3 (T2 hoạt cảnh): khớp — soak 6 phút 11 agent: chat 18, gặp đường 4 cặp, họp đứng 1, họp bàn 2 (lần trước), call 5, text 5, stack 4, 0 lỗi; kẹt > 3 s: 1 lần 3,1 s; lật hướng khi đứng 0,009/s. Lệch: ảnh chồng giấy/điện thoại nhỏ khó thấy ở góc iso (đã kiểm bằng số: stack instanced 1 tại mặt bàn y 0,78).

## Handoff vòng 0.9
- File đã sửa: src/35-anim.js, src/37-sfx.js, src3d/rig.mjs, src3d/fx3d.mjs. Script kiểm: dev/out/anim09-{lib,t1a,t1b,t1c,jam,jam0,soak,scenes,scenes2,scenes3,stack,dbg}.js (+ .body.js).
- T1 (thú không mở cửa/tương tác): không tìm thấy khác biệt giữa robot và thú ở 35-anim/rig/fx3d (số liệu M1). Nguyên nhân có thể thấy được: tủ lạnh bị gộp tĩnh (REQ decisions [17:10]) — áp cho mọi loài. Đã sửa: trao tài liệu/vỗ vai chọn chỗ đứng không cắt vách so với người nhận.
- T3 (kẹt/xoay): (a) quay mặt chỉ khi v > 0,05 và vector tới điểm đường > 0,08; (b) đã tới rồi bị đẩy ≤ 0,12 → coi như tới (r.settled, an_arrived nhận); (c) đích bị người khác chiếm/giành (gần đích hơn, hoà → id nhỏ thắng) khi còn ≤ 0,7 → đứng lại, coi như tới (an_takenBy); (d) watchdog 1,2 s không tiến 0,25 ô → tìm đường coi ô người đứng quanh là chặn (an_pathAvoid) + người id lớn trong cặp sát nhau lùi 0,6 ô rồi chờ 0,7 s; kẹt lần 2 mà còn < 1 ô tới đích hoạt cảnh → đứng tại chỗ; (e) sửa lỗi cũ: đường vòng quanh người đứng chắn dùng cache A* cũ nên vô tác dụng (xoá cache khi đánh dấu ô).
- T2 hoạt cảnh mới (mọi loài, chỉ đặt pose):
  - group/chat: rảnh > 20 s → 40 % rủ 1–2 người rảnh (idleT > 6 s, không làm/họp/đang đi) trò chuyện: sau ghế mình (khu dự án), quanh thảm/bàn café/bàn bar, trước pantry/sofa/TV/cây…; vòng 1,4–1,6 ô; luân phiên người nói 1,5–4 s (talk + tay), người nghe quay về người nói, gật 2 nhịp, cười tập thể; chỗ đứng không cắt vách, không cách cửa < 1,2 ô.
  - group/stand: ≥ 3 người → họp đứng: có bảng kính/bảng trắng thì 1 người đứng bảng (viết khi nói, chỉ bảng), khán giả cung 1,25 ô; không có bảng → vòng tròn ở open space. group/table: ngồi quanh bàn họp còn trống (an_L.meetingSeats lọc theo bàn).
  - group/hall: hai người đang đi (đi chơi/café/về chỗ) gặp nhau ngược chiều ≤ 1,4 ô, không gần cửa → 50 % dừng tán 2,5–5 s, rồi tiếp tục hoạt cảnh cũ (sc.resume).
  - Họp phòng họp (live): người nghe quay về người nói (nửa về tâm bàn) + gật.
  - Giao việc (tin dispatch/handoff/worker_done/merge_ready, chọn theo hash id tin): cùng phòng → give (tài liệu) | stack (bê chồng giấy, đặt bên trái bàn phím người nhận, nằm trên bàn 60 s, chỉ vào rồi dặn) | text (gõ điện thoại → 💬 bay → người nhận rút điện thoại đọc 2,6 s, tiếng ping) | call (áp tai, chuông, hai bên luân phiên nói); khác phòng → thư bay | text | call. Subagent có bàn giờ cũng nhận được.
- Hợp đồng thêm (tuỳ chọn): pose.arms 'call'; pose.holding 'stack'; global an_stacks; an_mail[].ping; sfx 'ring', 'ping', 'chat'; scene k: group/stack/text/call/walk.
- Cách kiểm: `node build.mjs`; `cat dev/out/anim09-lib.js dev/out/anim09-<x>.body.js > dev/out/anim09-<x>.js && node dev/shot.mjs anim09-<x> dev/out/zoo.office.json 1280 760 100 && SHOT=dev/out/anim09-<x>.png EXPR='document.title' WS=1280,760 GPU=1 node --experimental-websocket dev/cdp.mjs file://$PWD/dev/out/anim09-<x>.html 120000 95xx`. x = jam (kẹt, ~60 s), soak (6 phút logic), scenes / scenes3 (ảnh), stack, t1a/t1b/t1c (robot vs thú).
- Ảnh: dev/out/anim09-scenes.png (chat 3 người, gặp đường, họp đứng, họp bàn, bê giấy, nhắn tin, gọi), dev/out/anim09-scenes3.png (gặp đường cách 1,4 ô, chồng giấy, người nhận đọc tin, gọi điện), dev/out/anim09-stack.png, dev/out/anim09-t1c.png.
- Còn mở: REQ tủ lạnh (DYNAMIC); họp đứng ở bảng kính trong zoo không đặt được (chỗ trước bảng không qua an_spotOk) → rơi về vòng tròn; điện thoại/chồng giấy nhỏ ở góc iso mặc định; người nghe họp đứng chưa cầm cốc/sổ; jam probe chỉ đo logic (không render), số lật hướng tính cả quay mặt có chủ đích khi tới nơi.
