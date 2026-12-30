# Quy ước code Kíp

## Định dạng

- Mọi file thụt lề **2 space**, kể cả Python. Cấu hình ở `.editorconfig` và `backend/pyproject.toml`.
- Python do `ruff` định dạng, không chỉnh tay. File migration mới cũng tự định dạng.
- Comment trong code viết tiếng Anh.

Trước khi commit:

```bash
docker compose exec api ruff check --fix .
docker compose exec api ruff format .
docker compose exec api pytest
docker compose exec web yarn lint
docker compose exec web yarn tsc --noEmit
```

## Dữ liệu mẫu và migration

```bash
# Tạo công ty mẫu để thử. Chạy lại thì làm mới từ đầu, không đụng dữ liệu khác
docker compose exec api python -m scripts.seed_demo

# Tạo migration sau khi sửa models.py. Tên file bắt đầu bằng giờ hiện tại
docker compose exec api alembic revision --autogenerate --rev-id $(date +%Y%m%d%H%M%S) -m "mô tả bằng tiếng Anh"
docker compose exec api alembic upgrade head
```

Email và mật khẩu của tài khoản mẫu nằm ở đầu file `backend/scripts/seed_demo.py`.

## Next.js: chọn cách render

| Loại trang | Cách render | Đặt ở | Google |
|---|---|---|---|
| Công khai, ai xem cũng giống nhau: giới thiệu, đăng ký, đăng nhập | **SSG**: HTML tạo sẵn lúc build | `app/(public)` | Có |
| Công khai, dữ liệu lấy từ database: hỏi đáp, bài viết | **SSR**: server lấy dữ liệu rồi trả HTML đủ nội dung | `app/(public)` | Có |
| Sau đăng nhập: chấm công, nhân viên, đơn từ | **CSR**: trình duyệt gọi API | `app/(app)` | Không (`noindex`) |

- Mặc định là Server Component. Chỉ thêm `"use client"` cho phần cần tương tác, và đặt ở component nhỏ nhất có thể.
- Trang trong `(public)` không được chờ kiểm tra đăng nhập mới hiện nội dung, nếu không Google chỉ thấy trang trống.
- Dữ liệu của trang công khai phải lấy ở server, không lấy trong `useEffect`.
- Phần dùng dữ liệu theo từng request (`params`, `searchParams`, `cookies`) phải nằm trong `<Suspense>`.
- Trang sau đăng nhập không dùng SSR: access token chỉ nằm trong bộ nhớ trình duyệt nên server không đọc được.
- Mỗi `page.tsx` trong `app/(app)` thêm `export const instant = false;`, nếu không Next báo cảnh báo khi chạy dev.

## Bố cục màn hình

- Kíp là web: thiết kế cho laptop trước, rồi co lại cho máy tính bảng và điện thoại.
- Nội dung trải hết chiều ngang màn hình. Dùng `PAGE_WIDTH` trong `frontend/components/ui.tsx`, không đặt cột hẹp ở giữa.
- Kiểm tra ở các bề rộng 1440, 1024, 768 và 390: không có thanh cuộn ngang.

## SEO cho trang công khai

Thêm một trang công khai mới thì làm đủ 3 bước:

1. Đặt trang trong `app/(public)`.
2. Thêm đường dẫn vào `PUBLIC_PATHS` ở `frontend/lib/site.ts`. Sitemap tự cập nhật.
3. Khai báo `metadata` bằng `publicMetadata()`: tiêu đề và mô tả riêng, canonical, Open Graph.

Mỗi trang có đúng một `<h1>`. Link dùng `<Link>`, ảnh dùng `next/image` và có `alt`.

`SITE_URL` là địa chỉ thật của web, phải truyền lúc build image, vì HTML tĩnh chứa sẵn địa chỉ này.
