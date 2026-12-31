# Thiết kế Kíp

- Frontend Next.js, backend FastAPI, database PostgreSQL, chạy trên Azure.
- Một website duy nhất. Đăng nhập xong, quyền của tài khoản quyết định thấy màn nào.
- Bản dễ đọc: [thiet-ke-kip.html](thiet-ke-kip.html), tạo từ file này và [schema.sql](schema.sql) bằng `python3 tao-html.py`. Bản mẫu UI ban đầu: [ui-mau.html](ui-mau.html), chỉ còn đúng về nội dung các màn; giao diện hiện tại theo mục 4.

Ký hiệu dùng trong bảng:

- **GĐ**: giai đoạn làm (1 → 4). Giai đoạn 1 đủ để deploy lên Azure.
- **Quyền**: C = chủ công ty, Q = quản lý chi nhánh, N = nhân viên, H = quản trị hệ thống Kíp.
- Q chỉ thấy và sửa dữ liệu của chi nhánh mình quản lý.

---

## 1. Danh sách chức năng

### Tài khoản và đăng nhập

| Chức năng | Quyền | GĐ |
|---|---|---|
| Đăng ký công ty: tên công ty, chi nhánh đầu tiên, người đại diện (tên, email, SĐT), loại hình, quy mô, địa chỉ, mật khẩu | C | 1 |
| Đăng nhập bằng email + mật khẩu, dùng chung một tài khoản cho mọi công ty | C Q N | 1 |
| Chọn nơi làm việc sau khi đăng nhập: chỉ có 1 thì vào thẳng, từ 2 trở lên thì chọn công ty rồi chi nhánh | C Q N | 1 |
| Đổi mật khẩu; các thiết bị khác bị đăng xuất | C Q N | 1 |
| Quên mật khẩu: email → mã OTP 4 số (gửi lại được) → mật khẩu mới | C Q N | 2 |
| Người vừa là quản lý vừa là nhân viên: chuyển qua lại giữa góc quản lý và góc cá nhân | Q | 2 |

### Thiết lập ban đầu (bắt buộc, theo thứ tự)

| Bước | GĐ |
|---|---|
| Lịch làm việc cố định và ca làm | 1 |
| Ngày nghỉ lễ | 2 |
| Loại công việc | 3 |
| Chức danh | 1 |
| Loại nghỉ phép | 1 |
| Cách chấm công: GPS + mạng, chỉ GPS, chỉ mạng | 2 |
| Vị trí GPS được phép chấm công | 2 |
| Mạng của công ty được phép chấm công | 2 |

Chỉ chủ công ty làm. Thoát giữa chừng thì lần sau vào tiếp đúng bước đang dở.

### Chấm công

| Chức năng | Quyền | GĐ |
|---|---|---|
| Bấm vào ca / tan ca | N | 1 |
| Kiểm tra vị trí GPS và mạng khi bấm; báo sai vị trí, sai mạng hoặc sai cả hai | N | 2 |
| Bảng chấm công theo ngày / tuần / tháng | C Q | 1 |
| Lọc: đúng giờ, đi muộn, về sớm, tăng ca. "Đúng giờ" = đến và về đều đúng giờ | C Q | 1 |
| Tuần và tháng: so tổng giờ làm với giờ yêu cầu (thiếu, đủ, dư) | C Q | 1 |
| Chi tiết từng nhân viên, tự chọn khoảng ngày | C Q | 1 |
| Chi tiết một ngày: giờ vào, giờ ra, giờ làm, giờ yêu cầu, tăng ca, chi nhánh, cách chấm công, địa điểm, khoảng cách | C Q N | 1 |
| Xem công của mình theo tháng: số giờ, số ngày, tăng ca | N | 1 |

### Đơn từ

| Loại đơn | Nhân viên nhập | Khi duyệt | Đổi quyết định sau này | GĐ |
|---|---|---|---|---|
| Nghỉ phép | Từ ngày, đến ngày, loại phép, lý do | Phép có lương: vẫn tính giờ làm. Không lương: 0 giờ | Được | 1 |
| Sửa giờ chấm công | Ngày, giờ vào đúng, giờ ra đúng, lý do | Giờ chấm công đổi theo đơn. Từ chối thì giữ nguyên | Không | 2 |
| Tăng ca | Ngày, giờ bắt đầu, giờ kết thúc, lý do | Được tính tăng ca | Được | 2 |
| Đi muộn | Ngày, giờ đến, lý do | Ghi nhận muộn có phép | Được | 2 |
| Về sớm | Ngày, giờ về, lý do | Ghi nhận về sớm có phép | Được | 2 |

