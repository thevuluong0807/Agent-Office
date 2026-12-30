# Vòng 1.0 — Kanban (L0, Orches sở hữu, đóng băng trong vòng)

## Mục tiêu
Thêm chế độ xem thứ hai cho editor `.office`: **Kanban** (To-do / In-progress / Done) bên cạnh văn phòng 3D.
Nút chuyển chế độ trên thanh `#bar`. Chế độ nhớ trong `config.ui.view` ('office' | 'kanban', mặc định 'office') qua `ft_saveUi`-kiểu (Feature) — Kanban chỉ ĐỌC dữ liệu, không bao giờ sửa `live`.

## Dữ liệu (worker ghi, editor đọc) — `office.live.tasks`
Mảng, cũ → mới, worker giữ TOÀN BỘ lịch sử (kể cả khi CLI đã clear/đóng):
```
{ id: 'syn-…' (ổn định), key: 'AO-42' (mã hiển thị, tăng dần theo office), title: string ≤ 90,
  desc: string ≤ 280 | null, status: 'todo' | 'doing' | 'review' | 'done'   (vòng 1.6: 'review' = Kiểm tra / chờ duyệt),
  kind: 'ui' | 'code' | 'fix' | 'docs' | 'test' | 'research' | 'ops' | 'chat',
  priority: 'high' | 'normal' | 'low',
  agent: paneKey (id trong live.agents; có thể không còn trong live.agents nếu CLI đã đóng),
  agentLabel: string (tên CLI lúc tạo, để hiện khi agent đã mất), agentType: 'claude'|'codex'|… | null,
  workspace: string | null, wsId: string | null,
  parentKey: 'AO-41' | null  (task tách từ cùng một yêu cầu: chung parentKey = key của task đầu),
  sub: true | undefined       (task do subagent làm: agent = id subagent `pane#sub`),
  from: 'AO-40' | null        (vòng 1.1, chỉ khi sub: thẻ yêu cầu mà nó tách ra; các sub cùng `from` + cùng `created` = tách song song cùng lúc),
  check: true | undefined     (vòng 1.6: một mục trong checklist TodoWrite của agent; agent = chính agent đó, from = thẻ yêu cầu),
  moved: ms                   (vòng 1.6: lúc đổi cột gần nhất),
  created: ms, started: ms | null, finished: ms | null, outcome: 'ok' | 'cancel' | null }
