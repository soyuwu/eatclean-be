# EATCLEAN Backend

Docker Compose chạy hai service trên cùng máy. Service `api` chứa NestJS và bộ lập lịch. Service `db` chạy PostgreSQL 17 và lưu dữ liệu trong volume `postgres_data`. API phục vụ danh mục, tài khoản, khảo sát TDEE, đơn hàng và hỗ trợ khách hàng.

## Chạy lần đầu

Xem [kiến trúc và luồng xử lý](docs/ARCHITECTURE.md) và [danh sách API](docs/refactor/API_CONTRACT.md) để tìm module sở hữu từng chức năng.

Cài Docker Desktop (Windows) hoặc Docker Engine kèm Compose v2 (Linux). Mở terminal trong thư mục có `docker-compose.yaml`.

1. Sao chép `.env.example` thành `.env`. Trên PowerShell chạy `Copy-Item .env.example .env`. Trên Linux chạy `cp .env.example .env`.
2. Mở `.env` và điền mật khẩu riêng vào `POSTGRES_PASSWORD` trước lần khởi tạo database đầu tiên.
3. Chạy `docker compose up -d --build`. Kiểm tra trạng thái bằng `docker compose ps`.
4. Mở http://localhost:3000/api/health. Khi NestJS truy vấn PostgreSQL thành công, API trả về HTTP 200 cùng `{"status":"ok","database":"up"}`. Nếu database mất kết nối, API trả HTTP 503.

## Phát triển và kiểm thử backend

Dùng Node 24 để khớp Dockerfile. Chạy `npm ci`, `npm run build`, `npm run test:unit` và `npm run test:contract` từ thư mục backend. Để chạy ngoài Docker, đặt các biến `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` cho PostgreSQL phát triển rồi chạy `npm start`.

Kiểm thử tích hợp có thể chạy trong project Compose riêng. Test tạo database ngẫu nhiên, khởi động Nest và xóa database kiểm thử khi kết thúc.

```powershell
docker compose -p eatclean-refactor-check build api
docker compose -p eatclean-refactor-check up -d --wait db
docker compose -p eatclean-refactor-check run --rm --no-deps -T -v ./test:/app/test:ro api node test/operations.cjs
docker compose -p eatclean-refactor-check down
```

## Dùng với frontend

Chạy FE bằng `npm run dev`. Đặt `VITE_USE_MOCK=false` và `VITE_API_BASE_URL=http://localhost:3000/api` trong `.env.local` của FE. Mặc định API cho phép origin `http://localhost:5173`. Nếu Vite dùng cổng khác, sửa `FRONTEND_ORIGIN` trong `.env` của BE và chạy lại `docker compose up -d`.

## Trên EC2

Giữ Nginx trên host và chuyển tiếp request `/api/...` đến `http://127.0.0.1:3000`, giữ nguyên đường dẫn. Đặt `FRONTEND_ORIGIN` thành origin HTTPS thực tế của frontend. Khi build FE, dùng URL HTTPS của API cho `VITE_API_BASE_URL`. Hai container kết nối qua `db:5432`. Chỉ API được ánh xạ ra loopback của host.

## Thao tác thường dùng

| Việc cần làm | Lệnh |
|---|---|
| Xem log | `docker compose logs -f api db` |
| Build và chạy lại sau khi sửa mã BE | `docker compose up -d --build` |
| Dừng và giữ dữ liệu | `docker compose down` |
| Mở PostgreSQL CLI | `docker compose exec db psql -U eatclean -d eatclean` |

Tham số `-v` của `docker compose down -v` xóa volume dữ liệu. PostgreSQL dùng mật khẩu trong `.env` khi khởi tạo volume lần đầu.

Đăng ký tài khoản khách hàng từ FE để thử luồng đặt đơn. Backend tính giá theo danh mục, lưu phiên, hồ sơ và đơn hàng trong PostgreSQL. Để kiểm thử xác nhận thanh toán trên máy phát triển, đặt `ENABLE_PAYMENT_SIMULATION=true` trong `.env` của BE rồi chạy lại Compose. Giao dịch và hoàn tiền thử nghiệm dùng mã SIM. Bật `ENABLE_CARRIER_SIMULATION=true` trong môi trường thử nghiệm để gọi API mô phỏng sự kiện giao hàng.

## Thử luồng quản trị

Thêm công thức cho các món trong đơn đã thanh toán. Thêm nhà cung cấp khi kho thiếu nguyên liệu, sau đó chốt kế hoạch theo ngày giao. PO nháp hiện dùng nhà cung cấp đang hoạt động đầu tiên. Vận đơn và vị trí kho lạnh của luồng này được mô phỏng nội bộ.

Để gửi email đặt lại mật khẩu, cấu hình `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM`, `PUBLIC_API_URL` và thông tin xác thực SMTP khi máy chủ yêu cầu. URL phải truy cập được từ trình duyệt người nhận và gồm tiền tố `/api`. Liên kết hết hạn sau 20 phút.

Để kiểm thử các API cùng PostgreSQL, chạy lệnh dưới đây từ thư mục backend sau khi build Docker. Bài kiểm thử tạo database riêng và xóa sau khi chạy, cần quyền tạo database.

```powershell
Get-Content -Raw -Encoding utf8 test/operations.cjs | docker compose exec -T api node
```


