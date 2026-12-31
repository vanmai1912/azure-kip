# Kíp

Web chấm công cho quán và cửa hàng: chủ quán xem hôm nay ai đi làm, ai trễ, ai về sớm; nhân viên chấm công vào và ra.

| Phần | Công nghệ | Thư mục |
|---|---|---|
| Frontend | Next.js, React, Tailwind CSS | [frontend/](frontend/) |
| Backend | FastAPI, SQLAlchemy, Alembic | [backend/](backend/) |
| Database | PostgreSQL 17 | |
| CI/CD | GitHub Actions, GitHub Container Registry (GHCR) | [.github/workflows/](.github/workflows/) |
| Chạy thật | 2 máy ảo Azure sau Load Balancer, Docker Compose, Caddy (HTTPS) | [deploy/](deploy/), [docker-compose.prod.yml](docker-compose.prod.yml) |

Tài liệu khác: [deploy từng bước và thêm máy ảo](docs/deploy-tung-buoc.md), [thiết kế tính năng, database và API](docs/thiet-ke-kip.md), [quy ước code](docs/quy-uoc-code.md).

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
Load Balancer kip-lb        tên miền trỏ vào đây
   ├──▶ kip-vm    ─┐
   └──▶ kip-vm-2  ─┤        hai máy chạy giống hệt nhau
                   ▼
     Azure Database for PostgreSQL
```

Trên mỗi máy ảo:

| Container | Việc |
|---|---|
| `caddy` | Nhận cổng 80 và 443, lo chứng chỉ HTTPS |
| `web` | Next.js, chuyển tiếp `/api/*` cho `api` |
| `api` | FastAPI |
| `gate` | Trả lời Load Balancer rằng máy còn khoẻ, ở cổng 8081. Tắt nó là rút máy khỏi vòng phục vụ |

- Máy ảo không có IP công khai. Khách đi vào và máy ảo gọi ra ngoài đều qua Load Balancer.
- Database chỉ cho IP của Load Balancer vào.
- Header `X-Served-By` cho biết máy nào đã trả lời.

## CI/CD

```
push lên main
 ├─ CI   kiểm tra và test → build image → chạy thử cả cụm → đẩy lên GHCR
 └─ CD   lần lượt từng máy: đăng nhập Azure → chạy deploy.sh trên máy ảo → mở thử web qua HTTPS
```

| File | Việc |
|---|---|
| [pipeline.yml](.github/workflows/pipeline.yml) | Quyết định khi nào chạy, gọi CI rồi tới CD |
| [ci.yml](.github/workflows/ci.yml) | Kiểm tra code, build, chạy thử và đẩy image |
| [cd.yml](.github/workflows/cd.yml) | Đăng nhập Azure, deploy, kiểm tra web |
| [deploy.sh](deploy/deploy.sh) | Chạy trên máy ảo mỗi lần deploy: kéo image, chạy migration, rút máy khỏi Load Balancer, thay container |
| [setup-server.sh](deploy/setup-server.sh) | Chạy tay **một lần**, chỉ ở máy ảo đầu tiên |

- Pull request chỉ chạy CI. CD chỉ chạy ở nhánh `main`, khi CI xanh và đã có biến `DOMAIN`.
- Biến `SERVERS` trên GitHub là danh sách máy cần deploy, dạng `["kip-rg/kip-vm-2","kip-rg/kip-vm"]`. Deploy theo đúng thứ tự này.
- Máy đang cập nhật không nhận khách, máy còn lại phục vụ. Một máy lỗi thì dừng, các máy sau giữ nguyên phiên bản cũ.
- Lỗi khi kéo image hoặc chạy migration thì phiên bản đang chạy vẫn hoạt động.
- Trong lúc deploy, code cũ và mới dùng chung database, nên migration phải để code cũ vẫn chạy được. Ví dụ muốn xoá một cột thì deploy code không dùng cột đó trước, lần sau mới xoá.
- Chỉ sửa tài liệu thì thêm `[skip ci]` vào nội dung commit để không deploy.
- Muốn quay lại bản cũ: `git revert <commit>` rồi push. Lệnh này không hoàn tác thay đổi của migration.

### GitHub đăng nhập Azure thế nào

Dùng OIDC, không lưu mật khẩu Azure ở GitHub:

1. Mỗi lần deploy, GitHub cấp một token có chữ ký, ghi rõ repo và nhánh đang chạy.
2. Azure so token với **Federated credentials** của danh tính `kip-github`: chỉ nhận repo này, nhánh `main`.
3. Khớp thì Azure cấp quyền tạm. Danh tính này có role **Virtual Machine Contributor**, chỉ trên các máy ảo của Kíp.

## Dựng lại từ đầu, thêm hoặc bỏ máy ảo

Xem [deploy từng bước](docs/deploy-tung-buoc.md):

- [Dựng từ đầu](docs/deploy-tung-buoc.md#bước-1-chuẩn-bị-code): database, máy ảo, Load Balancer, cho phép GitHub deploy.
- [Thêm một máy ảo mới](docs/deploy-tung-buoc.md#thêm-một-máy-ảo-mới)
- [Bỏ một máy ảo](docs/deploy-tung-buoc.md#bỏ-một-máy-ảo)
- [Gia hạn chứng chỉ HTTPS](docs/deploy-tung-buoc.md#gia-hạn-chứng-chỉ-https): cần xem lại trước cuối tháng 2/2027.

## Lệnh hay dùng trên máy ảo

SSH đi qua Load Balancer, mỗi máy một cổng: `2201` vào `kip-vm`, `2202` vào `kip-vm-2`. Chỉ IP đã khai trong `kip-vm-nsg` vào được.

```bash
ssh -p 2201 -i ~/.ssh/kip-vm_key.pem azureuser@<tên miền>
```

Trên máy ảo:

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

Lỗi khi dựng Load Balancer và máy ảo: xem [các lỗi đã gặp](docs/deploy-tung-buoc.md#lỗi-đã-gặp).
