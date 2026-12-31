# Kíp

Web chấm công cho quán và cửa hàng: chủ quán xem hôm nay ai đi làm, ai trễ, ai về sớm; nhân viên chấm công vào và ra.

| Phần | Công nghệ | Thư mục |
|---|---|---|
| Frontend | Next.js, React, Tailwind CSS | [frontend/](frontend/) |
| Backend | FastAPI, SQLAlchemy, Alembic | [backend/](backend/) |
| Database | PostgreSQL 17 | |
| CI/CD | GitHub Actions, GitHub Container Registry (GHCR) | [.github/workflows/](.github/workflows/) |
| Chạy thật | Máy ảo Azure, Docker Compose, Caddy (HTTPS) | [deploy/](deploy/), [docker-compose.prod.yml](docker-compose.prod.yml) |

Tài liệu khác: [thiết kế tính năng, database và API](docs/thiet-ke-kip.md), [quy ước code](docs/quy-uoc-code.md).

## Chạy trên máy local

Chỉ cần cài Docker.

```bash
docker compose up -d
docker compose exec api alembic upgrade head          # tạo bảng
docker compose exec api python -m scripts.seed_demo   # tạo dữ liệu mẫu
```

- Web: http://localhost:3009
- Tài liệu API: http://localhost:8000/docs

Tài khoản mẫu nằm ở đầu file [seed_demo.py](backend/scripts/seed_demo.py). Các lệnh kiểm tra trước khi commit nằm trong [quy ước code](docs/quy-uoc-code.md).

## Hệ thống chạy thật

```
Trình duyệt
   │ HTTPS
   ▼
Máy ảo kip-vm
├── caddy   nhận cổng 80 và 443, tự xin và gia hạn chứng chỉ HTTPS
├── web     Next.js, chuyển tiếp /api/* cho api
└── api     FastAPI
     │ chỉ IP của máy ảo được phép vào
     ▼
Azure Database for PostgreSQL
```

Chỉ `caddy` mở ra internet.

## CI/CD

```
push lên main
 ├─ CI   kiểm tra và test → build image → chạy thử cả cụm → đẩy lên GHCR
 └─ CD   đăng nhập Azure → chạy deploy.sh trên máy ảo → mở thử web qua HTTPS
```

| File | Việc |
|---|---|
| [pipeline.yml](.github/workflows/pipeline.yml) | Quyết định khi nào chạy, gọi CI rồi tới CD |
| [ci.yml](.github/workflows/ci.yml) | Kiểm tra code, build, chạy thử và đẩy image |
| [cd.yml](.github/workflows/cd.yml) | Đăng nhập Azure, deploy, kiểm tra web |
| [deploy.sh](deploy/deploy.sh) | Chạy trên máy ảo mỗi lần deploy: kéo image, chạy migration, thay container |
| [setup-server.sh](deploy/setup-server.sh) | Chạy tay **một lần** khi dựng máy ảo mới |

- Pull request chỉ chạy CI. CD chỉ chạy ở nhánh `main`, khi CI xanh và đã có biến `DOMAIN`.
- Lỗi khi kéo image hoặc chạy migration thì phiên bản đang chạy vẫn hoạt động.
- Chỉ sửa tài liệu thì thêm `[skip ci]` vào nội dung commit để không deploy.
- Muốn quay lại bản cũ: `git revert <commit>` rồi push. Lệnh này không hoàn tác thay đổi của migration.

### GitHub đăng nhập Azure thế nào

Dùng OIDC, không lưu mật khẩu Azure ở GitHub:

1. Mỗi lần deploy, GitHub cấp một token có chữ ký, ghi rõ repo và nhánh đang chạy.
2. Azure so token với **Federated credentials** của danh tính `kip-github`: chỉ nhận repo này, nhánh `main`.
3. Khớp thì Azure cấp quyền tạm. Danh tính này có role **Virtual Machine Contributor**, chỉ trên `kip-vm`.

## Dựng lại từ đầu trên Azure

### 1. Tạo tài nguyên

