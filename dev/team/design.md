# design — L2 (ghi chú làm việc + handoff)

## Phản tư theo mốc (≤ 3 dòng mỗi mốc: khớp / lệch / sửa)
- M1 mascot: khớp 7.1/7.2 (17 tính cách, 14 expr, accent riêng); lệch: mascotTraits bỏ qua override.personality → sửa; ghế bị thân che → hạ/rộng ghế, lưng ghế lệch phải.
- M2 world/UI: khớp 13 type + fx.bounce/squash/tilt (đồ trên bàn ×1.35), screenMode 4 kiểu; sửa: mây cửa sổ tràn khung, logo cắt chữ; card cùng top/height (theo top 50px của Feature).
- M3 kiểm: build sạch, 6 agent fixture cũ 6 màu khác hẳn, status không lỗi; hiệu năng phần Design 3,2 ms/frame (GPU) / 10 ms (headless phần mềm) cho 12 mascot + 25 đồ.
- V2-M1 loài: khớp 9.2 (10 loài gốc, sticker viền nâu, mắt lồi/há hét/lim dim/nước mắt tuôn); sửa: personality override bị bỏ qua (v1), ahoge thừa trên thú, răng hải ly nhỏ.
- V2-M2 môi trường: khớp 9.1 (slab dày, tường than, AO, kính, kệ, thành phố đêm, cây lá rời); lệch: kệ sách dẹt (tham số img đè H) → sửa; tường/sàn tối hơn ảnh → nâng tông ấm.
- V2-M3 hiệu năng: sprite cache → phần Design 1,87 ms (GPU) / 4,3 ms (phần mềm) cho 12 mascot + 40 đồ ở DPR 2 (trước 3,2 / 5,75).
- V2.7 chỉnh: khớp 9.7 phần Design (×1.3, màn hình > đầu ngồi, drawFrontRail, labelDot, chi tiết động sống); lệch còn: phòng rộng/thưa và camera là việc Feature; ảnh design3-env dùng gọi tạm drawFrontRail trong script chụp tới khi scene gọi.
- V2.8 sáng: khớp 9.8 phần Design (sàn/tường đêm +25 % ấm, highlight mặt trên); design4-compare.png sáng ấm hơn final3 rõ; độ tối còn lại do lớp phủ đêm (Animation) + khung hình (Feature).
- V2.9 UI: khớp 9.9 (kính mờ, thanh nổi căn giữa, 3 nấc container query, đủ nút + loa ở 6 khổ); lệch: headless có bề rộng cửa sổ tối thiểu ~500 px → chụp bằng cách ép body về đúng khổ (dev/out/ui-*.js).
- DỪNG (chờ PLAN 10, 3D WebGL) — đang dở: (1) 9.10B mascot khối 3/4 đã chạy (25-mascot.js: ds_vol/ds_blob/ds_turn, 4 hướng qua pose.dir, sprite đầu theo F/B, opt.skin billboard), ảnh design5-species.png là bản trước khi sửa tay gần/xa + mảng lông mèo hét; chưa chụp lại, chưa có design5-compare.
- (2) 9.11: 5 loài con vật thật đã chỉnh màu/mắt/miệng (bulgeDiv, squinty+scream, smuglid, mõm hếch, kính đồng), chưa chụp design6-fidelity. (3) 9.12: IK 2 xương (ds_elbow/ds_arm), reach2, paw úp, bàn phím sống + fx.keys (số hoặc [trái, phải]), tay vẽ lại trên bàn facing −1 (ds_handRec/ds_drawHandsOver) — build sạch nhưng CHƯA chụp kiểm tra design6-typing.
- #log đã dời lên trên thanh dưới (bottom 64px) theo REQ Feature. Bản 2D vòng 2 lưu ở scratchpad (25-mascot.v2.js) nếu cần quay lại.
- V3-M1 (3D): khớp 10.2/10.3 về hình khối + vật liệu (bàn 2 màn hình, phím instanced, ghế 5 chân, kệ sách instanced, cây lá instanced, sofa bo, kính khung đen, mascot vinyl 10 loài + mặt meme texture); lệch: kính transmission làm SwiftShader quá 60 s → bỏ; hông tụt do spring Animation (đã sửa phía Animation).
- V3-M2 so ảnh: vật liệu/khối gần; còn tối và thưa hơn ảnh — do ánh sáng nội thất (Animation) và khung hình/mật độ (Feature); đã chỉnh tường xám trung tính, mặt bàn greige, màn hình to hơn.
- V3-M3 ghế/ngồi: khớp ANSWER 11:38 (ghế tại L.seat mép+0,35, xoay theo chairRot, mascot ngồi lọt ghế); lệch: sprite hiệu ứng thành ô đen do GTAO + engine ghi đè transparent của rig.mats → tách khỏi rig.mats, ẩn khi không dùng; mặt quá thấp/tràn canvas → nâng 3,5 px, FACE_K 9,5.
- V3-M4 9.11 bản 3D: 5 loài meme thật giữ mặt đặc trưng ở biểu cảm nhẹ (mèo hét luôn há mồm nanh, chó mắt chấm, chihuahua mắt lồi, heo kính đen, mèo cam lim dim); đầu ×1,25 chunky; subagent ×0,9 + ăng-ten màu sếp (10.8).
- V3-M5 nhận diện 3D (phản tư tự chấm): chihuahua (trước: giống mèo → sau: tai dơi, mắt lồi xa nhau, mõm mũi đen) ĐẠT; mèo hét (trước: cau mày, miệng nhỏ → sau: mắt cung, miệng há dọc 3D có lưỡi + nanh) ĐẠT; chó (tai dài rủ, mõm, mắt chấm) ĐẠT; heo (kính to ôm mắt, mõm hồng) ĐẠT; mèo cam ĐẠT.