- Đơn tăng ca chỉ hợp lệ khi gửi **trước ngày** tăng ca. Không có đơn được duyệt thì tăng ca = 0, dù ở lại muộn.
- Nhân viên gửi và theo dõi đơn của mình. C và Q duyệt; menu hiện số đơn đang chờ.

### Nhân viên

| Chức năng | Quyền | GĐ |
|---|---|---|
| Danh sách nhân viên đang làm, lọc chính thức / thử việc | C Q | 1 |
| Thêm: thông tin cá nhân, chi nhánh, chức danh, full-time / part-time, thử việc, hợp đồng, lương, lịch làm | C Q | 1 |
| Thêm nhanh chi nhánh (chỉ C) và chức danh ngay trong form | C Q | 1 |
| Email chưa có tài khoản: tạo mới, hiện email + mật khẩu tạm. Email đã có: chỉ báo email, không hiện mật khẩu | C Q | 1 |
| Full-time chọn lịch cố định. Part-time chọn ca + thứ trong tuần, mỗi ngày tối đa 1 ca | C Q | 1 |
| Chi tiết: thông tin, lịch làm, kết quả công việc | C Q | 1 |
| Sửa thông tin, chức danh, lịch làm | C Q | 1 |
| Kết quả công việc theo loại việc, theo ngày / tuần / tháng | C Q N | 3 |
| Nhãn "sắp hết hợp đồng"; hết hạn mà không gia hạn thì tự chuyển sang đã nghỉ | C Q | 4 |
| Cho nghỉ việc (tự nghỉ / bị cho nghỉ), kèm đánh giá sao + nhận xét nếu muốn | C Q | 4 |
| Danh sách đã nghỉ, lọc theo lý do, nhận lại làm việc | C Q | 4 |
| Quá trình làm ở công ty khác cũng dùng Kíp | C Q N | 4 |

### Công việc

| Chức năng | Quyền | GĐ |
|---|---|---|
| Tạo việc: loại việc, tên, mô tả, hạn, một hoặc nhiều người làm | C Q | 3 |
| Việc lặp theo ngày / tuần / tháng, có ngày bắt đầu và kết thúc | C Q | 3 |
| Sửa, xoá việc (hỏi lại trước khi xoá) | C Q | 3 |
| Bốn trạng thái: Chưa làm → Đang làm → Chờ xác nhận → Xong; thêm nhãn "Quá hạn" | C Q N | 3 |
| Bấm Bắt đầu (tính giờ), bấm Hoàn thành kèm báo cáo và ảnh | N | 3 |
| Xem báo cáo, xác nhận xong | C Q | 3 |
| Lọc theo ngày giao, hạn, ngày xong, quá hạn, loại việc | C Q N | 3 |

### Ngày nghỉ và phép

| Chức năng | Quyền | GĐ |
|---|---|---|
| Loại phép: có lương / không lương, số ngày mỗi năm, áp dụng cho ai, phép dư thì huỷ hay chuyển sang năm sau | C Q | 2 |
| Số ngày phép = số ngày cả năm ÷ 12 × số tháng làm thực tế, làm tròn (từ 0,5 thì lên) | — | 2 |
| Xem số phép còn lại | C Q N | 2 |
| Ngày nghỉ lễ: tên, từ ngày, đến ngày | C Q | 2 |

### Công ty và cài đặt

| Chức năng | Quyền | GĐ |
|---|---|---|
| Thông tin công ty (Q chỉ xem) | C Q | 1 |
| Chi nhánh: tên, khu vực, SĐT, địa chỉ, nhân viên, quản lý (Q chỉ xem) | C Q | 1 |
| Chức danh, lịch cố định, ca làm | C Q | 1 |
| Loại công việc | C Q | 3 |
| Quản lý chi nhánh: chọn nhân viên → chọn chi nhánh; gỡ quyền. Không xoá được chủ công ty | C | 2 |
| Địa điểm GPS và mạng: một chi nhánh chính, nhiều chi nhánh phụ cũng được chấm công ở đó | C Q | 2 |

### Thông báo và hỗ trợ

