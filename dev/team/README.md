# Quy tắc làm việc của đội sub-agent

Mục tiêu: tránh mất ngữ cảnh giữa các agent (isolated context), quá tải trao đổi (communication overload) và trôi lệch so với kế hoạch (context drift). Mọi phối hợp đi qua file trong thư mục này, không qua chat.

## Kho trạng thái chung (shared state session)

| File | Nội dung | Ai ghi |
|---|---|---|
| `STATE.md` | Mỗi vai một dòng: trạng thái (todo/doing/blocked/done), mốc hiện tại, file sở hữu | Mỗi vai chỉ sửa dòng của mình, cập nhật ở mỗi mốc |
| `decisions.md` | Nhật ký quyết định và thay đổi hợp đồng, chỉ ghi nối thêm. Định dạng `[HH:MM] [Vai] DECISION\|REQ\|ANSWER: …` (≤ 3 dòng) | Mọi vai ghi REQ; Orches ghi DECISION/ANSWER |
| `<vai>.md` | Ghi chú làm việc, phản tư theo mốc, danh sách artifact, khối handoff | Chỉ vai đó |
| `../out/` | Artifact: ảnh chụp, script chụp (`<vai>-*.png/js`) | Vai tạo ra nó; liệt kê đường dẫn trong `<vai>.md` |

## Bộ nhớ phân tầng (đọc từ trên xuống, chỉ ghi vào tầng của mình)

- **L0** `dev/PLAN.md`: kế hoạch và hợp đồng. Đóng băng trong vòng, Orches sở hữu.
- **L1** `decisions.md`: quyết định chung của đội.
- **L2** `<vai>.md`: riêng từng agent.
- **L3** ngữ cảnh riêng của agent: không bao giờ dùng tầng này để chuyển thông tin cho vai khác.

## Bàn giao (agent handoff)

Khi xong, điền khối Handoff trong `<vai>.md`:
- file đã sửa;
- trường hợp đồng đã thêm;
- cách kiểm tra (lệnh + đường dẫn ảnh);
- vấn đề còn mở.

Báo cáo trong chat chỉ ngắn gọn và trỏ tới khối này.

## Vòng phản tư (reflection loop)

Ở mỗi mốc:
1. Đọc lại mục PLAN liên quan và `decisions.md`.
2. Kiểm tra kết quả theo tiêu chí hoàn thành bằng bằng chứng thật (chạy test, chụp ảnh rồi xem ảnh).
3. Ghi ≤ 3 dòng "khớp / lệch / sửa" vào `<vai>.md` rồi mới làm tiếp.

## Phối hợp bầy (swarm coordination)

- Sở hữu file nghiêm ngặt: không sửa file của vai khác, kể cả 1 dòng. Cần thay đổi thì ghi dòng REQ vào `decisions.md`.
- Trong một vòng, hợp đồng chỉ được thêm trường tuỳ chọn. Bên đọc phải chịu được trường thiếu hoặc lạ.
- Chỉ đọc ghi chú của vai khác ở các mốc: bắt đầu, mỗi mốc, trước handoff. Không theo dõi liên tục.
- File của mình phải luôn hợp lệ cú pháp mỗi lần lưu. Build lỗi do file của vai khác thì đợi rồi chạy lại, không tự sửa.

## Giới hạn trao đổi

- Tối đa 2 vòng REQ/ANSWER cho mỗi vấn đề giữa các vai; sau đó Orches quyết.
- Chỉ cập nhật trạng thái ở các mốc.
- Tin nhắn Orches gửi agent đang chạy chỉ chứa phần thay đổi (delta) và chỉ tới mục trong file, không nhắc lại toàn bộ ngữ cảnh.

## Bài học đo kiểm (ghi 2026-11-27)
- **Không** dùng `--dump-dom` + `--virtual-time-budget` để đo thứ phụ thuộc vòng rAF (số frame, vị trí nhân vật, hoạt cảnh). Chrome headless ở chế độ này gần như không phát rAF, nên kết luận sai "vòng vẽ đứng" (Orches đã mắc lỗi này).
- Dùng chạy **thời gian thật qua CDP** (lệnh trong feature.md) hoặc ảnh `--screenshot`. Số ms dưới SwiftShader không đại diện cho GPU thật; số thật lấy từ HUD `Ctrl+Shift+D` của người dùng.