- V0.9-M1 rà soát loài (khớp / lệch / sửa): khớp — đầu lún vào thân (headC = 0,7·ry, cổ áo ôm đường nối), bụng là oval vertex-colour (hết loang), mèo có đầu dẹt má rộng + gò mõm + mũi 3D, mặt decal cùng chất vinyl; lệch — vệt đỉnh đầu mèo cam do sọc decal bị cắt mép trên và decal thiếu sheen; sửa — rút sọc vào trong decal, thêm sheen, tai trong thành tấm mỏng trên mặt trước tai.
- V0.9-M2 trong văn phòng: mèo ngồi gõ, tay với tới bàn phím, không xuyên thân (design-work-smug2/scream.png); DIMS/vai/độ dài tay giữ nguyên nên không cần REQ.

## Artifact
- dev/fixture-design.office.json (8 agent, 4 agentType, 2 subagent, 2 phòng, đủ 13 type đồ), dev/fixture-design-compat.office.json (bản gốc dev/fixture.office khôi phục từ step0.html)
- dev/out/design-all.png, design-compat.png, design-personas.{js,png} (17 tính cách × 4 expr), design-poses2.{js,png} (act/arms/expr/fx/holding/look/squash/reach), design-ui.{js,png} (toolbar + 2 card), design-perf.js (đo thời gian vẽ)

- V2: dev/fixture-design2.office.json (không rooms/furniture → layout mặc định mới), dev/out/design2-env.png, design2-compare.png (ảnh thiết kế | bản dựng), design2-species.{js,png} (10 loài × 6 expr + ngồi gõ), design2-species-compare.png (bộ mẫu | loài gốc), design2-compat.png (fixture cũ), design2-perf.js.
- V2.7: dev/out/design3-env.{js,png}, design3-compare.png (ảnh thiết kế | bản dựng), design3-desk.{js,png} (bàn đôi đối mặt + người ngồi ×1.3), design3-species.{js,png} (mắt xoáy/lấp lánh/mồ hôi sống), design3-compat.{js,png}.
- V2.8: dev/out/design4.png, design4-compare.png (tham chiếu | bản dựng sau build lại).
- V2.9: dev/out/ui-sizes.png (ghép 1280×760, 900×600, 640×600, 420×700, 320×600, 900×300), ui-<khổ>.{js,png}.
- V3: dev/out/design7-env.png, design7-desk.{js,png} (zoom cụm bàn), design7-compare.png (ảnh thiết kế | toàn cảnh | cận cụm bàn), design7-species.{js,png} (10 loài × SE neutral/happy/rage, SW cry, SE shock, NE lưng; dựng trực tiếp buildMascot), design7-spa/spb.png (zoom 5 loài/ảnh).
- V3.1: dev/out/design8-seat.png (ngồi đúng ghế), design6-fidelity.png (ảnh mẫu | 3D nhìn thẳng + 3/4), design6-fid3d.{js,png}, design6-facetex.{js,png} (soi texture mặt).
- V3.2: dev/out/design9-fidelity.png (ảnh mẫu | 3D chính diện + 3/4), design9-fid3d.{js,png}.
- V3.3: dev/out/design9-typing.png (Q=3) + design9-typing-zoom.png (cận 2 cụm: tay dài 0,31 chạm phím khi ngồi giữa đệm).