| Chức năng | Quyền | GĐ |
|---|---|---|
| Thông báo trong web, số chưa đọc, bật / tắt từng loại | C Q N | 2 |
| Thông báo nội bộ công ty: tiêu đề, nội dung, thời gian hiện | C Q tạo, N xem | 4 |
| Hỏi đáp: câu hỏi theo chủ đề, tìm kiếm, gửi câu hỏi, xem trả lời, video hướng dẫn | C Q N | 4 |
| Trả lời câu hỏi, soạn câu hỏi thường gặp | H | 4 |
| Đổi ngôn ngữ, xem điều khoản | C Q N | 4 |

**Loại thông báo gửi cho C và Q:** đơn mới, nhân viên làm xong việc, sắp hết hợp đồng, câu hỏi được trả lời.

**Loại thông báo gửi cho N:** được thêm vào công ty, được cấp quyền quản lý, việc mới, việc quá hạn, nhắc vào ca, đổi lịch làm, đơn được duyệt / từ chối, thông báo công ty, câu hỏi được trả lời.

### Phần phải đổi khi chuyển từ mobile sang web

| Trong tài liệu gốc | Bản web | Lý do |
|---|---|---|
| Nhận diện bằng tên Wifi | Kiểm tra IP công khai của mạng công ty | Trình duyệt không đọc được tên Wifi |
| GPS của điện thoại | GPS qua trình duyệt | Cần HTTPS và người dùng cho phép. Máy tính bàn có thể lệch xa |
| Vuốt để chấm công | Bấm nút | Dùng được cả chuột và bàn phím |
| Hai app riêng | Một web, chia theo quyền | Một lần đăng nhập, một lần deploy |
| Push notification | Thông báo trong web | Email hoặc web push thêm sau |

GPS và IP đều có thể giả được. Đây là lớp kiểm tra cơ bản, không chống gian lận hoàn toàn.

---

## 2. Database

Có 39 bảng, tạo dần theo giai đoạn. Cột và ràng buộc đầy đủ nằm trong [schema.sql](schema.sql).

### Các bảng chính

```mermaid
erDiagram
  users ||--o{ companies : "sở hữu"
  users ||--o{ employments : "làm việc"
  companies ||--o{ branches : ""
  companies ||--o{ employments : ""
  branches ||--o{ employments : ""
  employments ||--o{ branch_managers : "được cấp quyền"
  employments ||--o{ employment_schedules : "full-time"
  employments ||--o{ employment_shifts : "part-time"
  employments ||--o{ attendance_days : ""
  employments ||--o{ attendance_events : ""
  employments ||--o{ requests : ""
  leave_types ||--o{ requests : ""
  employments ||--o{ task_assignees : ""
  tasks ||--o{ task_assignees : ""
  task_series ||--o{ tasks : "sinh ra"
  tasks ||--o| task_reports : ""
```

### Danh sách bảng

| Nhóm | Bảng | Lưu gì | GĐ |
|---|---|---|---|
| Tài khoản | `users` | Email đăng nhập, mật khẩu đã băm | 1 |
| | `refresh_tokens` | Mỗi thiết bị đang đăng nhập một dòng | 1 |
| | `login_failures` | Các lần đăng nhập sai gần đây, để giới hạn số lần thử | 1 |
| | `password_reset_codes` | Mã OTP đã băm, số lần nhập sai | 2 |
| Công ty | `companies` | Thông tin công ty, cách chấm công, bước thiết lập đang dở | 1 |
| | `branches`, `job_titles` | Chi nhánh, chức danh | 1 |
| Nhân viên | `employments` | Một lần làm việc của một người ở một công ty | 1 |
| | `branch_managers` | Ai quản lý chi nhánh nào | 2 |
| | `employment_reviews` | Đánh giá khi nghỉ việc | 4 |
| Lịch làm | `work_schedules`, `work_schedule_days` | Lịch cố định, giờ của từng thứ | 1 |
| | `shifts` | Ca làm | 1 |
| | `employment_schedules`, `employment_shifts` | Ai theo lịch / ca nào, từ ngày nào | 1 |
| Nghỉ | `leave_types` | Loại phép | 1 |
| | `leave_type_job_titles`, `leave_balances` | Phép theo chức danh, số phép mỗi năm | 2 |
| | `holidays` | Ngày nghỉ lễ | 2 |
| Địa điểm | `check_in_places`, `check_in_place_branches` | Vị trí GPS hoặc dải IP, chi nhánh được dùng | 2 |
| Chấm công | `attendance_days` | Kết quả công của mỗi người mỗi ngày | 1 |
| | `attendance_events` | Nhật ký từng lần bấm, kể cả lần bị từ chối | 1 |
| Đơn từ | `requests` | Cả 5 loại đơn | 1 |
| | `request_decisions` | Lịch sử duyệt / từ chối | 2 |
| Công việc | `task_categories`, `tasks`, `task_assignees` | Loại việc, việc, người làm | 3 |
| | `task_series`, `task_series_assignees` | Quy tắc lặp | 3 |
| | `task_reports`, `task_report_files`, `files` | Báo cáo và ảnh (file nằm ở Azure Blob Storage) | 3 |
| Liên lạc | `notifications`, `notification_settings` | Thông báo, bật / tắt | 2 |
| | `announcements` | Thông báo nội bộ công ty | 4 |
| | `qa_tags`, `qa_questions`, `tutorial_videos` | Hỏi đáp, video | 4 |

