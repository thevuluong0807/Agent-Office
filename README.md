# Agentic Office (Orca plugin)

Văn phòng ảo 2.5D: mỗi tab CLI agent là một nhân viên ngồi bàn. Bong bóng cho biết agent đang làm gì
(📖 đọc/tìm, ⌨️ sửa file, ⚙️ chạy lệnh, 🌐 web, 🧩 giao việc, ✋ chờ duyệt, ❓ chờ bạn, ✅/❌/⏹️ kết quả).
Mỗi subagent có bàn riêng cạnh agent giao việc. Bấm vào nhân vật để xem yêu cầu, tool và câu trả lời gần nhất.

Tin nhắn orchestration thật (`orca orchestration send/ask/reply`, `worker_done`…) hiện thành phong bì bay giữa các bàn
(📋 giao việc, 🤝 bàn giao, 📦 báo xong, ❓ hỏi, 🚨 báo vướng, ⚖️ chờ quyết định); người ngoài văn phòng gửi/nhận qua cửa.
Hai thành viên trở lên cùng trao đổi trong một thread trong 2 phút sẽ đi tới bàn họp. Nhật ký 8 tin gần nhất ở góc dưới.

## Bản 0.8.0

- Đồ mới: TV lớn, bàn bida, pantry (tủ lạnh, lò vi sóng, bàn ăn), cây, đèn chùm vòng, ghế vòng treo, bàn bar ghế cao; robot rảnh rỗi tới chơi/xem/ăn.
- Cửa phòng, cửa kính và phone booth có cánh thật, mở khi có người đi tới và đóng lại sau; người đi qua tâm cửa, chờ nếu cửa chưa mở.
- Mỗi subagent luôn có bàn và nhân vật riêng; subagent xong việc chuyển sang rảnh rỗi chứ không biến mất (khi agent cha còn chạy).
- Kéo đồ ra/vào kho không còn tải lại ảnh hay giật (cập nhật từng phần cảnh 3D).
- Tự lưu sau mỗi lần sửa văn phòng, hết hộp thoại "file changed on disk" khi worker cập nhật trạng thái agent.
- Ảnh bong bóng mặc định (nếu có `src/assets/default-bubbles.json` lúc build); xoá được trong panel.

## Bản 0.7.0

- Mascot mặc định là robot hộp dễ thương (visor kính, mắt pixel theo biểu cảm, ăng-ten), màu theo agent; 10 loài và ảnh riêng chọn ở ô Avatar.
- Mascot to hơn theo bàn, tay chạm phím tự nhiên. Màn hình hiện giao diện theo việc (code, tìm kiếm, tài liệu, thiết kế, terminal, chat, review, xin duyệt, chờ, tắt) bằng ảnh vòng lặp vẽ sẵn.
- Khu project bao vách kính có cửa và biển tên ở cửa; các phòng sát nhau, có lối thông, kéo/xoay được phòng; tường phải là vách kính nhìn thành phố theo ngày/hoàng hôn/đêm.
- Ngày tắt đèn, giảm chói; xoay camera (Q/E, chuột phải, nút ↺/↻); xoay bàn 4 hướng.
- Agent cùng tab CLI ngồi gần nhau. Thanh kho 2 hàng; dải gợi ý thay panel Sắp xếp.
- "Nhập ảnh bong bóng": nạp ảnh của bạn theo tên file (lam-viec…, suy-nghi…, lap-ke-hoach…, ranh-roi…, huy…, can-duyet…, cho-ban…, xong…), luân phiên ảnh.

## Bản 0.6.0

- Tối ưu lớn: 11 agent ở chất lượng thấp nhất ~186 draw call (trước 482), cao nhất ~490 (trước 2448). Nhân vật là 1 skinned mesh, bàn 4 mesh, đồ tĩnh gộp theo material.
- Khử răng cưa theo bậc (MSAA/FXAA), chỉnh tông `O3D.setLook`, phản chiếu kính cố định theo camera.
- Đèn trần (downlight, ray đèn) chiếu xuống, quầng ấm; biển project treo trần.
- Khu chức năng GenZ cao cấp xen giữa các khu project: sáng tạo, xanh, giải trí (bi lắc, bóng bàn, arcade), quầy café, phone booth. Agent rảnh dùng các khu này.
- Thanh kho nằm dưới thanh trên. Sửa lỗi up ảnh nhân vật làm mất văn phòng.

## Bản 0.5.0

- Vẽ bằng 3D thật (Three.js WebGL): camera phối cảnh isometric, vật liệu PBR, bóng mềm, AO, bloom, phản chiếu; bậc chất lượng tự hạ theo tốc độ máy. Máy không có WebGL2 thì quay về bản 2D.
- Đồ vật 3D chi tiết: bàn 2 màn hình có bàn phím, ghế công thái học, kệ sách, sofa, cây, đèn có bóng đổ, vách và lan can kính.
- Mascot 3D kiểu đồ chơi vinyl, có khớp. Tay IK đặt đúng lên bàn phím, ngồi đúng ghế. 5 meme con vật thật có khối mặt 3D (chihuahua, heo kính râm, mèo hét, mèo cam, chó lười). Có hiệu ứng trên đầu, kính, khăn.
- Mỗi agent và subagent một bàn riêng. Chia khu theo project trên một sàn chung, cộng open space chung.
- Sắp xếp: thanh kho 1 dòng có phân loại, ảnh thu nhỏ 3D, kéo thả từ kho vào cảnh.
- "Ảnh làm nhân vật": tự gán ảnh của bạn làm mascot cho agent hoặc cho cả loài.
- Thanh công cụ nổi kính mờ, co giãn theo khung (không mất nút khi split). Giữ lựa chọn khi worker ghi file. Chuyển động mượt bằng lò xo. Bảng đo `Ctrl+Shift+D`.