## Handoff — 10.16 (bong bóng ảnh)
- File: src/20-render.js (drawBubble + img/id, ds_lightLevel, đẩy tránh). Kiểm: `Q=0 node dev/shot.mjs bubbles dev/fixture-design.office.json 1280 560 3000` → dev/out/bubbles.png (ngày | đêm, zoom overlay 1,6).
- Feature: gọi drawBubble(x, y, text, kind, imageOf(bubbleImg(id)), id) khi có ảnh.

## Handoff — 10.13 / 10.14 / 10.15
- File: src3d/furniture.mjs (curtainOf/curtainWall + cityTex 3 lớp × 3 bậc sáng + Points đèn đỉnh toà; bàn phím sát mép; màn hình theo chế độ), src3d/materials.mjs (atlas màn hình 10 chế độ × 6 khung, screenMaterial/screenFrameOffset, __dsScreen), src3d/mascot.mjs (buildRobot, setEyes, MSCALE 1,3), src3d/faces.mjs (drawRobotEyes), src/25-mascot.js (SPECIES.robot, mặc định robot).
- Kiểm tra (Q=3, GLASS=0): curtain-{day,dusk,night} với dev/fixture-design12-*.office.json (dusk ghim lightLevel 0,5 bằng dev/out/curtain-dusk.js) → curtain-3.png; robot-expr (lưới màu × biểu cảm); robot-compare (ảnh thiết kế | cụm bàn robot đêm); robot-typing (dev/fixture-desk-rotate); screens (10 chế độ, khung 2 & 5).
- Mở: hoàng hôn thật cần Animation tính lightLevel theo giờ (ảnh dusk chỉ ghim mức sáng); tuỳ chọn cấp văn phòng config.defaultSpecies do Feature thêm UI.

## Handoff — 10.11 / 10.12
- File: src3d/furniture.mjs (doorSign + lightLevel/tickLights, deskDir, footprint, bỏ thảm cụm bàn), src/22-world.js (doorSign, walk).
- Kiểm tra: `Q=3 GLASS=0 node dev/shot.mjs design12-{day,night} dev/fixture-design12-{day,night}.office.json 1440 860 8000` → ghép dev/out/design12-zones.png; `Q=3 GLASS=0 node dev/shot.mjs desk-rotate dev/fixture-desk-rotate.office.json 1280 800 12000` (4 bàn × 4 hướng, người ngồi gõ).
- Mở: doorSign chưa thấy trong layout mặc định (chờ Feature đặt); chưa soi cận độ tương phản trên ảnh.

## Handoff — 10.10 (phản hồi người dùng)
- File: src/22-world.js (16 type mới), src3d/materials.mjs (oak/stone/matteBlack/felt/moss/neon/acrylic/vc, texture shared), src3d/furniture.mjs (mergeStatic, bàn phím 1 tấm, builder khu chức năng + đèn trần + biển treo, segments), src3d/mascot.mjs (gộp theo khớp, segments, LOD đuôi, khớp rỗng skin gắn đúng cây).
- Kiểm tra: `Q=3 GLASS=0 node dev/shot.mjs design11-zones dev/fixture-design11.office.json 1440 860 8000`; đo: dev/out/design-perf3d.js (O3D._R + stats, đọc body[data-perf] bằng --dump-dom).
- Mở: draw call Q=0 482 (mục tiêu ≤300 cần Feature gộp đồ tĩnh theo phòng); phoneBooth/hangingSign chưa soi cận; LOD mascot chỉ ẩn chi tiết nhỏ (đuôi), chưa đổi segments theo khoảng cách.

## Handoff — 10.9 (hoàn thiện)
- File: src3d/materials.mjs (tickGlass), src3d/furniture.mjs (panel + đèn tường + vũng sáng, đồ nhỏ theo seed, thumbYaw), src3d/mascot.mjs (mũ cho tai to, vị trí gloom/rain), src/22-world.js (thumbYaw trong FURNITURE).
- Kiểm tra: `Q=3 node dev/shot.mjs design10-env dev/fixture-design2.office.json 1280 760 7000` (script đặt O3D_GLASS=0) → ghép với ảnh tham chiếu (đã bị chuyển vào Thùng rác: ~/.local/share/Trash/files/Screenshot from 2026-11-27 09-44-18.png) → dev/out/design10-compare.png.
- Mở: kính transmission chỉ kiểm được trên GPU thật; REQ GLASS env cho shot.mjs.

