# EatClean Backend

Backend cung cấp API cho danh mục, tài khoản, khảo sát TDEE, đơn hàng, kho, giao hàng và chăm sóc khách hàng. API mặc định chạy tại `http://localhost:3000/api`.

## Công nghệ và phiên bản

| Thành phần | Phiên bản và cách sử dụng |
|---|---|
| Node.js | **22.17.1** cho máy phát triển và Docker. Dockerfile dùng `node:22.17.1-bookworm-slim`. |
| npm | **10.9.2** đi kèm Node 22.17.1. Chạy `npm ci` để cài đúng `package-lock.json`. |
| NestJS | NestJS 11, HTTP qua Express, có bộ lập lịch `@nestjs/schedule`. Lockfile hiện ghi `@nestjs/core` 11.2.12. |
| TypeScript | 5.9.3, với `@types/node` tương ứng Node 22 theo lockfile. |
| PostgreSQL | 17, lưu dữ liệu quan hệ. |
| TypeORM | 0.3.31 theo lockfile. Migration tạo schema, seed tạo dữ liệu tham chiếu. |
| Các thư viện khác | `pg` 8.23.1, RxJS, class-validator, class-transformer và Nodemailer. |
| Docker | Docker Engine hoặc Docker Desktop và Docker Compose v2. |

Các phiên bản package cụ thể được quản lý trong `package-lock.json`. Kiểm tra công cụ trên máy bằng `node --version` và `npm --version`.

## Cấu hình môi trường

Tạo file cấu hình trong thư mục backend:

```powershell
Copy-Item .env.example .env
```

Trên Linux hoặc macOS dùng `cp .env.example .env`. Mở `.env`, điền `POSTGRES_PASSWORD` khi dùng Docker và điều chỉnh `FRONTEND_ORIGIN` nếu frontend chạy ở địa chỉ khác. Các biến SMTP chỉ cần khi gửi email đặt lại mật khẩu. Hai biến `ENABLE_PAYMENT_SIMULATION` và `ENABLE_CARRIER_SIMULATION` bật chức năng mô phỏng khi đặt bằng `true`. Xem comment trong [.env.example](.env.example) để biết từng biến.

Docker Compose đọc `.env` và truyền các biến đã khai báo trong Compose vào container. Khi chạy Node trực tiếp, ứng dụng đọc biến từ môi trường shell, vì vậy cần đặt các biến trước khi chạy lệnh.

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

Để bật gửi mail với Brevo (gói miễn phí 300 mail/ngày), lấy thông tin tại **Brevo → SMTP & API → SMTP** và điền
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

## Chạy bằng Docker Compose

Cài Docker Desktop hoặc Docker Engine cùng Compose v2, sau đó khởi động Docker. Trong thư mục backend, dùng database và volume mới dành cho môi trường này. Sau khi cấu hình `.env`, chạy:

```sh
docker compose build api
docker compose up -d --wait db
docker compose run --rm --no-deps api node dist/database/cli.js migrate
docker compose run --rm --no-deps api node dist/database/cli.js seed
docker compose up -d --wait api
```

Mở `http://localhost:3000/api/health`. Khi API kết nối được database, phản hồi là HTTP 200 với `{"status":"ok","database":"up"}`. API được ánh xạ vào loopback của máy. PostgreSQL chạy trong mạng Compose và dữ liệu nằm trong volume `postgres_data`.

Một số lệnh thường dùng:

```sh
docker compose ps
docker compose logs -f api db
docker compose up -d --build
docker compose down
docker compose exec db psql -U eatclean -d eatclean
```

`docker compose down` giữ volume dữ liệu. Tùy chọn `-v` xóa volume. Mật khẩu trong `.env` được PostgreSQL sử dụng khi khởi tạo volume lần đầu.

## Chạy bằng Node.js

Cài Node 22.17.1 và PostgreSQL 17. Tạo một database PostgreSQL **mới**, tài khoản có quyền tạo bảng và quyền sở hữu phù hợp. Nếu dùng NVM for Windows, chọn phiên bản Node bằng `nvm use 22.17.1`, mở terminal mới và kiểm tra lại `node --version` và `npm --version`.

Ví dụ PowerShell sau giả định PostgreSQL đang lắng nghe trên máy tại cổng 5432 và database `eatclean_dev` đã được tạo. Thay user và mật khẩu bằng thông tin của database phát triển:

```powershell
$env:PGHOST = '127.0.0.1'
$env:PGPORT = '5432'
$env:PGDATABASE = 'eatclean_dev'
$env:PGUSER = 'eatclean'
$env:PGPASSWORD = '<mật khẩu PostgreSQL>'
$env:FRONTEND_ORIGIN = 'http://localhost:5173'

npm ci
npm run build
npm run db:migrate
npm run db:seed
npm start
```