Phát triển: `node build.mjs` cần esbuild (trong `node_modules` của dự án, trên PATH, hoặc chỉ định bằng biến `ESBUILD`). Three.js vendor ở `vendor/three/`. Chụp thử 3D dùng SwiftShader, chất lượng cao: `Q=3 node dev/shot.mjs <tên> <fixture>`.

## Bản 0.4.0

- Phong cách theo ảnh thiết kế: văn phòng đêm, khối sàn, tường than, vách và lan can kính, phòng họp kính, lounge, kệ sách, cửa sổ thành phố, cụm bàn đôi đối mặt 2 màn hình.
- 10 loài mascot gốc lấy cảm hứng bộ mẫu (chó lười, ếch, chihuahua, heo kính râm, mochi, hải ly, gấu, mèo hét, mèo cam, cục xám khóc). Đổi loài trên thẻ agent.
- Nhân vật đi né đồ đạc. Tai và đuôi chuyển động. Đèn thả đung đưa, phản chiếu kính, đèn thành phố nhấp nháy.
- Phòng co theo số người. Nhãn chỉ hiện khi rê chuột, khi chọn, hoặc khi agent cần duyệt/chờ; còn lại là chấm màu.
- Bảng đo hiệu năng `Ctrl+Shift+D`. Thông báo hệ thống khi agent cần duyệt.

## Bản 0.3.0

- Mascot chibi 17 tính cách, mỗi tính cách có 14 biểu cảm. Đổi tính cách trên thẻ agent.
- Hoạt cảnh theo việc đang làm (đọc, tra web, viết, chạy lệnh, giao việc, suy nghĩ), 23 biến thể, chọn ngẫu nhiên theo tính cách.
- Hoạt cảnh có điểm chạm khớp hình và tiếng: đập bàn, ném giấy, đưa và nhận tài liệu, vỗ vai, họp.
- Âm thanh tổng hợp; bấm nút loa để bật.
- Nhiều phòng: ghép, tách, chia theo workspace. Chế độ Sắp xếp kéo thả 13 loại đồ đạc. Ảnh logo, tranh và ảnh đại diện (chọn file, dán hoặc kéo thả).
- Zoom/pan, lọc trạng thái, ánh sáng ngày/đêm.

## App chạy riêng (desktop/)

Cùng giao diện văn phòng 3D + Kanban, chạy ngoài Orca, ẩn vào khay hệ thống. Thấy agent từ:
- Orca (nếu đang chạy): nói chuyện thẳng với socket runtime của Orca, không gọi CLI;
- Claude Code ở **bất kỳ terminal nào**: đọc phiên trong `~/.claude/projects` (chỉ đọc, chỉ phần cuối file).

```
node build.mjs          # tạo editor/index.html
cd desktop && npm i     # một lần (Electron)
npm start               # hoặc: npm start -- --hidden (chỉ hiện biểu tượng khay)
```
- Ctrl+Alt+O hoặc bấm biểu tượng khay: hiện / ẩn. Đóng cửa sổ = ẩn, app vẫn chạy nền.
- Menu khay: luôn nổi trên cùng, tiết kiệm (3D 20 fps), chạy cùng hệ thống, thoát.
- Dữ liệu (cấu hình + lịch sử task) ở `~/.config/agentic-office-desktop/office.json`.
- Tiết kiệm: ẩn 1 phút thì giải phóng cửa sổ; quét 8 s khi ẩn / 2 s khi hiện; 3D tối đa 30 fps, 8 fps khi cửa sổ khác đang được chọn; chế độ Kanban dừng hẳn 3D.

## Phát triển

Mã nguồn ở `src/`. Chạy `node build.mjs` để ghép thành `editor/index.html` (Orca chỉ cho JS inline). Chạy `node dev/shot.mjs <tên> <fixture>` để chụp thử. Quy trình đội sub-agent xem `dev/team/README.md`; kế hoạch và hợp đồng giữa các module xem `dev/PLAN.md`. Fixture đặt đuôi `.office.json` để worker không ghi đè.

## Cài

> Cài từ thư mục **`dist/`** (tạo bằng `node pack.mjs`), không cài thư mục gốc: thư mục gốc chứa ảnh chụp dev, Three.js vendor và ảnh mẫu, vượt giới hạn cài đặt của Orca.

1. Orca → Settings → Plugins → **Plugin development** → Add path → chọn thư mục này → bật và đồng ý quyền.
2. **+** trên thanh tab → **New agentic office** → Ctrl+S, lưu vào thư mục gốc workspace (hoặc sâu tối đa 2 cấp).
3. Bấm **Thành viên** chọn các tab CLI. Mỗi file `.office` là một văn phòng riêng, mở bao nhiêu tab tuỳ ý, chia màn hình như tab thường.

## Cách chạy

- Orca chỉ bật worker khi có sự kiện agent hoặc lệnh, và tắt sau 5 phút không có sự kiện. Nếu mọi agent đều đứng yên,
  chạy lệnh **Agentic Office: Cập nhật ngay** trong command palette.
- `worker.mjs` (Node) gọi `orca worktree ps`, `orca terminal list` và `orca orchestration inbox` (JSON) mỗi 2 s, ghi phần `live` vào mọi file `.office`
  tìm thấy. Chỉ ghi khi có thay đổi. Không bao giờ ghi đè file JSON hỏng.
- `editor/index.html` vẽ bằng Canvas 2D. Phần `config` (tên, thành viên, màu) do editor sửa, phần `live` do worker ghi.
- Orca không có kênh worker → editor, nên dữ liệu đi qua chính nội dung file. Nên thêm `*.office` vào `.gitignore`.

## Test

`node worker.test.mjs`