| Tài nguyên | Cấu hình |
|---|---|
| Máy ảo `kip-vm`, resource group `kip-rg` | Ubuntu 24.04, đã cài Docker. Mở port 80 và 443; port 22 chỉ cho IP của bạn. Máy 1 GB RAM nên thêm 2 GB swap |
| DNS name của máy ảo | Tên miền miễn phí dạng `<tên>.<region>.cloudapp.azure.com` |
| PostgreSQL flexible server | Bản 17, admin tên `pgadmin`, cùng region với máy ảo |

Trên PostgreSQL server:

- **Networking**: Public access, firewall chỉ thêm IP của máy ảo.
- **Server parameters** → `azure.extensions`: chọn `CITEXT` và `BTREE_GIST`.
- **Databases**: tạo database `kip`.

Dùng tên khác cho máy ảo hoặc resource group thì sửa trong [cd.yml](.github/workflows/cd.yml).

### 2. Chuẩn bị máy ảo

SSH vào máy ảo rồi chạy:

```bash
curl -fsSLO https://raw.githubusercontent.com/vanmai1912/azure-kip/main/deploy/setup-server.sh
sudo bash setup-server.sh <địa chỉ database> <tên miền>
```

Script hỏi mật khẩu `pgadmin`, tạo tài khoản database riêng cho app và ghi mật khẩu vào `/opt/kip/.env`. File này chỉ nằm trên máy ảo, **không đưa lên GitHub**.

### 3. Cho phép GitHub deploy

Trên Azure:

1. Tạo **Managed identity** tên `kip-github`.
2. Trong `kip-github` → **Federated credentials** → **Add**, chọn scenario GitHub Actions, điền repo này và nhánh `main`. Organization ID và Repository ID là hai số `id` ở `https://api.github.com/repos/<tài khoản>/<repo>`.
3. Trong `kip-vm` → **Access control (IAM)**: gán role **Virtual Machine Contributor** cho `kip-github`.

Trên GitHub, **Settings** → **Secrets and variables** → **Actions**:

| Loại | Tên | Giá trị |
|---|---|---|
| Secret | `AZURE_CLIENT_ID` | Client ID của `kip-github` |
| Secret | `AZURE_TENANT_ID` | Tenant ID trong Microsoft Entra ID |
| Secret | `AZURE_SUBSCRIPTION_ID` | Subscription ID |
| Variable | `DOMAIN` | Tên miền, không có `https://`. Tạo sau cùng vì có biến này thì CD mới chạy |

Sau đó push lên `main`, hoặc vào tab **Actions** chọn **Re-run all jobs**.

## Lệnh hay dùng trên máy ảo

```bash
cd /opt/kip
sudo docker compose ps                      # container nào đang chạy
sudo docker compose logs --tail 100 api     # log của api, đổi thành web hoặc caddy nếu cần
sudo docker compose restart api             # khởi động lại api
```

Mở database bằng tài khoản của app:

```bash
sudo sh -c '. /opt/kip/.env; docker run --rm -it postgres:17 psql "$(echo $DATABASE_URL | sed s/+psycopg//)"'
```

## Lỗi hay gặp

| Lỗi | Cách xử lý |
|---|---|
| Đẩy image báo `denied` ở lần đầu | GHCR từ chối lần push đầu tiên của gói mới. Bấm **Re-run failed jobs**, mỗi gói mới có thể mất một lần |
| Máy ảo không kéo được image | Kiểm tra gói `kip-api` và `kip-web` trên GitHub đang ở chế độ **Public** |
| `permission denied for schema public` | Tài khoản `kip` chưa có quyền tạo bảng. Dùng `pgadmin` chạy `GRANT ALL ON SCHEMA public TO kip;` trong database `kip` |
| `cd` hiện **Skipped** | Chưa có biến `DOMAIN`, hoặc không phải nhánh `main` |
| Bước đăng nhập Azure báo lỗi | So Subject trong thông báo lỗi với Subject trong Federated credentials |
| Mở web bằng IP báo lỗi SSL | Đúng như thiết kế: chỉ vào được bằng tên miền |