### Các quyết định quan trọng

- **Tách `users` và `employments`.** Một người làm ở nhiều công ty chỉ có một tài khoản. Nhận lại nhân viên cũ thì tạo dòng `employments` mới, nên lịch sử cũ còn nguyên và chính là phần "quá trình làm việc".
- **Thông tin cá nhân nằm ở `employments`.** Công ty A sửa SĐT của nhân viên không làm đổi hồ sơ ở công ty B.
- **`attendance_days` lưu cả giờ dự kiến tại thời điểm đó.** Đổi lịch làm tháng này không làm sai công tháng trước.
- **`attendance_events` chỉ thêm, không sửa.** Khi có tranh cãi về giờ công thì còn dữ liệu gốc để đối chiếu.
- **Mỗi ngày một ca do database chặn**, bằng exclusion constraint. Hai người cùng xếp ca một lúc cũng không tạo được ca trùng.
- **Không lưu "quá hạn", "thử việc", "số phép đã dùng".** Ba thứ này tính từ dữ liệu sẵn có, lưu thêm sẽ dễ bị lệch.
- **Giờ lưu dạng `timestamptz`.** Ngày công tính theo múi giờ của công ty.
- **Backend phải tự kiểm tra cùng công ty.** Ví dụ `branch_id` gửi lên phải thuộc đúng công ty đang thao tác; khoá ngoại không chặn được trường hợp này.

### Cách tính công một ngày

Lịch 08:00–17:00, nghỉ trưa 60 phút, yêu cầu 480 phút. Nhân viên vào 08:15, ra 18:30, có đơn tăng ca được duyệt 17:00–18:00.

| Mục | Cách tính | Kết quả |
|---|---|---|
| Đi muộn | 08:15 − 08:00 | 15 phút |
| Về sớm | Ra sau 17:00 | 0 |
| Giờ làm | Phần nằm trong lịch, trừ nghỉ trưa: 08:15–17:00 − 60 phút | 465 phút |
| Tăng ca | Phần giao giữa giờ thực tế và giờ được duyệt: 17:00–18:00 | 60 phút |

- Tính theo giờ và phút, bỏ giây: vào 08:00:59 vẫn là đúng giờ.
- Ca làm chỉ khai số phút nghỉ thì coi giờ nghỉ nằm giữa ca. Ai về trước giờ nghỉ không bị trừ.
- Không có ca vẫn chấm công được. Giờ vào, giờ ra được ghi lại nhưng giờ làm = 0, vì tăng ca cần đơn được duyệt.
- Mỗi ngày công chỉ có một lần vào và một lần ra.

### Lần bấm thuộc ngày công nào

| Trường hợp | Tính vào |
|---|---|
| Ca đêm 22:00–06:00, ra lúc 06:05 sáng hôm sau | Ngày bắt đầu ca |
| Ca bắt đầu 00:00, đến lúc 23:50 (sớm tối đa 2 giờ) | Ngày của ca đó |
| Quên tan ca | Quá 6 giờ sau khi hết ca thì ngày đó thành "Quên tan ca", giờ làm = 0; lần bấm sau là ngày mới |

---

## 3. API

### Quy ước

