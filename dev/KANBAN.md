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