## Handoff — tay dài cho gõ phím
- File: src3d/mascot.mjs: DIMS.upper 0,16, fore 0,15 (tổng 0,31), DIMS.shoulderX 0,03 (vai ra trước), khuỷu tròn (cầu ở elbow), capsule tay to hơn (r 0,05/0,046).
- decisions.md: dòng Design "gõ phím" — Animation có thể bỏ/giảm trượt hông khi gõ.
- Kiểm tra: `Q=3 node dev/shot.mjs design9-typing dev/fixture-design2.office.json 1280 760 7000`.

## Handoff — 9.11 khối mặt 3D
- File: src3d/mascot.mjs (FACE3D, taperGeo, tai dơi/tai dài, mắt lồi 3D, hốc miệng hét, kính heo to + gọng), src3d/faces.mjs (resolveMouth, opts.part 'upper'|'mouth', no3dEyes, skipScream), src/25-mascot.js (mèo hét mắt 'arc').
- Kiểm tra: `Q=3 node dev/shot.mjs design9-fid3d dev/fixture-design.office.json 1600 900 6000` rồi ghép với ảnh mẫu → dev/out/design9-fidelity.png.
- Lưu ý Animation: chihuahua không dùng mắt decal (mắt 3D) → chớp mắt/biểu cảm mắt không đổi ở loài này; tai trái/phải vẫn là earL/earR.

## Handoff — VÒNG 3.1 (ghế, hiệu ứng đầu, phụ kiện, 9.11 3D, 10.8)
- File: src3d/furniture.mjs (ghế bàn tại L.seat, xoay chairRot qua fx; sign; rug tint), src3d/mascot.mjs (đầu ×1,25, kính, khăn, sprite hiệu ứng đầu, subagent ×0,9 + ăng-ten), src3d/faces.mjs (mặt đặc trưng cho meme thật, nâng mặt, FACE_K 9,5), src/22-world.js (FURNITURE.sign), src/25-mascot.js (chó mắt chấm).
- Kiểm tra: `Q=3 node dev/shot.mjs design8-seat dev/fixture-design2.office.json 1280 760 7000`; `Q=3 node dev/shot.mjs design6-fid3d dev/fixture-design.office.json 1600 900 6000` rồi ghép (lệnh python trong lịch sử, kết quả design6-fidelity.png).
- Lưu ý Feature/Animation: vật liệu mặt và sprite hiệu ứng KHÔNG nằm trong rig.mats (engine đặt transparent/opacity ở đó); sprite tự đọc animPose(id).fx/expr mỗi frame. thumbYaw có ở FURNITURE.sign.
- Mở: hiệu ứng 'gloom'/'rain' có texture nhưng chưa canh vị trí kỹ; mũ/khăn chưa có biến thể theo loài tai to (chihuahua).

## Handoff — VÒNG 3 (3D)
- File: src3d/materials.mjs (makeMaterials, tickScreens), src3d/furniture.mjs (buildRoom: slab, tường, nắp, chân tường, thảm cụm bàn, cửa có bản lề, lan can kính; buildItem: desk/meeting/plant/planter/coffee/bookshelf/shelf/sofa/coffeeTable/floorLamp/lamp/pendant/whiteboard/partition/glass/rug + tường: cityWindow/window/clock/art/logo/pinboard; userData.fx), src3d/mascot.mjs (buildMascot + setExpr, skin billboard), src3d/faces.mjs (drawFace).
- Hợp đồng: decisions.md các dòng Design vòng 3 (khớp + dims, setExpr, materials/instancing, door/swing/light).
- Kiểm tra: `Q=3 node dev/shot.mjs design7-env dev/fixture-design2.office.json 1280 760 7000`; `design7-desk` (cùng fixture); `Q=3 node dev/shot.mjs design7-species dev/fixture-design.office.json 1600 1000 7000`.
- Mở: (1) fx đầu (mồ hôi/gân/zzz/lấp lánh) chưa có bản 3D — cần Animation vẽ trong fx3d hoặc overlay; (2) phụ kiện traits.acc chỉ có headphones/cap (glasses/scarf chưa); (3) thiếu đồ 'lamp' riêng (dùng floorLamp); (4) ánh sáng ấm + mật độ/khung hình còn xa ảnh (Animation/Feature); (5) design6-fidelity (9.11) chưa chụp ở 3D.