- Tiền tố `/api/v1`. Trong bảng, `{c}` là viết gọn của `/companies/{company_id}`.
- Access token (JWT, sống 15 phút) gửi trong header. Refresh token nằm trong cookie `HttpOnly`.
- Mọi API dưới `{c}` kiểm tra người gọi có thuộc công ty đó không. Q gọi tới chi nhánh khác nhận 403.
- Danh sách dùng `?page=1&page_size=50`, trả về `{ "items": [], "total": 0 }`.
- Lỗi trả về `{ "code": "wrong_location", "message": "...", "fields": {} }`. Frontend dựa vào `code`, không dựa vào `message`.
- Mã lỗi: 401 chưa đăng nhập, 403 không có quyền, 404 không thấy, 409 xung đột trạng thái, 422 dữ liệu sai.

### Tài khoản

| Method | Đường dẫn | Quyền | Ghi chú | GĐ |
|---|---|---|---|---|
| POST | `/auth/register` | — | Tạo tài khoản, công ty và chi nhánh đầu tiên trong một transaction | 1 |
| POST | `/auth/login` | — | Sai 10 lần trong 15 phút thì tạm chặn email đó (429) | 1 |
| POST | `/auth/refresh` | — | Đổi refresh token mới | 1 |
| POST | `/auth/logout` | Tất cả | Huỷ phiên của thiết bị này | 1 |
| GET | `/me` | Tất cả | Tài khoản, các công ty, chi nhánh và quyền ở từng nơi | 1 |
| PUT | `/auth/first-password` | Tất cả | Đặt mật khẩu riêng thay mật khẩu tạm; huỷ các phiên khác | 1 |
| PATCH | `/me` | Tất cả | Tên hiển thị, ngôn ngữ | 1 |
| PUT | `/me/password` | Tất cả | Cần mật khẩu cũ; huỷ các phiên khác | 1 |
| POST | `/auth/password-reset` | — | Gửi OTP. Luôn trả 202 để không lộ email nào có tài khoản | 2 |
| POST | `/auth/password-reset/verify` | — | Đúng OTP thì trả token dùng một lần; sai 5 lần thì khoá mã | 2 |
| POST | `/auth/password-reset/confirm` | — | Đặt mật khẩu mới, huỷ mọi phiên | 2 |

### Công ty và cài đặt

| Method | Đường dẫn | Quyền | Ghi chú | GĐ |
|---|---|---|---|---|
| POST | `/companies` | C | Tạo thêm công ty | 4 |
| GET, PATCH | `{c}` | C sửa, Q xem | Thông tin, cách chấm công | 1 |
| PUT | `{c}/onboarding` | C | Lưu bước đang dở | 1 |
| GET, POST | `{c}/branches` | C thêm, Q xem | Q chỉ nhận chi nhánh của mình | 1 |
| GET, PATCH, DELETE | `{c}/branches/{id}` | C sửa, Q xem | Còn nhân viên thì không xoá được (409) | 1 |
| GET, POST | `{c}/job-titles` | C Q | | 1 |
| PATCH, DELETE | `{c}/job-titles/{id}` | C Q | | 1 |
| GET, POST | `{c}/work-schedules` | C Q | Kèm giờ của từng thứ | 1 |
| PUT, DELETE | `{c}/work-schedules/{id}` | C Q | Đang có người dùng thì không xoá được | 1 |
| GET, POST | `{c}/shifts` | C Q | | 1 |
| PUT, DELETE | `{c}/shifts/{id}` | C Q | | 1 |
| GET | `{c}/managers` | C Q | | 2 |
| PUT, DELETE | `{c}/managers/{employment_id}` | C | PUT nhận danh sách `branch_ids` | 2 |
| GET, POST | `{c}/check-in-places` | C Q | `kind` = `gps` hoặc `network` | 2 |
| PUT, DELETE | `{c}/check-in-places/{id}` | C Q | | 2 |
| GET | `{c}/check-in-places/my-ip` | C Q | IP hiện tại, để điền nhanh khi đang ở công ty | 2 |

### Nhân viên