Migration ban đầu yêu cầu schema trống. Seed tạo vai trò, danh mục và các tuần thực đơn. Có thể đặt `SEED_DATE` theo dạng `YYYY-MM-DD` trước lệnh seed để tạo dữ liệu theo cùng mốc ngày. Khi chạy Node trực tiếp, PostgreSQL phải có địa chỉ và cổng truy cập được từ máy. Service `db` trong Compose mặc định chỉ mở cho các container cùng mạng.

Seed bổ sung công thức mẫu cho tám món mặc định, tính theo kg mỗi khẩu phần chuẩn. Chạy lại seed sau khi build để bổ sung công thức còn thiếu trong database phát triển cũ; công thức đã có và thực đơn đã có được giữ nguyên. Món đã đổi tên không được tự gán công thức mẫu; nguyên liệu trùng tên nhưng khác đơn vị sẽ làm seed báo lỗi và rollback. Thực đơn seed mới chỉ công bố khi đủ công thức và dinh dưỡng. Các định lượng mẫu cần được bếp xác nhận trước khi dùng vận hành.

API tạo nhân sự `POST /api/admin/users` yêu cầu `password` dài 8–256 ký tự. API `PUT /api/admin/users/:id` cho phép đổi password; bỏ field này để giữ nguyên mật khẩu. Xem [contract cập nhật](docs/API_CONTRACT.md#staff-passwords-and-catalog-seed--2026-12-15). FE hiện cần bổ sung ô mật khẩu khi tạo tài khoản.

Để tạo tài khoản quản trị phát triển, truyền đồng thời `SEED_ADMIN_EMAIL` và `SEED_ADMIN_PASSWORD` khi chạy seed. Thao tác này yêu cầu database phát triển hoặc kiểm thử trên loopback có dấu xác nhận môi trường riêng. Xem [hướng dẫn migration và seed](docs/database/MIGRATIONS.md).

## Kiểm thử và kết nối frontend

Bản sửa Round 2 bổ sung quyền đọc mẻ cho kho, quyền thao tác hoàn tiền cho ADMIN, kiểm tra QC theo định mức nguyên liệu và ngày nấu, cùng API nhập giá PO nháp. Xem [contract Round 2](docs/API_CONTRACT.md#round-2-backend-fixes--2026-12-16) để tích hợp API giá PO, mã lỗi QC và trạng thái KPI. Chạy migration mới trước khi khởi động API đã cập nhật. Sáu KPI chưa triển khai vẫn trả null kèm `kpi_status`, không phải giá trị 0.

```sh
npm run test:unit
npm run test:contract
```

Test tích hợp cần một PostgreSQL kiểm thử riêng có tên và dấu xác nhận theo hướng dẫn. Test tạo và xóa database con của fixture. Các bước thiết lập và lệnh chạy có trong [hướng dẫn kiểm thử database](docs/database/MIGRATIONS.md).

Để kết nối frontend, đặt `VITE_USE_MOCK=false` và `VITE_API_BASE_URL=http://localhost:3000/api` trong `.env.local` của frontend, sau đó chạy frontend bằng `npm run dev`. Nếu Vite dùng origin khác `http://localhost:5173`, cập nhật `FRONTEND_ORIGIN` của backend.

## Những lỗi đã gặp

### NVM báo chưa chọn Node

Thông báo `No active Node.js version is configured` xuất hiện khi NVM chưa kích hoạt một bản Node. Kiểm tra các bản đã cài bằng `nvm list`, chạy `nvm install 22.17.1` nếu cần, rồi chạy `nvm use 22.17.1`. Mở terminal mới và kiểm tra lại `node --version`, `npm --version`.

### VS Code gạch đỏ import `node:crypto`, `node:path` hoặc `node:util`

Đây là các module có sẵn của Node. Dự án đã khai báo `@types/node`. Sau khi chọn Node, chạy `npm ci` và `npm run build`. Trong VS Code mở Command Palette, chọn **TypeScript: Select TypeScript Version**, sau đó chọn **Use Workspace Version**. Nếu dấu đỏ còn xuất hiện, chạy **TypeScript: Restart TS Server** và kiểm tra thông báo cụ thể khi rê chuột vào import.

### npm báo cảnh báo bảo mật

Lần build Docker đã báo ba cảnh báo mức moderate. Dùng `npm audit` để xem chi tiết và đánh giá cập nhật dependency trước khi áp dụng. Kết quả audit có thể thay đổi theo thời gian.

## Tài liệu liên quan

- [Hợp đồng API cho Frontend](docs/API_CONTRACT.md): 89 endpoint và thay đổi quyền, QC, giá PO, KPI trong Round 2.
- [Kiến trúc](docs/ARCHITECTURE.md) và [hợp đồng API](docs/API_CONTRACT.md).
- [Schema quan hệ](docs/database/FINAL_SCHEMA.md), [hướng dẫn migration](docs/database/MIGRATIONS.md) và [báo cáo kiểm chứng](docs/database/VERIFICATION_REPORT.md).

Trên EC2, giữ Nginx chuyển tiếp `/api/...` tới `http://127.0.0.1:3000` và đặt `FRONTEND_ORIGIN` theo origin HTTPS của frontend.
