# Kiến trúc hạ tầng EatClean

## 1. Tổng quan

```mermaid
flowchart LR
    Browser[Trình duyệt]
    CF[Amazon CloudFront]
    S3[Amazon S3 riêng tư<br/>Frontend React SPA]
    EC2[Amazon EC2]
    Proxy[Nginx tùy chọn<br/>TLS origin :443]
    API[NestJS API<br/>Docker :3000]
    DB[(PostgreSQL 17<br/>Docker volume)]
    GH[GitHub Actions<br/>Repository FE]
    SMTP[SMTP tùy chọn]
    SePay[SePay]

    Browser -->|HTTPS / trang và tài nguyên| CF
    CF -->|Default behavior: nội dung tĩnh| S3
    Browser -->|HTTPS /api/* cùng origin| CF
    CF -->|Mặc định: HTTP :3000| API
    CF -.->|Tùy chọn: HTTPS :443| Proxy
    Proxy -.->|Loopback :3000| API
    API -->|Mạng nội bộ Compose :5432| DB
    GH -->|OIDC role tạm thời; build và upload| S3
    GH -->|Tạo CloudFront invalidation| CF
    API -.->|SMTP| SMTP
    SePay -->|Webhook HTTPS| CF
```

**Môi trường AWS dự kiến:** CloudFront là điểm vào công khai; S3 giữ frontend ở chế độ private; EC2 chạy API và PostgreSQL trong Docker Compose. Không có load balancer hoặc Nginx bắt buộc trong cấu hình mặc định. Nginx chỉ cần khi bật HTTPS từ CloudFront tới EC2.

## 2. Các thành phần

| Tầng | Thành phần | Trách nhiệm |
| --- | --- | --- |
| Giao diện | React SPA, build bằng Vite  | Hiển thị trang khách hàng và `/admin`; gọi backend qua API base URL |
| Phân phối | Amazon CloudFront | HTTPS cho người dùng, phục vụ frontend từ S3 và định tuyến `/api/*` đến origin API |
| Frontend origin | Amazon S3 private + Origin Access Control (OAC) | Lưu các file build; chỉ CloudFront được phép đọc object |
| API origin | Amazon EC2 | Chạy container NestJS/Express và PostgreSQL qua Docker Compose |
| Backend | Node.js 22, NestJS 11, TypeScript | Xác thực request, nghiệp vụ, phân quyền, tích hợp và truy cập dữ liệu |
| Cơ sở dữ liệu | PostgreSQL 17, TypeORM | Lưu dữ liệu quan hệ; schema được quản lý bằng migration |
| Dịch vụ ngoài | SePay, SMTP | Nhận webhook thanh toán; gửi email đặt lại mật khẩu và xác nhận thanh toán khi được cấu hình |

### Frontend

- Website là SPA; CloudFront Function chuyển các URL trang không có phần mở rộng (ví dụ `/admin`) về `/index.html` trên behavior mặc định. Đường dẫn `/api` và `/api/*` không bị rewrite.
- Frontend dùng `VITE_API_BASE_URL=/api` và `VITE_USE_MOCK=false` trong workflow deploy được mô tả. Dùng đường dẫn tương đối giúp request API đi cùng origin CloudFront, không cần trình duyệt gọi trực tiếp hostname EC2.
- Các file tĩnh được upload vào S3. Bucket bật chặn public access; CloudFront OAC ký request tới S3. Người dùng truy cập site qua distribution, không cần mở bucket public.
- Frontend CI/CD chạy từ repository FE: push lên `main` có thể triển khai, còn pull request và nhánh khác chỉ build. Sau upload, workflow invalidate CloudFront và kiểm tra trang chủ, `/admin` cùng `/api/health`.

### CloudFront và định tuyến

CloudFront có hai origin và hai kiểu behavior:

| Behavior | Origin | Hành vi |
| --- | --- | --- |
| Mặc định `/*` | S3 | Redirect HTTP của người dùng sang HTTPS; nén nội dung; rewrite URL SPA về `/index.html` |
| `/api/*` | EC2 hoặc Nginx trên EC2 | Không cache API; hỗ trợ GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE; chuyển request/header cần thiết tới backend |