| Method | Đường dẫn | Quyền | Ghi chú | GĐ |
|---|---|---|---|---|
| GET | `{c}/employees` | C Q | `branch_id`. Trả hết người đang làm của chi nhánh; tìm và lọc thử việc làm ở trình duyệt | 1 |
| POST | `{c}/employees` | C Q | Trả `temporary_password` một lần duy nhất; để trống khi email đã có tài khoản | 1 |
| GET, PUT | `{c}/employees/{id}` | C Q | Lương chỉ có trong API này, không có trong danh sách | 1 |
| PUT | `{c}/employees/{id}/assignment` | C Q | Nhận `effective_from` (từ hôm nay) và lịch hoặc ca theo thứ; thay mọi giờ làm từ ngày đó | 1 |
| POST | `{c}/employees/{id}/temporary-password` | C Q | Tạo mật khẩu tạm mới, chỉ khi người đó chưa đặt mật khẩu riêng và không dùng tài khoản ở công ty khác | 1 |
| GET | `{c}/employees/{id}/performance` | C Q | `period` = `day` / `week` / `month` | 3 |
| POST | `{c}/employees/{id}/renew` | C Q | Ngày hết hợp đồng mới | 4 |
| POST | `{c}/employees/{id}/terminate` | C Q | `resigned` hoặc `fired`, đánh giá không bắt buộc | 4 |
| POST | `{c}/employees/{id}/rehire` | C Q | Tạo lần làm việc mới | 4 |
| GET | `{c}/employees/{id}/previous-works` | C Q | Chỉ trả tên công ty, chức danh, thời gian | 4 |

### Chấm công và đơn từ (phía quản lý)

| Method | Đường dẫn | Quyền | Ghi chú | GĐ |
|---|---|---|---|---|
| GET | `{c}/attendance/board` | C Q | `date`, `branch_id`. Mỗi nhân viên một dòng, có số điện thoại, lịch và giờ thực tế | 1 |
| GET | `{c}/attendance/summary` | C Q | `from`, `to`, `branch_id`, `filter` = `on_time` / `late` / `early` / `overtime` | 1 |
| GET | `{c}/employees/{id}/attendance` | C Q | `from`, `to` | 1 |
| GET | `{c}/attendance/{day_id}` | C Q | Chi tiết ngày kèm nhật ký bấm | 1 |
| GET | `{c}/requests` | C Q | Lọc `kind`, `status`, `branch_id` | 1 |
| GET | `{c}/requests/{id}` | C Q | | 1 |
| POST | `{c}/requests/{id}/decision` | C Q | `approved` / `rejected`. Tính lại công trong cùng transaction | 1 |

### Góc nhân viên

| Method | Đường dẫn | Ghi chú | GĐ |
|---|---|---|---|
| GET | `{c}/me/today` | Ca hôm nay, trạng thái, tổng giờ tuần / tháng | 1 |
| POST | `{c}/me/check-in` | Nhận `latitude`, `longitude`, `accuracy_m`. Giờ và IP lấy ở server | 1 |
| POST | `{c}/me/check-out` | Như trên | 1 |
| GET | `{c}/me/attendance` | `month=2026-12` | 1 |
| GET, POST | `{c}/me/requests` | Tăng ca gửi trong ngày hoặc ngày đã qua: 422 | 1 |
| DELETE | `{c}/me/requests/{id}` | Rút đơn khi còn chờ duyệt | 1 |
| GET | `{c}/me/leave-balances` | Phép còn lại | 2 |
| GET | `{c}/me/profile` | Hồ sơ ở công ty này | 1 |
| GET | `{c}/me/tasks` | `status`, `category_id`, `overdue` | 3 |
| POST | `{c}/me/tasks/{id}/start` | Chưa làm → Đang làm | 3 |
| POST | `{c}/me/tasks/{id}/submit` | Báo cáo + `file_ids` → Chờ xác nhận | 3 |
| GET | `{c}/me/performance` | Kết quả công việc của tôi | 3 |
| GET | `/me/previous-works` | Quá trình ở các công ty | 4 |

### Nghỉ phép, công việc, thông báo

