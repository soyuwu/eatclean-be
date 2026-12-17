# EatClean Backend

API cho danh mục món ăn, khảo sát TDEE, tài khoản, đặt suất ăn, thanh toán, kho, bếp, giao hàng và chăm sóc khách hàng.

**Chọn một cách chạy local:** dùng [Docker Compose](#docker) nếu muốn khởi động cả API và PostgreSQL mà không cài Node.js. Dùng [Node.js trực tiếp](#node) nếu cần sửa mã nguồn, tạo admin mẫu hoặc chạy kiểm thử tích hợp.

## Mục lục

1. [Stack công nghệ](#stack)
2. [Chạy local bằng Docker Compose](#docker)
3. [Chạy local bằng Node.js và PostgreSQL](#node)
4. [Migration và rollback](#migration)
5. [Áp dụng seed và tạo admin](#seed)
6. [Kiểm tra API và kết nối frontend](#api)
7. [Kiểm thử](#test)
8. [SePay và email SMTP](#services)
9. [Xử lý lỗi thường gặp](#errors)

<a id="stack"></a>
## 1. Stack công nghệ

| Thành phần | Công nghệ | Vai trò |
| --- | --- | --- |
| Môi trường chạy | Node.js 22.17.1, npm 10.9.2 | Chạy API, CLI và các bộ test |
| Ngôn ngữ | TypeScript 5.9.3 | Biên dịch từ `src/` sang `dist/` |
| HTTP | NestJS 11, Express | Định tuyến và xử lý yêu cầu |
| Dữ liệu | PostgreSQL 17, TypeORM 0.3, pg 8 | Lưu dữ liệu, quản lý schema bằng migration |
| Xử lý dữ liệu đầu vào | class-validator, class-transformer | Kiểm tra và chuyển đổi kiểu dữ liệu |
| Tác vụ nền và email | @nestjs/schedule, Nodemailer | Lập lịch và gửi email qua SMTP |
| Container | Docker, Compose v2 | Đóng gói API và chạy PostgreSQL |

Xem [package.json](./package.json) để tra lệnh npm và [package-lock.json](./package-lock.json) để tra phiên bản đã khóa. Chạy các lệnh bên dưới từ thư mục gốc của repository.

<a id="docker"></a>
## 2. Chạy local bằng Docker Compose

Cài và khởi động Docker Desktop hoặc Docker Engine có Compose v2. Kiểm tra bằng `docker compose version`.

### Tạo cấu hình

Nếu chưa có `.env`, sao chép [.env.example](./.env.example):

```powershell
# PowerShell
Copy-Item .env.example .env
```

Trên macOS/Linux: `cp .env.example .env`. Điền mật khẩu riêng vào `POSTGRES_PASSWORD`. Giữ nguyên các biến khác nếu chưa cần tích hợp dịch vụ ngoài. Không commit thông tin đăng nhập.

### Khởi tạo lần đầu

Chạy lần lượt, chỉ chuyển bước khi lệnh trước thành công:

```sh
docker compose build api
docker compose up -d --wait db
docker compose run --rm --no-deps api node dist/database/cli.js migrate
docker compose run --rm --no-deps api node dist/database/cli.js seed
docker compose up -d --wait api
```

Hai container chạy một lần sẽ in `migrate completed` và `seed completed`. Sau đó mở [API health](http://127.0.0.1:3000/api/health).

Theo [docker-compose.yaml](./docker-compose.yaml), API mở ở `127.0.0.1:3000`. Database `eatclean` chỉ truy cập được trong mạng Compose qua `db:5432`. Để chạy SQL, dùng `docker compose exec db psql -U eatclean -d eatclean`.

### Các lần chạy sau

```sh
docker compose up -d --wait
docker compose ps
docker compose logs -f api db
```

Nhấn Ctrl+C để thoát chế độ xem log. Dùng `docker compose down` để dừng và giữ dữ liệu. **Thêm `-v` sẽ xóa volume chứa database.** PostgreSQL chỉ dùng mật khẩu khởi tạo khi volume còn trống.

Khi mã nguồn thay đổi, chạy lại quy trình khởi tạo từ bước build để image chứa mã mới. Có thể bỏ qua bước seed nếu không cần cập nhật dữ liệu mẫu.

### Deploy bằng script

Để chạy sau CloudFront cùng frontend S3, xem [hướng dẫn EC2 và CI/CD frontend](infra/README.md). Mặc định Compose chỉ mở API trên loopback.

Trên máy chạy Docker, chuẩn bị `.env` như trên rồi chạy [deploy.sh](./deploy.sh) bằng Bash (Linux, macOS hoặc Git Bash/WSL trên Windows):

```sh
bash deploy.sh          # Build, chờ database, migrate, khởi động và kiểm tra health API
bash deploy.sh --seed   # Thêm bước seed sau migration, dùng khi cần khởi tạo dữ liệu
```

Script triển khai mã nguồn hiện có trên máy, dừng khi một bước lỗi và chờ health check tối đa 120 giây cho mỗi service. Trước khi dùng `--seed` trên production, rà soát dữ liệu mẫu theo [mục 5](#seed). Script không tự rollback migration nếu bước sau thất bại.

<a id="node"></a>
## 3. Chạy local bằng Node.js và PostgreSQL

Cài Node.js theo [.nvmrc](./.nvmrc), npm và PostgreSQL 17 có công cụ `psql`. Khởi động PostgreSQL trên máy. Cách này không dùng service `db` của Compose vì service đó không mở cổng ra máy host.

### Bước 1: Cài thư viện và build

```sh
node --version
npm --version
npm ci
npm run build
```

Kết quả phiên bản mong đợi là `v22.17.1` và `10.9.2`. Nếu dùng NVM for Windows, chạy `nvm install 22.17.1` rồi `nvm use 22.17.1` trước khi cài thư viện.

### Bước 2: Tạo database riêng

Kết nối bằng tài khoản quản trị PostgreSQL: `psql -h 127.0.0.1 -U postgres -d postgres`. Trong psql, chạy các lệnh sau một lần. Nếu đã có role `eatclean`, bỏ qua hai dòng đầu và dùng mật khẩu hiện có.

```sql
CREATE ROLE eatclean LOGIN;
\password eatclean
CREATE DATABASE eatclean_local_dev OWNER eatclean;
COMMENT ON DATABASE eatclean_local_dev IS 'EatClean isolated fixture';
\q
```

Lệnh `\password` yêu cầu nhập mật khẩu tương tác. Dòng `COMMENT` đánh dấu database local dành riêng cho phát triển, cần khi tạo admin mẫu hoặc rollback. Không gắn dấu này cho database dùng chung hay production.

### Bước 3: Khai báo kết nối

Các script npm **không tự đọc `.env`**. Đặt biến trong terminal sẽ chạy CLI và API. Với PowerShell:

```powershell
$env:NODE_ENV = 'development'
$env:PGHOST = '127.0.0.1'
$env:PGPORT = '5432'
$env:PGDATABASE = 'eatclean_local_dev'
$env:PGUSER = 'eatclean'
$env:PGPASSWORD = '<mật khẩu vừa đặt>'
$env:FRONTEND_ORIGIN = 'http://localhost:5173'
```

Với Bash hoặc Zsh:

```sh
export NODE_ENV=development PGHOST=127.0.0.1 PGPORT=5432
export PGDATABASE=eatclean_local_dev PGUSER=eatclean
export PGPASSWORD='<mật khẩu vừa đặt>'
export FRONTEND_ORIGIN=http://localhost:5173
```

Thay giá trị trong dấu `<...>`. Kiểm tra đúng database và user trước khi migration:

```sh
psql -c "SELECT current_database(), current_user;"
```

### Bước 4: Tạo schema, nạp dữ liệu và chạy API

```sh
npm run db:migrate
npm run db:seed
npm start
```

Giữ terminal này mở và [kiểm tra API](#api). Nhấn Ctrl+C để dừng. Khi mở terminal mới, khai báo lại biến ở bước 3. Sau khi sửa TypeScript, chạy lại `npm run build` rồi khởi động lại API vì `npm start` chạy JavaScript đã biên dịch, không tự theo dõi thay đổi.

<a id="migration"></a>
## 4. Migration và rollback

[TypeORM](./src/database/data-source.ts) tắt cả `synchronize` và `migrationsRun`. Khởi động API không tự cập nhật schema. Migration đầu tiên cần schema trống; các lần sau TypeORM chỉ áp dụng những migration chưa ghi nhận.

Sau khi kéo mã mới, chạy `npm ci` nếu dependency thay đổi, sau đó:

```sh
npm run build
npm run db:migrate
psql -c "SELECT id, name FROM migrations ORDER BY id DESC;"
```

Nếu dùng Docker, thực hiện bước build và migrate ở [mục 2](#docker), rồi chạy truy vấn trong psql của container. Xem mã nguồn tại [migrations](./src/database/migrations) và [CLI](./src/database/cli.ts).

**Rollback:** dừng API, kiểm tra database đích và sao lưu dữ liệu cần giữ. Mỗi lần chạy `npm run db:revert` chỉ hoàn tác migration mới nhất, có thể làm mất bảng hoặc dữ liệu. Dùng `npm run db:migrate` để áp dụng lại schema, không phải để khôi phục dữ liệu đã mất.

Rollback và seed admin chỉ hoạt động khi [điều kiện cách ly](./src/database/isolation.ts) đều thỏa mãn:

- `NODE_ENV` là `development` hoặc `test`; host là `127.0.0.1`, `localhost` hoặc `::1`.
- Tên database khớp `^eatclean_[a-z0-9_]+_(test|dev)$`, ví dụ `eatclean_local_dev`.
- Database có comment chính xác `EatClean isolated fixture`.

Compose mặc định dùng `production`, host `db` và database `eatclean`, nên chỉ dùng được migration và seed thông thường. Để rollback hoặc tạo admin mẫu, dùng [môi trường Node.js local](#node).

<a id="seed"></a>
## 5. Áp dụng seed và tạo admin

Chạy `npm run db:seed` sau migration. Seed có thể chạy lặp lại và không ghi đè dữ liệu đã có. Trên database mới, [seed](./src/database/seed.ts) tạo 6 vai trò (`CUSTOMER`, `ADMIN`, `CSKH`, `WAREHOUSE`, `KITCHEN`, `PACKER`), 9 gói ăn, 8 món, 4 sản phẩm thêm, allergens, khu vực/phí giao hàng, cấu hình hệ thống, carrier mô phỏng và 4 tuần thực đơn với 60 món/ngày-bữa.

**Lưu ý trước production:** tên, giá, dinh dưỡng, khu vực/phí giao và lịch món trong [catalog seed](./src/catalog/seed.ts) và [add-ons](./src/catalog/add-ons.ts) là dữ liệu khởi tạo mẫu; cần thay/xác nhận theo dữ liệu kinh doanh thật trước khi chạy. Ảnh, mô tả, tag và nhãn hiển thị của catalog cũng được lấy từ các file TypeScript này, không lưu trong bảng database. Seed không tạo user nhân viên, nhà cung cấp, lô tồn kho, đơn hàng hay dữ liệu khách hàng giả.

Khi `NODE_ENV=production`, seed **không** thêm công thức định lượng mẫu và tạo thực đơn ở trạng thái nháp để tránh đưa thực đơn chưa được bếp duyệt lên catalog. Nhập công thức thật qua `PUT /api/admin/dishes/:id/recipe`, rà soát lịch món rồi công bố từng tuần qua `POST /api/admin/weekly-menus/:id/publish`.

Ở development/test, seed vẫn tạo công thức mẫu cho 8 món và có thể công bố tuần đủ điều kiện như trước. Định lượng mẫu chỉ là fixture, phải được bếp xác nhận và không dùng cho mua hàng/tồn kho production.

Kiểm tra sau khi seed:

```sql
SELECT (SELECT COUNT(*) FROM roles) AS roles,
       (SELECT COUNT(*) FROM packages) AS packages,
       (SELECT COUNT(*) FROM dishes) AS dishes,
       (SELECT COUNT(*) FROM add_on_products) AS add_ons,
       (SELECT COUNT(*) FROM weekly_menus) AS weeks,
       (SELECT COUNT(*) FROM menu_items) AS items,
       (SELECT COUNT(*) FROM weekly_menus WHERE published_at IS NOT NULL) AS published_weeks,
       (SELECT COUNT(DISTINCT dish_id) FROM recipe_items) AS dishes_with_recipes;
```

Chạy lại cùng mốc ngày để bổ sung dữ liệu nền thiếu mà không ghi đè công thức và thực đơn đã có. Seed bỏ qua món đã đổi tên. Nếu nguyên liệu trùng tên nhưng khác đơn vị kg, giao dịch seed sẽ rollback.

### Chạy trên production

Backup database và kiểm tra host/database trước khi chạy. Build image/mã nguồn đúng phiên bản, áp dụng migration trước rồi mới seed. Với Docker Compose:

```sh
docker compose build api
docker compose run --rm --no-deps api node dist/database/cli.js migrate
docker compose run --rm --no-deps api node dist/database/cli.js seed
```

Compose đặt `NODE_ENV=production`, nên lệnh seed trên không tạo công thức mẫu hay tự công bố thực đơn. Không truyền `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`; seed admin hiện chỉ cho phép trên database development/test đã cách ly. Sau khi xác minh số lượng và dữ liệu catalog bằng truy vấn trên, khởi động API bằng `docker compose up -d --wait api`. Chỉ công bố thực đơn sau khi đã nhập và kiểm tra công thức, bằng endpoint quản trị ở trên.

### Chọn ngày làm mốc

Mặc định seed dùng ngày hiện tại. Để tái tạo cùng kỳ thực đơn, truyền ngày hợp lệ dạng `YYYY-MM-DD`. Ví dụ với PowerShell:

```powershell
$env:SEED_DATE = '2026-12-14'
npm run db:seed
Remove-Item Env:SEED_DATE
```

Với Docker, truyền trực tiếp vào container chạy seed:

```sh
docker compose run --rm --no-deps -e SEED_DATE=2026-12-14 api node dist/database/cli.js seed
```

### Tạo admin phát triển (tùy chọn)

Seed mặc định không tạo admin. Trong terminal đã cấu hình ở mục 3, truyền đồng thời email hợp lệ và mật khẩu ít nhất 8 ký tự:

```powershell
$env:SEED_ADMIN_EMAIL = 'admin@example.test'
$env:SEED_ADMIN_PASSWORD = '<thay bằng mật khẩu riêng>'
npm run db:seed
Remove-Item Env:SEED_ADMIN_EMAIL, Env:SEED_ADMIN_PASSWORD
```

Nếu email đã tồn tại, seed không đổi mật khẩu hoặc nâng quyền tài khoản đó.

### Bootstrap admin đầu tiên trên production

Sau khi đã chạy migration và seed để tạo các vai trò, có thể bootstrap đúng một admin production bằng lệnh riêng. Lệnh chỉ chạy khi `NODE_ENV=production`, tạo tài khoản `ACTIVE` với mật khẩu được hash, và từ chối nếu đã có admin hoặc email đã được dùng. Sau đó dùng `POST /api/admin/users` để tạo các tài khoản vai trò khác.

Trên PowerShell, nhập mật khẩu bằng prompt ẩn rồi chuyển tạm qua biến môi trường cho container chạy một lần:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = 'admin@example.com'
$env:BOOTSTRAP_ADMIN_NAME = 'Production Admin'
$securePassword = Read-Host 'Admin password' -AsSecureString
$env:BOOTSTRAP_ADMIN_PASSWORD = ([System.Net.NetworkCredential]::new('', $securePassword)).Password
try {
  docker compose run --rm --no-deps -e BOOTSTRAP_ADMIN_EMAIL -e BOOTSTRAP_ADMIN_NAME -e BOOTSTRAP_ADMIN_PASSWORD api node dist/database/cli.js bootstrap-admin
} finally {
  Remove-Item Env:BOOTSTRAP_ADMIN_EMAIL, Env:BOOTSTRAP_ADMIN_NAME, Env:BOOTSTRAP_ADMIN_PASSWORD -ErrorAction SilentlyContinue
  Remove-Variable securePassword -ErrorAction SilentlyContinue
}
```

Chạy lệnh sau khi image đã được build từ phiên bản có lệnh bootstrap, và xác minh `.env` đang trỏ tới đúng production database. Không đặt mật khẩu trong `.env`, source code hoặc lệnh được lưu vào shell history. Lệnh bootstrap không thể chạy lại sau khi đã có tài khoản ADMIN.

<a id="api"></a>
## 6. Kiểm tra API và kết nối frontend

Mở [GET /api/health](http://localhost:3000/api/health) hoặc chạy trong terminal khác:

```sh
curl http://localhost:3000/api/health
```

Khi API kết nối được PostgreSQL, phản hồi là HTTP 200:

```json
{"status":"ok","database":"up"}
```

Health check chỉ xác nhận kết nối, không xác nhận dữ liệu seed. Trong `.env.local` của frontend, đặt:

```env
VITE_USE_MOCK=false
VITE_API_BASE_URL=http://localhost:3000/api
```

Chạy `npm run dev` trong dự án frontend. Nếu frontend dùng cổng khác, sửa `FRONTEND_ORIGIN` của backend cho khớp cả giao thức, host và cổng, rồi khởi động lại. Xem [hợp đồng API](./docs/API_CONTRACT.md) để tra endpoint, phân quyền và mã lỗi.

<a id="test"></a>
## 7. Kiểm thử

Sau khi cài dependency trên máy, chạy:

```sh
npm run build
npm run test:unit
npm run test:contract
```

Test tích hợp cần một PostgreSQL local riêng. Trong psql với quyền quản trị, tạo role test có quyền tạo database và database gốc:

```sql
CREATE ROLE eatclean_test_runner LOGIN CREATEDB;
\password eatclean_test_runner
CREATE DATABASE eatclean_local_test OWNER eatclean_test_runner;
COMMENT ON DATABASE eatclean_local_test IS 'EatClean isolated fixture';
\q
```

Trong một terminal PowerShell riêng:

```powershell
$env:NODE_ENV = 'test'
$env:PGHOST = '127.0.0.1'
$env:PGPORT = '5432'
$env:PGDATABASE = 'eatclean_local_test'
$env:PGUSER = 'eatclean_test_runner'
$env:PGPASSWORD = '<mật khẩu role test>'
npm run test:integration
```

[Fixture kiểm thử](./test/isolated-database.cjs) tự tạo database con, chạy migration, seed và xóa database con khi kết thúc. Không cần seed thủ công database gốc.

<a id="services"></a>
## 8. SePay và email SMTP

Khi chạy Docker, sửa `.env` rồi chạy `docker compose up -d api`. Khi chạy Node trực tiếp, đặt các biến tương ứng trong shell trước khi khởi động. Để mô phỏng thanh toán hoặc giao hàng ở local, đặt `ENABLE_PAYMENT_SIMULATION` hoặc `ENABLE_CARRIER_SIMULATION` thành `true`.

### SePay webhook

Backend nhận thông báo tiền vào từ SePay tại `POST /api/webhooks/sepay` và trả về HTTP 200 kèm
`{"success": true, ...}` theo đúng yêu cầu xác nhận của SePay. Đặt `SEPAY_WEBHOOK_API_KEY` và
`SEPAY_ACCOUNT_NUMBER` (số tài khoản ngân hàng chính, kể cả khi dùng tài khoản ảo `subAccount`) trong môi
trường chạy, sau đó cấu hình webhook SePay gửi header `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>` và
chọn đúng tài khoản nhận tiền.

Endpoint chỉ xác nhận đơn chưa thanh toán khi sự kiện là tiền vào (`transferType = "in"`), tài khoản và số
tiền khớp, thanh toán chưa hết hạn, ngày giao chưa bị chốt kế hoạch (`delivery_day_plans`) và mã thanh toán
khớp với trường `payos_order_code` hiện có. Nội dung chuyển khoản mặc định cần chứa `DH<payos_order_code>`
(hệ thống tự tách mã từ cả trường `code` lẫn chuỗi nội dung ngân hàng trong `content`). Nếu cấu hình "Cấu
trúc mã thanh toán" trên SePay, hãy đặt độ dài hậu tố tối đa ít nhất **13 chữ số** vì `payos_order_code`
được sinh theo timestamp mili-giây; nếu đổi `SEPAY_TRANSFER_PREFIX`, hãy dùng cùng tiền tố trên SePay.

Để thử local, mở cổng API bằng ngrok và dùng `https://<ngrok-host>/api/webhooks/sepay`. Giữ backend và
ngrok chạy trong lúc kiểm thử. Khi cấu hình thêm `SEPAY_BANK_CODE` (ví dụ `MBBank`) và tùy chọn
`SEPAY_ACCOUNT_NAME`, API `GET /api/orders/:code/checkout` trả thêm trường `payment_instruction` chứa
`bank_code`, `bank_name`, `account_number`, `account_name`, `transfer_content`, `amount` và `qr_url`
(`https://qr.sepay.vn/img?...`) để frontend hiển thị mã VietQR động khớp với webhook.

### Gửi email (Brevo SMTP)

Backend dùng chung `MailModule` (`nodemailer` qua SMTP) cho **đặt lại mật khẩu** (`POST /api/auth/forgot-password`)
và **email xác nhận thanh toán tự động** ngay sau khi webhook SePay xác nhận đơn (`PAID`/`CONFIRMED`).

Để bật gửi mail với Brevo, lấy thông tin tại **Brevo → SMTP & API → SMTP** và điền
vào `.env`:

```env
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=<SMTP Login từ Brevo>
SMTP_PASSWORD=<SMTP Key từ Brevo>
MAIL_FROM="EatClean <email-sender-da-xac-thuc-tren-brevo>"
```

Email xác nhận thanh toán chạy ở chế độ best-effort (không chặn phản hồi HTTP 200 trả về SePay nếu SMTP chưa
cấu hình hoặc gặp sự cố tạm thời). Riêng yêu cầu đặt lại mật khẩu bắt buộc cấu hình `SMTP_HOST`, `MAIL_FROM`
và `PUBLIC_API_URL`.

<a id="errors"></a>
## 9. Xử lý lỗi thường gặp

| Triệu chứng | Cách xử lý |
| --- | --- |
| Không tìm thấy `dist/main.js` hoặc `dist/database/cli.js` | Chạy `npm ci` rồi `npm run build` tại thư mục gốc. |
| `ECONNREFUSED` hoặc không phân giải được host `db` | Kiểm tra PostgreSQL đang chạy. Dùng `127.0.0.1` cho PostgreSQL cài trên máy; tên `db` chỉ dùng trong Compose. |
| `password authentication failed` | Kiểm tra `PGUSER`, `PGPASSWORD` hoặc mật khẩu đã dùng khi tạo volume Docker. Đổi `.env` không đổi mật khẩu trong volume cũ. |
| `Initial migration requires an empty schema` | Kiểm tra database đích. Nếu đã có bảng từ hệ thống khác, tạo database mới thay vì xóa bảng. |
| `relation ... does not exist` | Chạy migration trên đúng database mà API đang kết nối. |
| Seed admin hoặc rollback bị từ chối | Đối chiếu tên database, host, môi trường và comment với [mục 4](#migration). |
| Cổng 3000 đang được sử dụng | Dừng API đang chạy hoặc đổi `PORT` khi chạy Node trực tiếp và cập nhật URL của frontend. |
| VS Code báo lỗi import `node:crypto` | Kiểm tra phiên bản Node, chạy `npm ci`, chọn **TypeScript: Select TypeScript Version → Use Workspace Version** và khởi động lại TS Server. |

## 10. Giấy phép

Dự án được phát hành theo [giấy phép MIT](./LICENSE).