Không cấu hình custom error response toàn distribution để biến lỗi 403/404 thành trang React: làm vậy có thể che lỗi API thật. Khi kiểm thử, một URL API không tồn tại phải trả 404 từ backend.

CloudFront domain `https://<distribution>.cloudfront.net` là public website/API base. Cấu hình API ở frontend là `/api`; endpoint kiểm tra sức khỏe đầy đủ là `/api/health`.

## 3. Luồng request từ frontend tới database

1. Người dùng mở website bằng HTTPS. CloudFront phục vụ HTML, JavaScript, CSS và assets từ S3.
2. SPA gọi endpoint tương đối, ví dụ `GET /api/catalog`, `POST /api/auth/login` hoặc `GET /api/admin/dashboard`.
3. CloudFront khớp `/api/*` và forward request tới API origin. API behavior tắt cache để dữ liệu nghiệp vụ không bị lưu cache ở edge.
4. NestJS gắn global prefix `api`, xử lý route qua controller/module tương ứng, kiểm tra dữ liệu đầu vào và quyền truy cập theo nghiệp vụ.
5. Service/repository dùng TypeORM và `pg` để truy cập PostgreSQL. API và database trao đổi qua mạng riêng của Compose; tên host database trong Compose là `db`, cổng `5432`.
6. Backend trả status và JSON (hoặc HTML đối với trang xác nhận reset-password) theo API contract; phản hồi quay lại CloudFront rồi trình duyệt.

Một số nhóm route chính gồm catalog, authentication/tài khoản, khảo sát TDEE, orders/payments, support, inventory, fulfillment, admin dashboard và webhooks. Danh sách endpoint/contract chi tiết nằm trong [API_CONTRACT.md](./API_CONTRACT.md).

### CORS và xác thực

- Backend bật CORS cho origin lấy từ `FRONTEND_ORIGIN` (mặc định khi chạy local là `http://localhost:5173`). Với production, đặt origin thành website CloudFront chính xác.
- `FRONTEND_ORIGIN` là cấu hình CORS của trình duyệt; nó không thay cho kiểm tra quyền truy cập API.
- Request cần đăng nhập gửi thông tin xác thực theo cách mà API contract/client yêu cầu. Workflow deploy có bước xác nhận header `Authorization` được forward qua behavior API.
- API có các vai trò nghiệp vụ như CUSTOMER, ADMIN, CSKH, WAREHOUSE, KITCHEN và PACKER. Quyền được kiểm tra ở backend; ẩn trang hoặc nút trên frontend không phải là kiểm soát bảo mật.

## 4. Backend và dữ liệu

### Tiến trình API

- Entry point `src/main.ts` khởi tạo NestJS/Express, giới hạn JSON body 7 MB, đặt prefix `/api`, bật CORS và lắng nghe port `3000`.
- Compose đặt `NODE_ENV=production`, `PORT=3000` và múi giờ `Asia/Ho_Chi_Minh`. Container API chỉ được khởi động sau khi health check của PostgreSQL thành công.
- `GET /api/health` kiểm tra kết nối database. Khi PostgreSQL không sẵn sàng, API báo lỗi service unavailable thay vì trả trạng thái khỏe.
- Module lịch của NestJS được bật trong `AppModule`; email dùng Nodemailer/SMTP khi có cấu hình.

### PostgreSQL