| Method | Đường dẫn | Quyền | Ghi chú | GĐ |
|---|---|---|---|---|
| GET, POST | `{c}/leave-types` | C Q | N gọi GET để chọn loại phép | 1 |
| PUT, DELETE | `{c}/leave-types/{id}` | C Q | Đã có đơn dùng thì ẩn đi, không xoá hẳn | 1 |
| GET, POST | `{c}/holidays` | C Q | | 2 |
| PUT, DELETE | `{c}/holidays/{id}` | C Q | | 2 |
| GET, POST | `{c}/task-categories` | C Q | | 3 |
| PATCH, DELETE | `{c}/task-categories/{id}` | C Q | | 3 |
| GET, POST | `{c}/tasks` | C Q | Có `repeat` thì tạo cả quy tắc lặp | 3 |
| GET, PATCH, DELETE | `{c}/tasks/{id}` | C Q | Đã bắt đầu thì không xoá được | 3 |
| POST | `{c}/tasks/{id}/confirm` | C Q | Chờ xác nhận → Xong | 3 |
| PATCH, DELETE | `{c}/task-series/{id}` | C Q | Chỉ ảnh hưởng các lần chưa bắt đầu | 3 |
| POST | `{c}/files` | Tất cả | Trả URL tạm để tải ảnh thẳng lên Azure Blob Storage | 3 |
| GET | `/notifications` | Tất cả | Kèm `unread_count` | 2 |
| POST | `/notifications/read` | Tất cả | Theo danh sách `ids` hoặc tất cả | 2 |
| GET, PUT | `/notification-settings` | Tất cả | | 2 |
| GET, POST | `{c}/announcements` | C Q tạo, N xem | | 4 |
| PUT, DELETE | `{c}/announcements/{id}` | C Q | | 4 |
| GET | `/qa/questions` | Tất cả | `tag_id`, `q`, `mine=true` | 4 |
| POST | `/qa/questions` | Tất cả | Gửi câu hỏi | 4 |
| POST | `/qa/questions/{id}/answer` | H | | 4 |
| GET | `/qa/tags`, `/qa/videos` | Tất cả | | 4 |

Thêm hai API cho Azure: `GET /healthz` (app còn sống) và `GET /readyz` (kết nối được database).

### Việc chạy tự động hằng đêm

Chạy bằng Azure Container Apps Job, không chạy trong web server. Web có nhiều bản chạy cùng lúc nên sẽ bị chạy trùng.

| Việc | GĐ |
|---|---|
| Tạo dòng công cho ngày mới, để người vắng mặt cũng hiện trên bảng | 1 |
| Nhắc vào ca (chạy mỗi 5 phút, không phải hằng đêm) | 2 |
| Chuyển hoặc huỷ phép dư khi sang năm mới | 2 |
| Tạo việc từ quy tắc lặp, báo việc quá hạn | 3 |
| Báo sắp hết hợp đồng, chuyển người hết hạn sang đã nghỉ | 4 |

### Lưu ý khi deploy

- **Trình duyệt chỉ gọi Next.js**, Next.js chuyển tiếp `/api/*` sang FastAPI. Cookie đăng nhập nhờ vậy cùng một domain, không cần mở CORS.
- **Kiểm tra IP công ty cần IP thật của người dùng.** Qua hai lớp trung gian, FastAPI chỉ thấy IP của Next.js. Phải đọc `X-Forwarded-For`, chỉ tin phần do Azure thêm vào, và để FastAPI ở chế độ ingress nội bộ. Nếu không, ai cũng tự khai IP được.
- Cần thử riêng việc này trên Azure trước khi làm phần chấm công bằng mạng.

---

## 4. UI

### Hướng thiết kế: sáng, có chiều sâu

- Nền xám rất nhạt, nội dung nằm trên thẻ trắng bo góc, bóng đổ nhẹ. Không kẻ ô dày, không khối màu đậm.
- Trong web, menu nằm bên trái: logo, nơi làm việc, các màn, tài khoản ở dưới cùng. Dưới 1024px, menu thành thanh trên đầu trang.
- Mỗi người có một hình tròn chữ cái với màu riêng để tìm nhanh trong danh sách.
- Chỉ hai màu có ý nghĩa: **xanh lá** là đang làm hoặc đã làm, **đỏ** là có vấn đề (muộn, về sớm, quá hạn).
- Tiêu đề lớn, nhiều khoảng trống, mỗi màn một việc chính.

### Khác gì so với tài liệu gốc

| | Tài liệu gốc | Bản thiết kế lại |
|---|---|---|
| Thiết bị | Màn điện thoại | Máy tính là chính, tự co lại trên điện thoại |
| Màu | Xanh dương cho công ty, cam cho nhân viên | Trắng, xám nhạt, điểm xanh lá; chung cho mọi quyền |
| Điều hướng | Thanh tab dưới đáy | Menu bên trái; trên điện thoại là thanh trên đầu trang |
| Màn chính | Con số tổng và danh sách | Số người đang trong ca, những người cần để ý, dưới là mỗi người một dòng kèm thanh giờ làm |
| Chấm công | Vuốt | Giờ hiện tại thật lớn và một nút |
| Duyệt đơn | Mở từng đơn | Danh sách bên trái, chi tiết bên phải, duyệt liên tục |
| Bảng công tháng | Danh sách | Cả chi nhánh trên một bảng, ô là số giờ làm |
| Công việc | Ba tab | Bốn cột theo trạng thái |
| Xếp lịch | Từng nhân viên một | Bảng cả tuần của cả chi nhánh |

