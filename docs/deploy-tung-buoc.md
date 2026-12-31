# Deploy một ứng dụng lên Azure, từng bước

Ghi lại theo lần dựng Kíp, để dựng lại hoặc làm cho ứng dụng khác. Chỉ muốn thêm máy ảo thì xem thẳng [Thêm một máy ảo mới](#thêm-một-máy-ảo-mới).

> Lần dựng thật, `kip-vm` có IP riêng trước rồi mới chuyển sang Load Balancer. Các bước dưới đây đã xếp lại cho gọn, dùng Load Balancer ngay từ đầu. Từng bước đều đã làm thật, nhưng chưa chạy lại trọn vẹn theo đúng thứ tự này.

## Hệ thống sau khi xong

```
Khách ─ https://<tên miền> ─▶ Load Balancer ─┬─▶ kip-vm   ─┐
                                             └─▶ kip-vm-2 ─┤
                                                           ▼
                      PostgreSQL ◀─ outbound rule (IP của Load Balancer)

git push ─▶ GitHub Actions ─▶ Azure ─▶ chạy deploy.sh trên từng máy
```

Máy ảo không có IP công khai. Mọi thứ vào và ra đều qua Load Balancer.

## Giá trị cần thay khi làm ứng dụng khác

| Thứ | Của Kíp |
|---|---|
| Resource group | `kip-rg` |
| Máy ảo | `kip-vm`, `kip-vm-2` |
| Tường lửa máy ảo (NSG) | `kip-vm-nsg` |
| Load Balancer, IP của nó, pool | `kip-lb`, `kip-lb-ip`, `lb-pool` |
| Database, tài khoản database của app | `kip`, `kip` (ghi trong `setup-server.sh`) |
| Danh tính cho GitHub | `kip-github` |
| Tên cụm container | `kip-prod` (ghi trong `docker-compose.prod.yml`) |
| Tên image | `kip-api`, `kip-web` (ghi trong `docker-compose.prod.yml`) |

Trong bài: `<tên miền>` dạng `ten.eastasia.cloudapp.azure.com`, `<server db>` dạng `ten.postgres.database.azure.com`.

---

## Bước 1. Chuẩn bị code

- [ ] Mỗi phần (api, web) có `Dockerfile`.
- [ ] `docker-compose.prod.yml` chạy được cả cụm, chỉ `caddy` mở cổng 80 và 443.
- [ ] Có địa chỉ kiểm tra sức khoẻ, không cần đăng nhập. Kíp dùng `/api/healthz`.
- [ ] Có service `gate` ở cổng 8081 để Load Balancer hỏi thăm. Tắt riêng nó là rút máy khỏi vòng phục vụ mà web vẫn chạy.
- [ ] Mật khẩu và khoá đọc từ biến môi trường, không nằm trong code.
- [ ] Có file CI, CD, `deploy.sh`, `setup-server.sh`.

Push lên `main`. Lúc này CI chạy, còn CD hiện **Skipped** vì chưa có biến `DOMAIN`.

CI lần đầu có thể báo `denied` khi đẩy image: bấm **Re-run failed jobs**, mỗi gói mới có thể mất một lần. Sau đó kiểm tra các gói trên GitHub đang ở chế độ **Public**.

## Bước 2. Tạo database

Portal → **Azure Database for PostgreSQL flexible server** → **Create**:

| Ô | Giá trị |
|---|---|
| Region | Cùng region với máy ảo |
| Version | 17 |
| Workload type | Development |
| Compute + storage | Burstable **B1ms**, **32 GiB**, tắt autogrow |
| High availability | Disabled |
| Authentication | PostgreSQL authentication only, admin `pgadmin` |
| Networking | **Public access**. **Không** tick "Allow public access from any Azure service" |

Một server chứa được nhiều database, nên các dự án nhỏ dùng chung được.

Tạo xong:

1. **Server parameters** → `azure.extensions` → chọn các extension app cần (Kíp: `CITEXT`, `BTREE_GIST`) → **Save**.
2. **Databases** → **Add** → `kip`.

Firewall thêm ở bước 5, khi đã có IP của Load Balancer.

## Bước 3. Tạo máy ảo

**Virtual machines** → **Create**:

| Tab | Ô | Giá trị |
|---|---|---|
| Basics | Resource group | `kip-rg` |
| | Image | Ubuntu Server 24.04 LTS, x64 |
| | Size | `B2ats v2`. Đừng nhầm `B2pts v2`, loại đó dùng chip ARM |
| | Username | `azureuser` |
| | SSH key | Máy đầu: tạo mới, tải file `.pem` về (**chỉ tải được một lần**) |
| Disks | OS disk | Tick **Delete with VM** |
| Networking | **Public IP** | **None** |
| | Delete NIC when VM is deleted | Tick |

Cất khoá SSH trên Mac:

```bash
mv ~/Downloads/kip-vm_key.pem ~/.ssh/
chmod 400 ~/.ssh/kip-vm_key.pem
```

Mở NSG của máy (`kip-vm-nsg`) → **Inbound security rules**, phải có:

| Cổng | Source |
|---|---|
| 80, 443 | Any |
| 22 | **Chỉ IP nhà bạn** (My IP address) |

Không cần mở 8081: Azure cho Load Balancer hỏi thăm sẵn, còn người ngoài không vào được.

## Bước 4. Tạo Load Balancer

**Load balancers** → **Create** → Standard, **Public**, Regional:

| Phần | Giá trị |
|---|---|
| Frontend IP | `lb-front`, IPv4, tạo IP mới `kip-lb-ip` |
| Backend pool | `lb-pool`, kiểu **NIC**, thêm `kip-vm` |
| Rule `https` | TCP, 443 → 443, probe `gate-probe`, session persistence None |
| Rule `http` | TCP, 80 → 80, probe `gate-probe`, session persistence None |
| SNAT ở cả hai rule | **(Recommended) Use outbound rules...** |
| Probe `gate-probe` | **HTTP**, cổng `8081`, path `/api/healthz`, 5 giây một lần |

Tạo xong, thêm 2 thứ trong `kip-lb`:

**Outbound rule**, để máy ảo ra được internet:

| Ô | Giá trị |
|---|---|
| Name | `outbound` |
| Frontend IP / Backend pool | `lb-front` / `lb-pool` |
| Protocol | All |
| Port allocation | Manual, **Ports per instance** = `10000` |

**Inbound NAT rule**, để SSH vào đúng máy:

| Ô | Giá trị |
|---|---|
| Name | `ssh-kip-vm` |
| Type / Target | Azure virtual machine / `kip-vm` |
| Frontend port → Backend port | `2201` → `22` |

Các loại rule khác nhau thế nào:

| Rule | Chiều | Dùng cho |
|---|---|---|
| Load balancing rule | Khách → một máy bất kỳ đang khoẻ | Web |
| Inbound NAT rule | Bạn → đúng một máy | SSH |
| Outbound rule | Máy ảo → internet | Kéo image, gọi database |

## Bước 5. Tên miền và firewall database

1. `kip-lb-ip` → **Settings** → **Configuration** → **DNS name label** → **Save**. Có tên miền miễn phí `<label>.<region>.cloudapp.azure.com`.
2. PostgreSQL server → **Networking** → thêm firewall rule `kip-lb`, Start và End đều là **IP của Load Balancer** → **Save**.

Kiểm tra trên Mac:

```bash
ssh -p 2201 -i ~/.ssh/kip-vm_key.pem azureuser@<tên miền>
```

Vào được rồi thì chạy `curl -s ifconfig.me` trên máy ảo. Phải ra IP của Load Balancer.

## Bước 6. Cài đặt trên máy ảo

```bash
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2

# Swap 2 GB, vì máy chỉ có 1 GB RAM. Chỉ chạy một lần
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Kiểm tra: `sudo docker run --rm hello-world` và `free -h` (dòng Swap là 2.0Gi).

Rồi tạo tài khoản database và file `.env`. **Chỉ làm ở máy đầu tiên:**

```bash
curl -fsSLO https://raw.githubusercontent.com/vanmai1912/azure-kip/main/deploy/setup-server.sh
sudo bash setup-server.sh <server db> <tên miền>
```

Script hỏi mật khẩu `pgadmin`, gõ không hiện chữ là bình thường. Kết quả đúng: `Done: /opt/kip/.env`.

## Bước 7. Cho phép GitHub deploy

**Trên Azure:**

1. **Managed Identities** → **Create** → `kip-github`, resource group `kip-rg`.
2. `kip-github` → **Federated credentials** → **Add Credential** → scenario **GitHub Actions deploying Azure resources**: điền tài khoản, repo, branch `main`. Organization ID và Repository ID là các số `id` ở `https://api.github.com/users/<tài khoản>` và `https://api.github.com/repos/<tài khoản>/<repo>`.
3. Mở **từng máy ảo** → **Access control (IAM)** → **Add role assignment** → **Virtual Machine Contributor** → Managed identity → `kip-github`.

**Trên GitHub**, repo → **Settings** → **Secrets and variables** → **Actions**:

| Loại | Tên | Giá trị |
|---|---|---|
| Secret | `AZURE_CLIENT_ID` | `kip-github` → Overview → **Client ID** |
| Secret | `AZURE_SUBSCRIPTION_ID` | `kip-github` → Overview → Subscription ID |
| Secret | `AZURE_TENANT_ID` | Microsoft Entra ID → Overview → Tenant ID |
| Variable | `SERVERS` | `["kip-rg/kip-vm"]` |
| Variable | `DOMAIN` | Tên miền, không có `https://`. **Tạo sau cùng**, có nó thì CD mới chạy |

## Bước 8. Deploy lần đầu và kiểm tra

Tab **Actions** → lần chạy gần nhất → **Re-run all jobs**. Phải chọn **all** để web được build lại với tên miền mới.

- [ ] Các job `ci` và `cd` đều xanh.
- [ ] Mở được `https://<tên miền>`, trình duyệt không báo lỗi chứng chỉ.
- [ ] Tạo tài khoản và đăng nhập được, nghĩa là database thông.

Lần đầu Caddy phải xin chứng chỉ, nên bước kiểm tra HTTPS của `cd` có thể đỏ vì chưa kịp. Chờ vài phút, mở thử web rồi bấm **Re-run failed jobs**.

Từ đây về sau chỉ cần `git push`.

---

## Thêm một máy ảo mới

Ví dụ thêm `kip-vm-3`. Web vẫn chạy trong lúc làm, và không phải sửa code.

### 1. Tạo máy

Giống [bước 3](#bước-3-tạo-máy-ảo), khác 3 chỗ:

- SSH key: **Use existing key stored in Azure** → `kip-vm_key`.
- NIC network security group: **Advanced** → chọn `kip-vm-nsg` có sẵn. Để Azure tạo cái mới thì cổng SSH sẽ mở cho cả internet.
- Mạng: cùng Virtual network và Subnet với máy cũ.

**Public IP vẫn phải là None**, nếu không Azure không cho máy vào pool có outbound rule.

### 2. Cho vào Load Balancer

- **Backend pools** → `lb-pool` → thêm `kip-vm-3` → **Save**. Máy chưa chạy gì nên chưa nhận khách.
- **Inbound NAT rules** → **Add** → `ssh-kip-vm-3`, cổng `2203` → `22`.

Phải làm bước này trước khi cài đặt, vì máy chưa vào pool thì chưa ra được internet.

### 3. Cài Docker và swap

SSH bằng cổng `2203`, chạy phần đầu của [bước 6](#bước-6-cài-đặt-trên-máy-ảo).

**Không chạy `setup-server.sh`.** Script đó đổi mật khẩu database, làm các máy đang chạy mất kết nối.

### 4. Chép cấu hình từ máy đang chạy

Chạy trên **Mac**, đọc từ máy cũ (2201) và ghi thẳng sang máy mới (2203):

```bash
KEY=~/.ssh/kip-vm_key.pem
HOST=azureuser@<tên miền>
```

Mật khẩu database và khoá đăng nhập:

```bash
ssh -p 2201 -i $KEY $HOST "sudo cat /opt/kip/.env" | ssh -p 2203 -i $KEY $HOST "sudo sh -c 'mkdir -p /opt/kip; umask 077; cat > /opt/kip/.env'"
```

Chứng chỉ HTTPS và tài khoản Let's Encrypt:

```bash
ssh -p 2201 -i $KEY $HOST "sudo tar -C /var/lib/docker/volumes/kip-prod_caddy-data/_data -cf - ." | ssh -p 2203 -i $KEY $HOST "sudo sh -c 'docker volume create kip-prod_caddy-data < /dev/null > /dev/null; tar -C /var/lib/docker/volumes/kip-prod_caddy-data/_data -xf -'"
```

So hai máy, dãy mã của `.env` phải giống nhau và cùng có file `.crt`:

```bash
for p in 2201 2203; do echo "== $p"; ssh -p $p -i $KEY $HOST "sudo sha256sum /opt/kip/.env; sudo find /var/lib/docker/volumes/kip-prod_caddy-data/_data -name '*.crt'"; done
```

Phải chép cả hai:

- `.env` có `JWT_SECRET`. Khoá khác nhau thì đăng nhập ở máy này, sang máy kia lại bị coi là chưa đăng nhập.
- Volume của Caddy có tài khoản Let's Encrypt dùng chung để [gia hạn chứng chỉ](#gia-hạn-chứng-chỉ-https).

### 5. Cho GitHub deploy vào máy mới

1. `kip-vm-3` → **Access control (IAM)** → **Virtual Machine Contributor** cho `kip-github`.
2. GitHub → biến `SERVERS`, **để máy mới đứng đầu**:

```json
["kip-rg/kip-vm-3","kip-rg/kip-vm-2","kip-rg/kip-vm"]
```

### 6. Deploy và theo dõi

```bash
git commit --allow-empty -m "Deploy to the new server"
git push
```

Xem máy nào đang trả lời, trong lúc deploy không nên có dòng `LOI`:

```bash
while true; do echo "$(date +%T) $(curl -s -m 5 -o /dev/null -D - https://<tên miền> | grep -i x-served-by || echo LOI)"; sleep 1; done
```

Outbound rule chia 10.000 cổng cho mỗi máy, đủ cho khoảng 6 máy. Nhiều hơn thì giảm số này.

## Bỏ một máy ảo

Làm đúng thứ tự, để không có lần deploy nào gọi vào máy đã mất:

1. Xoá máy khỏi biến `SERVERS` trên GitHub.
2. Xoá NAT rule SSH của máy, rồi gỡ máy khỏi `lb-pool`.
3. Xoá **riêng máy ảo đó**. Đừng xoá cả `kip-rg`, vì các máy khác và Load Balancer cũng nằm trong đó.

Xoá máy nào cũng được, kể cả `kip-vm`: mỗi máy còn lại đều có đủ `.env` và chứng chỉ. Phải còn ít nhất một máy đang chạy để chép sang máy mới.

---

## Gia hạn chứng chỉ HTTPS

**Không phải làm gì.** Chứng chỉ có hạn 90 ngày, Caddy trên mỗi máy tự gia hạn khi còn khoảng 30 ngày.

Khi gia hạn, Let's Encrypt gọi lại tên miền để xác minh, và Load Balancer có thể đưa cuộc gọi đó sang máy khác. Vì vậy mọi máy dùng **chung một tài khoản Let's Encrypt** và trả lời thay cho nhau được (`distributed false` trong [docker-compose.prod.yml](../docker-compose.prod.yml)). Không có máy nào là máy chính, nên thêm hay xoá máy nào cũng vẫn gia hạn được.

**Điều kiện:** máy mới phải được [chép volume `kip-prod_caddy-data`](#4-chép-cấu-hình-từ-máy-đang-chạy) từ máy đang chạy, vì tài khoản nằm trong đó. Quên chép thì máy mới dùng tài khoản khác và làm hỏng việc gia hạn của cả các máy kia.

Kiểm tra các máy có chung tài khoản, chạy trên Mac:

```bash
for i in {1..20}; do curl -s http://<tên miền>/.well-known/acme-challenge/test; echo; done | sort | uniq -c
```

Phải ra **đúng một dòng**, dạng `20 test.<dãy ký tự>`. Có 2 dòng khác nhau nghĩa là có máy chưa chép.

Xem ngày hết hạn:

```bash
echo | openssl s_client -connect <tên miền>:443 -servername <tên miền> 2>/dev/null | openssl x509 -noout -dates
```

Chứng chỉ đầu tiên hết hạn 30/03/2027. Đầu tháng 3/2027 nên xem lại một lần: ngày hết hạn phải lùi sang khoảng tháng 5 hoặc 6. Nếu chưa, xem lỗi bằng `cd /opt/kip && sudo docker compose logs caddy`.

## Chi phí

Giá ở East Asia, xem ngày 31/12/2026:

| Thứ | Giá | Ghi chú |
|---|---|---|
| Máy ảo B2ats v2 | 0,0131 USD/giờ, khoảng 9,6 USD/tháng | Gói sinh viên miễn phí 750 giờ/tháng trong 12 tháng, đủ cho một máy |
| Load Balancer | 0,025 USD/giờ, khoảng 18 USD/tháng | Cũng có 750 giờ miễn phí. Kiểm tra lại trong Cost analysis |
| IP công khai | Khoảng 3,65 USD/tháng mỗi cái | Gỡ khỏi máy mà chưa xoá vẫn mất tiền |
| PostgreSQL B1ms, 32 GiB | Khoảng 25,7 USD/tháng | Nằm trong phần miễn phí 12 tháng |

Chưa tính ổ đĩa của máy ảo. Xem số thật ở **Cost analysis** → Services.

## Lỗi đã gặp

| Lỗi | Nguyên nhân và cách xử lý |
|---|---|
| `lb-pool` bị mờ khi tạo outbound rule, hoặc `NicWithPublicIpCannotReferencePoolWithOutboundRule` | Có máy trong pool còn IP công khai riêng. Gỡ IP đó (**Dissociate**) rồi tạo lại |
| Máy ảo không ra được internet, `apt-get` đứng ở `Connecting to...` | Máy chưa ở trong `lb-pool`, hoặc chưa có outbound rule |
| API không gọi được database, `timeout` | Firewall của PostgreSQL chưa có IP của Load Balancer |
| `permission denied for schema public` | Trên Azure, chủ database chưa có quyền ở schema này. Dùng `pgadmin` chạy `GRANT ALL ON SCHEMA public TO kip;`. `setup-server.sh` đã có sẵn dòng này |
| Đẩy image báo `denied` | Gói mới trên GHCR. Bấm **Re-run failed jobs** |
| SSH bị treo | IP nhà bạn đã đổi. Sửa Source của rule cổng 22 trong `kip-vm-nsg` |
| Chỉ một máy trả lời | Máy kia chưa khoẻ. SSH vào, chạy `curl -i http://localhost:8081/api/healthz`, phải ra 200 |