## Handoff — 9.9 (UI co giãn + kính mờ)
- File đã sửa: src/00-base.css (.glass, .floatbar, .floatbar.bottom, @container app 900/560, card/log kính mờ, canvas inset 0), src/00-body.html (#bar.glass.floatbar, #log.card.glass).
- Kiểm tra: `node dev/shot.mjs ui-<W>x<H> dev/fixture-design-compat.office.json 1300 780 3000` (script ui-<W>x<H>.js ép body đúng khổ), rồi ghép → dev/out/ui-sizes.png.
- Feature: #ft-view dùng `.glass .floatbar .bottom` (đã thấy áp dụng); panel của Feature nên bỏ `top/right/width` riêng để ăn `.panel` (top 64px, ≤560 px full-width); setStatus nên đặt thêm `title` = nội dung (status bị cắt ellipsis ở khổ hẹp).
- Mở: #log và #ft-view ở khổ thấp (300 px) che một phần cảnh — chấp nhận, thu gọn log 1 dòng.

## Handoff — VÒNG CHỈNH 9.8
- File đã sửa: src/22-world.js (ds_C.floor #77695f, wall #5f5452, gỗ/mặt bàn sáng hơn, vùng sáng sàn ấm hơn; map mặc định cũ + vòng 2 → mặc định mới), src/20-render.js (box: mặt trên ×1.06, highlight mép #ffffff70).
- Kiểm tra: `node dev/shot.mjs design4 dev/fixture.office 1280 760 4000` → ghép với nửa trái final3-compare.png → dev/out/design4-compare.png.
- Mở: REQ Feature đổi màu ô Sàn/Tường mặc định trên toolbar.

## Handoff — VÒNG CHỈNH 9.7
- File đã sửa: src/25-mascot.js (ds_SCALE 1.3, ds_faceLive, ds_eyeStyle/ds_look, ds_baking), 22-world.js (drawFrontRail tách khỏi shell, màn hình cao hơn, bỏ ghế trống khi chỗ có người), 20-render.js (label dy, labelDot).
- Hợp đồng thêm: decisions.md 2 dòng Design 9.7 (drawFrontRail, label dy, labelDot).
- Kiểm tra: `node dev/shot.mjs design3-env dev/fixture-design2.office.json 1400 860 4000`; `design3-desk ... 1280 860 1500`; `design3-species dev/fixture-design.office.json 1600 1000 1500`; `design3-compat dev/fixture-design-compat.office.json 1280 760 4000`.
- Feature cần: gọi `for (r of L.rooms) drawFrontRail(r)` sau người/đồ floor (chưa gọi thì lan can kính phía trước không hiện); dùng labelDot/label(...,dy) cho logic ẩn hiện nhãn; camera vừa khung nội dung giờ nên tính nhân vật cao ×1.3 (~75 px).

## Handoff (điền khi xong) — VÒNG 2
- File đã sửa: src/22-world.js (viết lại: shell đêm, 22 loại đồ, sprite), 25-mascot.js (SPECIES, đầu/thân/tai/đuôi thú, sprite đầu, ds_g), 00-base.css (nền navy canvas). Bản v1 lưu ở scratchpad (không cần).
- Trường hợp đồng đã thêm: decisions.md dòng Design vòng 2 (SPECIES/speciesOf/.species/.pal, tail/ear/blink, 10 loại đồ mới + def.h/z0/z, facing, glass.door, theme.glass).
- Cách kiểm tra: `node dev/shot.mjs design2-env dev/fixture-design2.office.json 1400 860 4000`; `design2-species dev/fixture-design.office.json 1600 1000 1500`; `design2-compat dev/fixture-design-compat.office.json 1280 760 4000`. Hiệu năng: nhúng dev/out/design2-perf.js vào trang build rồi chạy Chrome không có --virtual-time-budget, đọc body[data-perf].
- Vấn đề còn mở: (1) lan can kính vẽ cùng shell nên đồ sát mép đè lên kính (ghi ponytail trong code); (2) các chi tiết động trong mặt (lấp lánh, xoáy, giọt mồ hôi accent) bị đóng băng trong sprite đầu — nước mắt 'cry', vein, zzz, sparkle, fx vẫn sống; (3) bố cục bàn đôi đối mặt cần Feature đặt facing −1 cho 1 bàn mỗi cặp; (4) REQ ô màu syncBar.

## Handoff vòng 1
- File đã sửa: src/00-base.css, 00-body.html (+#sound có 2 icon, đổi theo class .on của sfxBind), 15-theme.js, 20-render.js, 22-world.js, 25-mascot.js.
- Trường hợp đồng đã thêm: xem decisions.md [09:36] Design (3 dòng). drawMascot trả hand:{x,y}; vẽ mọi act/arms/look/expr/fx/holding/reach/squash/lean/lag/chairRot/page/speed của 7.5 + 7.7; drawFurniture đọc bounce/squash/tilt/screenMode/screenColor/steam/sway/open/clock/active.
- Cách kiểm tra: `node build.mjs`; `node dev/shot.mjs design-all dev/fixture-design.office.json 1400 860 4000`; `design-compat dev/fixture-design-compat.office.json 1280 760 4000`; `design-personas|design-poses2 dev/fixture-design.office.json 1600 1000 1500`; `design-ui ... 1400 860 3000`. Ảnh ở dev/out/design-*.png. Hiệu năng: xem design-perf.js (chạy Chrome KHÔNG dùng --virtual-time-budget, đọc body[data-perf]).
- Vấn đề còn mở: (1) headless phần mềm 10 ms/frame phần Design, GPU 3,2 ms — cần đo trong Orca thật; nếu vượt, bước tiếp là cache sprite đầu (mặt+tóc) theo (id, expr); (2) dev/fixture.office tiếp tục bị worker ghi đè → dùng fixture-design-compat.office.json; (3) bàn rot 1: L.seat vẫn ở +y nên màn hình giữ quay +y; (4) bàn họp không có ghế (người ngồi tự mang ghế).

## Handoff 10.17 (Design)
- **Skyline chỉ trong vách kính:** `curtainWall` giờ dùng 3 plane đúng kích thước vách (len × 2,6), sát sau kính (0,03/0,06/0,09). Texture lặp theo chiều dài vách (giữ tỉ lệ 2:1), clone theo từng lớp × bucket ngày/hoàng hôn/đêm, đèn hiệu chia theo từng lần lặp. Nền ngoài văn phòng là `theme.outside` của Feature; Design không vẽ gì ngoài khung kính.
- **Thảm:** `item.pattern` ∈ `FURNITURE.rug.patterns`: felt, stripe, check, geo, round, shag, parquet, stone. `item.tint` nhân màu. Vật liệu cache theo (mẫu, tint), 1 mesh mỗi thảm (trước là 2).
- **`wallSeg`:** `item.kind` solid | glass | low. Trục suy từ w ≥ d (d = 0,15 thì chạy dọc X). Hai đầu kéo dài nửa độ dày nên hai đoạn chung đầu mút khép kín góc.
- **`poster`:** `item.frame` wood | metal | acrylic | canvas, ảnh qua `item.img`. Chiều cao = rộng × tỉ lệ ảnh; ảnh nạp muộn thì nhóm tranh là joint để giãn theo tỉ lệ.
- **Draw call:** mỗi đồ mới 1–3 mesh sau merge, curtain không đổi số plane. Chưa đo được số liệu: harness dump-dom hiện báo `calls 48` cho mọi fixture, không dựng rig.
- **Cần Feature (REQ trong decisions.md):** chép `pattern`/`kind`/`frame` vào L.items và khoá keep của engine; wallSeg lấy w/d từ f. Ảnh chụp tạm vá getLayout trong `dev/out/design17.js`.
- **Ảnh:** `dev/out/design17-yaw45.png`, `dev/out/design17-yaw135.png`; fixture `dev/fixture-design17.office.json`.
- **Ghi chú:** ở headless Q=3, nhân vật mất dần theo thời gian: ở 14 s không còn nhân vật nào, kể cả fixture-design11 gốc. Không do 10.17; nhờ Feature/Animation xem lại.

## Handoff 10.18 (Design)
- **Type mới** (FURNITURE + BUILD, nhóm kho trong `def.cat`):
  - Giải trí: `tv` (mount stand | wall), `billiards` (green | wine), `cueRack`.
  - Pantry: `pantryCounter`, `fridge`, `microwave`, `waterDispenser`, `diningTable`.
  - Bàn & tủ: `cabinet` (tall | tallFrosted | wall | wallFrosted), `table` (roundWood | roundStone | rectWood | rectStone), `barTable` (stone | wood).
  - Cây: `monstera`, `fiddleLeaf`, `snakePlant`, `hangingPlant`, `planterBox`.
  - Decor: `ringChandelier` (single | double | triple), `hoopChair` (hang | stand).
- **Mesh mỗi món (sau merge):** tv 3, fridge 3, microwave 3, ringChandelier 3; billiards, pantryCounter, waterDispenser, cabinet kính mờ, table/barTable đá, monstera, fiddleLeaf, hangingPlant, planterBox, hoopChair 2; còn lại 1.
- **Vật liệu:** màu trơn cao cấp (walnut, inox, brass, quartz, gloss, nỉ bida, rattan, cushion, lá) gộp vào mesh vertex-colour; thêm ringGlow, bottle.
- **Màn hình:** thêm slides, meeting, movie, game vào atlas 10.15.
- **Cốc trên bàn:** thành joint riêng (+1 draw/bàn), `fx.cupHeld` → ẩn.
- **Handle cho Animation:** xem REQ 10.18 trong decisions.md (doors, ovenLight, seats, seat, swing, lights, billiards).
- **Ảnh:** `dev/out/design18-catalog.png` (cdp.mjs, Q=3, đêm). Fixture `dev/fixture-design18.office.json`; script `dev/out/design18-catalog.js` có `__ds18()` đếm mesh.
- **Draw call (cdp, feature3, Q=3):** trước 319, sau 345 (+26 do cốc tách mesh).
- **Cửa (bug đi xuyên):** cánh riêng trên pivot ở bản lề, theo fx.open (0..1 → 95°) hoặc trượt (glass kind 'slide'); doorLeaf/doorSwing/setOpen trên cửa phòng, glass item.door, phoneBooth; ≤ 2 mesh/cánh. Ảnh dev/out/door-open.png, fixture dev/fixture-door-open.office.json.

## Handoff — thanh thu gọn (yêu cầu người dùng)
- **File:** src/00-base.css (khối "collapsible bars"), src/15-theme.js (ds_initBars, ds_setBar, ds_applyBars, ds_bars).
- **Hành vi:** chevron cuối mỗi thanh. Thu gọn tại chỗ: con của thanh co max-width → 0 trong 220 ms rồi display: none. Thanh trên giữ #name; thanh dưới giữ chip .on. Phím H bật/tắt cả hai, bỏ qua input/select/textarea/contentEditable.
- **Lưu trạng thái:** trong bộ nhớ. config.ui {topCollapsed, bottomCollapsed} được đọc nếu tài liệu có và người dùng chưa bấm. Ghi qua ft_saveUi nếu Feature thêm (REQ).
- **Kiểm (Q=3):** dev/out/design-bars-expanded.png, design-bars-collapsed.png, design-bars-narrow.png (480 px).
- **Còn mở:** fixture-feature3 (của Feature) còn câu "Đã xong phần kiểm thử" trong tin nhắn.

## Handoff khởi động lạnh (trả lời REQ Feature)
- **materials.mjs:**
  - `roundedBox(w, h, d, seg, r)`: trùng RoundedBoxGeometry (sai khác tối đa 4e-9), không còn normalize/angleTo mỗi đỉnh. Dùng trong rbox (furniture) và RB (mascot).
  - `lazy(key, …)`: texture vẽ khi three đọc `source.data` (lúc upload), cache theo loại + màu. Sau frame đầu vẽ nốt 1 texture/frame.
- **furniture.mjs:** cache textTex (biển treo) và texture biển tên theo chữ + màu.
- **Mascot:** dựng 1 rig 3–12 ms CPU (đã cache hình học). Chậm ở nhân vật đầu mỗi loài là compile GPU, phía engine.
- **Đo** (cổng 9473, GPU, fixture-feature18b, Q=3, A/B xen kẽ 5 vòng, cùng cây mã):
  - first 646 → 507 ms.
  - Task dài nhất trước frame đầu 387 → 261 ms; sau frame đầu ~200 ms, không đổi.
  - done 2,84 → 1,88 s.
  - full 2,93 → 4,47 s: chậm đi vì engine chờ làm ấm sau done (REQ Feature).
- **Ảnh:** dev/out/design-cold-before.png và design-cold-after.png, khác 0,07% điểm ảnh (nhân vật động, đồng hồ).

## Handoff vòng 0.9 (mèo + rà soát loài)
- **File:** src3d/mascot.mjs (shapePt/shapeGeo/BODY/tubeGeo, HS, FACE3D mèo, skinRig hỗ trợ `mesh.userData.mix` + thuộc tính hình `mixw` để pha màu theo đỉnh, tai mèo, đuôi mèo, miệng hét, đuôi hải ly); src3d/faces.mjs (ria xám trên lông sáng, sọc trán nằm gọn trong decal). Không sửa src/25-mascot.js, materials.mjs, furniture.mjs.
- **Mọi loài thú:** thân là một quả trứng (vai rộng hơn 7 %), bụng là oval mềm nướng vào vertex colour (bỏ quả cầu bụng thứ hai, hết z-fight). Đầu hạ xuống: headC = 0,7·ry thay vì 0,85·ry. Cổ áo hình xuyến ôm đúng đường nối đầu/thân, thẻ agentType bám theo. Decal mặt dùng MeshPhysical cùng clearcoat/sheen với vinyl, bán kính 1,008 thay vì 1,015. headY tính theo HS.
- **Mèo:** đầu dẹt đỉnh, má rộng, gò mõm (cùng một phép biến dạng cho đầu, decal, tai, mũi và miệng). Mèo cam bỏ mõm cầu và má cầu rời, mõm/ria/miệng vẽ trên decal. Mũi 3D bóng nằm trên mặt đầu. Mảng đen mèo hét nướng vào đầu (mixw), không còn vỏ cầu. Tai tam giác có tấm trong màu hồng/kem. Đuôi to thuôn, cong chữ S sát lưng (mèo cam có vằn). Miệng hét thu vào mặt, không trễ xuống cằm.
- **Hợp đồng rig:** không đổi. Khớp, DIMS, vai, độ dài tay, setExpr và species giữ nguyên. Thêm tuỳ chọn: `mesh.userData.mix` (THREE.Color) và attribute `mixw` được skinRig đọc. Số draw mỗi mèo: 2 (body skinned + decal mặt); chó/chihuahua: 3.
- **Kiểm tra:** `node build.mjs`. Lưới loài: `(echo "window.DZ_SP=['screamcat','smugcat'];"; cat dev/out/design-zoo.js) > dev/out/X.js; timeout 25 node dev/shot.mjs X dev/out/zoo.office.json 1400 900 100; SHOT=dev/out/X.png WS=2000,800 GPU=1 node --experimental-websocket dev/cdp.mjs file://$PWD/dev/out/X.html 8000 9471` (bỏ DZ_SP thì chụp mọi loài; DZ_COLS = [[yaw, expr], …]; DZ_NODECAL=1 ẩn decal). Ngồi gõ: `timeout 25 node dev/shot.mjs design-work dev/out/design-work.office.json 1280 760 100`, rồi `PRE="window.DW_ID='t0:l0';window.DW_ZOOM=6;window.O3D_YAW=135" SHOT=… GPU=1 node --experimental-websocket dev/cdp.mjs file://$PWD/dev/out/design-work.html 16000 9483`.
- **Ảnh:** dev/out/cats-before.png (trước), dev/out/design-zoo-before.png (mọi loài trước), dev/out/design-cats-after.png (2 mèo × 6 biểu cảm + nghiêng + lưng), dev/out/design-zoo-a.png + design-zoo-b.png (mọi loài sau), dev/out/design-work-smug2.png + design-work-scream.png (ngồi gõ trong văn phòng).
- **Ghi chú:** shot.mjs với `--virtual-time-budget` có lúc treo khi máy bận. Lệnh trên chỉ dùng shot.mjs để dựng HTML (timeout 25), còn ảnh chụp qua cdp GPU=1, khoảng 10 s.
- **Còn mở:** (1) mép mảng đen mèo hét hơi nhoè do lưới đầu 32×20; muốn sắc hơn thì tăng lưới riêng cho loài này. (2) Chó/chihuahua giữ mõm cầu 3D + decal miệng riêng như vòng trước, đúng dáng mõm dài. (3) Gò mõm mèo chỉ nhẹ (6 %); tăng `CAT.bump[2]` nếu muốn rõ hơn.