```
Chuyển trạng thái: todo → doing ⇄ review → done (todo → done khi bị huỷ). Thời gian tối thiểu: To-do 4 s, In-progress 3 s, Kiểm tra 3 s.
review khi agent chạy test/build/lint hoặc chờ duyệt / chờ bạn; về doing khi sửa tiếp; done khi xong lượt.
Một yêu cầu nhiều đầu việc → nhiều thẻ cùng `parentKey`, cùng lúc vào doing và cùng lúc vào done.

## Editor (Kanban agent sở hữu file mới)
- `src/60-kanban.js`, `src/60-kanban.css`, `src/60-kanban.html` (build.mjs tự gom theo đuôi file).
- Panel agent (hàng trên): mỗi agent CLI (top-level, `live.agents` + agent từng xuất hiện trong tasks) = 1 mascot riêng có
  tên + đặc điểm (tất định theo id). Bộ lọc CLI: tất cả (mặc định) hoặc chọn vài CLI, nhớ trong `config.ui.kanbanFilter`.
- Khi một thẻ đổi status (so với frame trước), mascot của `agent` nhảy từ panel xuống thẻ ở cột cũ, "cầm" thẻ, nhảy
  kéo thẻ sang cột mới, rồi nhảy về panel chờ. Thẻ ở cột done của cùng yêu cầu đi theo hàng (stagger).
- Thẻ kiểu Jira: mã, loại (icon+màu), tiêu đề, mô tả ngắn, assignee (mascot nhỏ), workspace, độ ưu tiên, thời gian.
- Không dùng thư viện ngoài, CSP chặn mạng: CSS + SVG + rAF/WAAPI, inline hết.

## Kiểm chứng
- Fixture `dev/kanban.office.json` (có tasks ở cả 3 cột). `node dev/shot.mjs kb dev/kanban.office.json` (+ `dev/out/kb.js`
  bật chế độ kanban, mô phỏng chuyển trạng thái).
- Ảnh/GIF kiểm tra ở `dev/out/kanban-*.png` (không commit).

## Vòng 1.7 (L0, chờ vòng 1.6 xong) — mascot 2D mới + hoạt cảnh làm việc phong phú
### Mascot: thiết kế lại hoàn toàn dạng 2D phẳng (yêu cầu người dùng)
- Phẳng, nét viền rõ, mảng màu đặc (tối đa 1 mảng bóng phẳng), KHÔNG shading 2.5D/vát mặt/gradient.
- Nhiều họ hình dạng: bóng ma, bọ pixel (một sinh vật pixel nhỏ chân ngắn — tinh thần mascot CLI kiểu bọ/cua pixel, nhưng TỰ THIẾT KẾ, không chép mascot thương hiệu nào), robot/bot, blob, mèo, mây, hạt đậu, khủng long nhỏ…
- Nhiều phụ kiện ghép tất định theo id: kính râm, kính cận, khuyên tai, râu mép, râu quai nón, mũ len, nón kết, băng đô, tai nghe, nơ, khăn quàng, ăng-ten, sừng, tàn nhang… (liền khối, không lơ lửng).
- Biểu cảm đổi theo trạng thái/nhịp làm việc: tập trung, vui, ngạc nhiên, bối rối, lo, buồn ngủ, ăn mừng, nháy mắt… (bộ mắt/miệng/lông mày ghép).
- Vẫn theo luật hiệu năng 1.4: mỗi tư thế/biểu cảm là SVG tĩnh, đổi biểu cảm = đổi lớp mặt (không animate thuộc tính SVG), chuyển động trên wrapper.
### Hoạt cảnh làm việc: chuỗi 3–5 nhịp theo việc thật (tool/toolInput/state) + phong cách theo tính cách
- code sửa file: gõ tóe phím → code cuộn → xoa cằm → xoá loạt → gật gù; code đọc file (Read/Grep): lật thẻ file, tô sáng, cất.
- fix: đèn pin tìm bọ → bọ chạy → rượt vồ → cờ lê → bọ bẹp + ✓. research: kính lúp → ghim note nối dây → bóng đèn "à há".
- test/review: rót ống nghiệm → vòng tiến độ → pháo xanh hoặc ✗ đỏ + mồ hôi rồi thử lại. ui: vẽ khung tranh, mảng màu bay, lùi ngắm, chấm cuối.
- docs: cuộn giấy mở + đóng dấu. ops: thùng lên băng chuyền → thanh tiến độ → phóng tên lửa. chat/chờ: bong bóng gõ, ngóng, gõ chân.
- Tính cách: cẩn thận (chậm, soi lại), hấp tấp (nhanh, giấy bay, oops), chill (cà phê), lo âu (mồ hôi, liếc đồng hồ), làm lâu mệt dần, sắp xong hăng lên.
- Mới: tập trung sâu (tai nghe + vầng sáng), bí (gãi đầu, mây "?"), gói ăn mừng (cúp/nhảy/pháo hoa/xoay), thẻ ưu tiên cao rung nóng, trao lại việc khi sub nhập về, vẫy chào CLI mới, ngủ "z" khi CLI đóng.
- Hiệu ứng: hạt nhỏ sắc nét màu theo loại việc, vệt khi nhảy nhanh, thẻ nảy nhẹ khi va. Mức Độ sống động điều chỉnh mật độ nhịp.
### Góc nhìn khi làm việc (bổ sung người dùng)
- Mascot đang ngồi làm việc quay mặt sang TRÁI góc 2/3 (three-quarter view nhìn về phía nội dung thẻ): mắt/miệng/phụ kiện mặt lệch sang trái, thân xoay theo.
- Đồ nghề (laptop, kính lúp, cờ lê, ống nghiệm, cọ, cuộn giấy, thùng…) vẽ theo cùng góc 2/3: đặt phía trước-bên trái mascot, phối cảnh nghiêng theo hướng mặt (laptop thấy cạnh bên + màn hình xoay về mascot), KHÔNG đặt chính diện trước bụng như hiện tại.
- Khi nhảy/khiêng thẻ: mặt quay theo hướng di chuyển (lật ngang khi đi sang phải). Ở sidebar/rảnh: chính diện.
### Bổ sung người dùng (2)
- Bắt buộc có trong bộ phụ kiện: mũ ngủ (nightcap có quả bông) và tai nghe chụp tai (headphones), ghép được với mọi dạng thân.
- Vị trí trên thẻ: mascot nằm CĂN GIỮA theo chiều dọc ở vùng bên phải thẻ (cách đều mép trên/dưới), không dính sát góc dưới.