### Thanh giờ làm

Thanh xám là giờ theo lịch, phần xanh là giờ đã làm (ghi số giờ ngay trong thanh), sọc đỏ là giờ phải có mặt mà chưa có, vạch đen là bây giờ. Đoạn viền rỗng là tăng ca được duyệt (chưa làm). Dùng lại ở màn hôm nay, chi tiết ngày, đơn từ và màn của nhân viên.

### Màu và chữ

| Vai trò | Mã màu |
|---|---|
| Nền trang và vùng phụ / thẻ / nút đang chọn | `#F2F3F5` / `#FFFFFF` / `#E5E6EA` |
| Chữ chính, nút chính / chữ phụ | `#1D1D1F` / `#63636A` |
| Đang làm: thanh / chữ và nút | `#45D06A` → `#2FB856` / `#1F7A35` |
| Có vấn đề | `#C9281D` |

- Font hệ thống: San Francisco trên máy Apple, Be Vietnam Pro trên máy khác.
- Trạng thái luôn có chữ đi kèm, không chỉ dựa vào màu.

### Danh sách màn hình

| Đường dẫn Next.js | Màn | Quyền | GĐ |
|---|---|---|---|
| `/` | Giới thiệu, trang công khai cho Google | — | 1 |
| `/login`, `/register`, `/forgot-password` | Vào hệ thống | — | 1–2 |
| `/setup` | Thiết lập ban đầu | C | 1 |
| `/w/[company]/today` | Hôm nay: ai đang làm, ai muộn, ai nghỉ | C Q | 1 |
| `/w/[company]/attendance` | Bảng công tháng, chi tiết từng ngày | C Q | 1 |
| `/w/[company]/requests` | Duyệt đơn | C Q | 1 |
| `/w/[company]/employees`, `/employees/new`, `/employees/[id]` | Nhân viên: danh sách, thêm, hồ sơ và giờ làm | C Q | 1 |
| `/w/[company]/roster` | Lịch làm theo tuần | C Q | 1 |
| `/w/[company]/tasks` | Công việc | C Q | 3 |
| `/w/[company]/time-off` | Ngày lễ và loại phép | C Q | 2 |
| `/w/[company]/settings` | Công ty, chi nhánh, quản lý, địa điểm chấm công | C Q | 1–2 |
| `/w/[company]/announcements`, `/help` | Thông báo nội bộ, hỏi đáp | Tất cả | 4 |
| `/w/[company]/my/today` | Chấm công của tôi | N | 1 |
| `/w/[company]/my/attendance` | Công của tôi | N | 1 |
| `/w/[company]/my/requests` | Đơn của tôi | N | 1 |
| `/w/[company]/my/tasks` | Việc của tôi | N | 3 |
| `/w/[company]/my/profile` | Hồ sơ | N | 1 |

---

## 5. Câu hỏi chưa chốt

Tôi đã chọn tạm một hướng để thiết kế không bị dừng. Hướng nào không đúng thì đổi lại.

| Câu hỏi | Đang chọn tạm |
|---|---|
| Đơn đi muộn / về sớm được duyệt thì có tính đủ giờ không? Tài liệu gốc không nói | Không. Chỉ ghi nhận là có phép, giờ làm vẫn tính thực tế |
| Việc giao cho cả nhóm thì xong chung hay từng người xong riêng? | Xong chung, một báo cáo |
| Báo cáo công việc chưa đạt thì trả lại được không? Tài liệu gốc chỉ có "xác nhận" | Chưa có nút trả lại |
| Có nhập lương nhưng không có chức năng tính lương | Chỉ lưu, không tính |
| Ai là "admin của app" trả lời hỏi đáp? | Tài khoản có cờ quản trị hệ thống, chưa thiết kế màn riêng |
| Quản lý chi nhánh có được xem lương nhân viên không? | Có, trong chi nhánh của mình |
| "Sắp hết hợp đồng" là còn bao nhiêu ngày? | 30 ngày |
| Công ty khác xem được quá trình làm việc cũ có cần nhân viên đồng ý không? Đây là dữ liệu cá nhân | Chỉ hiện công ty, chức danh, thời gian; không hiện đánh giá, lương |