- PostgreSQL 17 Alpine chạy trong container `db`, database mặc định `eatclean`, user mặc định `eatclean`.
- Cổng 5432 không publish ra host; chỉ API/container trong Compose có thể kết nối. Dữ liệu nằm trên named volume `postgres_data` và được giữ khi dừng/xóa container thông thường.
- TypeORM không tự đồng bộ schema (`synchronize: false`) và không tự chạy migration khi API khởi động. Quy trình deploy chạy migration tường minh trước khi thay API.
- Khi database mới cần dữ liệu khởi tạo, deploy có thể chạy bước seed. Seed production có lưu ý riêng về dữ liệu mẫu và thực đơn; xem [README.md](../README.md#seed) trước khi seed production.
- Mất volume hoặc chạy `docker compose down -v` có thể xóa dữ liệu. Sao lưu database trước migration/rollback hoặc các thao tác thay đổi lưu trữ.

### Tích hợp ngoài

- **SePay:** backend nhận webhook tại `POST /api/webhooks/sepay`. URL công khai khi cấu hình mặc định qua CloudFront là `https://<distribution>.cloudfront.net/api/webhooks/sepay`. Webhook cần các biến xác thực/tài khoản tương ứng; không lưu secret trong source code.
- **SMTP:** gửi email đặt lại mật khẩu và email xác nhận thanh toán. SMTP không bắt buộc để API khởi động; tính khả dụng phụ thuộc cấu hình SMTP.
- Mô phỏng thanh toán và hãng vận chuyển được điều khiển bằng `ENABLE_PAYMENT_SIMULATION` và `ENABLE_CARRIER_SIMULATION`; không nhầm endpoint mô phỏng với tích hợp thanh toán/giao vận thực.

## 5. Mạng và bảo vệ kết nối

### Cấu hình mặc định được tài liệu hóa

- Trình duyệt → CloudFront: HTTPS.
- CloudFront → EC2: **HTTP cổng 3000**.
- API → PostgreSQL: mạng Compose nội bộ.
- API bind theo mặc định `127.0.0.1:3000` trên host. Để CloudFront kết nối trực tiếp tới EC2, cấu hình triển khai yêu cầu đổi `API_BIND_ADDRESS=0.0.0.0` và chỉ cho phép inbound TCP 3000 từ prefix list CloudFront origin-facing trong Security Group.
- Không mở PostgreSQL 5432 công khai. Prefix list CloudFront origin-facing không giới hạn riêng một distribution.

HTTPS giữa người dùng và CloudFront **không tự mã hóa đoạn CloudFront tới EC2**. Với cấu hình HTTP mặc định, không nên truyền dữ liệu production nhạy cảm trước khi bảo vệ origin.

### Tùy chọn HTTPS tới origin

Để mã hóa cả đoạn CloudFront → EC2, cấu hình Nginx trên EC2 với chứng chỉ hợp lệ cho hostname origin:

```text
CloudFront --HTTPS:443--> Nginx --HTTP loopback:3000--> NestJS
```

CloudFront origin chuyển sang `https-only`; Nginx proxy `/api/` đến `127.0.0.1:3000`. Khi đã chuyển và kiểm tra thành công, API có thể bind vào loopback và inbound TCP 3000 được đóng. Cổng 443 chỉ nên cho phép nguồn CloudFront origin-facing; cổng 80 có thể cần cho xác minh/gia hạn Let's Encrypt HTTP-01. Hướng dẫn cấu hình và kiểm tra nằm tại [HTTPS.md](../infra/HTTPS.md).

## 6. Triển khai

### Hạ tầng AWS

Template [frontend.yaml](../infra/frontend.yaml) định nghĩa:

- S3 bucket private cho frontend và bucket policy chỉ cho phép CloudFront distribution đọc.
- CloudFront distribution với S3/API origins, behaviors SPA/API và cấu hình cache/forward tương ứng.
- IAM OIDC provider (có thể dùng provider đã tồn tại) và role giới hạn cho GitHub Actions của repository FE.
- CloudFormation outputs gồm website URL, region, bucket, distribution ID và role ARN.

Template frontend không tạo EC2, PostgreSQL hoặc sửa Security Group. Các tài nguyên AWS có thể phát sinh chi phí. Xóa stack có chính sách giữ lại S3 bucket và một số tài nguyên identity.

### Deploy frontend

1. GitHub Actions của repository FE build ứng dụng với API base `/api` và mock mode tắt.
2. Workflow lấy thông tin xác thực AWS tạm thời bằng GitHub OIDC, không cần lưu access key dài hạn trong workflow.
3. Workflow upload build lên S3 rồi tạo CloudFront invalidation.
4. Workflow xác minh trang chủ, route `/admin` và API health. Một lỗi kiểm tra sau upload không tự hoàn tác file đã phát hành; cần xử lý/revert frontend nếu cần.

### Deploy backend

Backend deploy trên EC2 bằng [deploy.sh](../deploy.sh) và Docker Compose:

1. Kiểm tra Docker/Compose, cấu hình `.env` và Compose manifest.
2. Build image API nhiều stage từ Node.js 22; image runtime chỉ chứa dependencies production và `dist/`, chạy dưới user không phải root.
3. Khởi động PostgreSQL và đợi health check.
4. Chạy database migration một lần.
5. Tùy chọn chạy seed khi truyền `--seed`.
6. Khởi động API, đợi health check, rồi hiển thị trạng thái service.

Script không tự rollback migration nếu bước sau thất bại. Cần backup và kiểm tra compatibility của migration với phiên bản API trước khi deploy. Backend được build từ checkout hiện có trên EC2; cập nhật mã nguồn ở EC2 trước mỗi lần triển khai.

## 7. Cấu hình môi trường

Tạo `.env` từ [.env.example](../.env.example) trên host triển khai; không commit file `.env` hoặc secret. Các biến chính:

| Biến | Mục đích |
| --- | --- |
| `POSTGRES_PASSWORD` | Mật khẩu database; bắt buộc cho Compose |
| `API_BIND_ADDRESS` | Địa chỉ host publish API; mặc định `127.0.0.1`, dùng `0.0.0.0` khi CloudFront kết nối trực tiếp |
| `FRONTEND_ORIGIN` | Origin được phép qua CORS |
| `PUBLIC_API_URL` | URL API công khai dùng trong liên kết email |
| `SEPAY_*` | Cấu hình webhook/tài khoản SePay |
| `SMTP_*`, `MAIL_FROM` | Máy chủ SMTP và người gửi email |
| `ENABLE_PAYMENT_SIMULATION`, `ENABLE_CARRIER_SIMULATION` | Bật/tắt các luồng mô phỏng |

Compose tự truyền cấu hình kết nối PostgreSQL vào container API (`PGHOST=db`, `PGPORT=5432`, `PGDATABASE=eatclean`, `PGUSER=eatclean`, `PGPASSWORD` từ `POSTGRES_PASSWORD`). Nếu chạy Node trực tiếp, phải tự đặt các biến `PG*`; ứng dụng không tự nạp `.env`.

## 8. Kiểm tra vận hành

- Trạng thái service: `docker compose ps`
- Log gần nhất: `docker compose logs --tail=100 api db`
- Health cục bộ trên EC2: `curl -fsS http://127.0.0.1:3000/api/health`
- Health công khai qua CloudFront: `curl -fsS https://<distribution>.cloudfront.net/api/health`
- Kết quả khỏe mong đợi: `{"status":"ok","database":"up"}`

Nếu health cục bộ thành công nhưng public endpoint lỗi, kiểm tra DNS origin, trạng thái distribution, behavior `/api/*`, Security Group/bind address, protocol HTTP/HTTPS và Nginx/chứng chỉ nếu bật TLS tới origin. Xem thêm hướng dẫn triển khai [infra/README.md](../infra/README.md).

## 9. Sơ đồ luồng triển khai

```mermaid
flowchart TD
    FE[Git push lên main<br/>repository eatclean-FE]
    Actions[GitHub Actions]
    OIDC[GitHub OIDC]
    Role[IAM deploy role]
    Build[Build React SPA]
    Publish[Upload S3 + CloudFront invalidation]
    Check[Smoke checks]
    Code[Backend checkout trên EC2]
    Script[deploy.sh]
    Image[Build API image]
    Migrate[Chờ PostgreSQL + migration]
    Up[Khởi động API + health check]

    FE --> Actions --> OIDC --> Role --> Build --> Publish --> Check
    Code --> Script --> Image --> Migrate --> Up
```

Frontend và backend được phát hành độc lập. Rollback frontend bằng cách revert commit FE không rollback database migration; rollback schema cần quy trình riêng, backup và đánh giá dữ liệu.
