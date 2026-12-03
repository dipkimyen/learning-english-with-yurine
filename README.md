# English Learning Offline

Website học tiếng Anh theo chủ đề. Dữ liệu cố định nằm trong `data/topics.json`.

## Chạy thử trên máy tính

Không mở `index.html` bằng cách double-click (`file://`) vì trình duyệt thường chặn JavaScript đọc file JSON. Hãy chạy local server:

### Python
```bash
python -m http.server 8000
```
Sau đó mở http://localhost:8000

## Đưa website lên Internet bằng GitHub Pages

1. Tạo repository mới trên GitHub, ví dụ `english-learning`.
2. Upload toàn bộ nội dung thư mục này lên repository (giữ nguyên cấu trúc).
3. Vào **Settings → Pages**.
4. Trong **Build and deployment**, chọn **Deploy from a branch**.
5. Chọn branch `main`, folder `/ (root)`, nhấn **Save**.
6. Chờ GitHub tạo URL dạng `https://<username>.github.io/english-learning/`.

Repository Public là cách đơn giản nhất để mọi người truy cập website miễn phí. Mã nguồn và JSON cũng sẽ công khai. Nếu muốn giữ mã nguồn riêng tư, kiểm tra điều kiện GitHub Pages hiện hành của tài khoản/repository trước khi chọn Private.

## Offline
Sau lần đầu mở website khi có Internet, service worker sẽ cache giao diện và JSON để có thể dùng lại khi offline trên cùng trình duyệt/thiết bị. Tiến độ từng người được lưu bằng LocalStorage trên trình duyệt của họ, không đồng bộ giữa các thiết bị.

## Thêm chủ đề
Mở `data/topics.json`, thêm object vào `topics`, sau đó thêm `topic_id` vào `topic_ids` của ngữ cảnh tương ứng. Mỗi câu hỏi có:
- `question_en`, `question_vi`
- `answer_en`, `answer_vi`
- `accepted_answers`: các cách trả lời khác được chấp nhận (tùy chọn)
- `required_keywords`: trường dành cho cấu hình mở rộng trong tương lai

## Cơ chế Flexible Matching
Bản mẫu hiện tại chuẩn hóa chữ hoa/thường, dấu câu và khoảng trắng, sau đó so sánh mức độ bao phủ từ nội dung và độ tương đồng chuỗi. Đây là bộ kiểm tra offline dựa trên quy tắc, không phải AI hiểu ngữ nghĩa. Để chấp nhận cách diễn đạt khác, nên khai báo rõ trong `accepted_answers`.
