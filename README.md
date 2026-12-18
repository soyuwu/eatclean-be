# EatClean Backend

Backend API cho ứng dụng EatClean: catalog, tài khoản, đơn hàng, thanh toán, vận hành kho/bếp/giao hàng và quản trị.

## Mục lục

- [Stack công nghệ](#stack)
- [Infra](#architecture)
- [Modular Architecture](#modules)
- [Chạy local bằng Docker Compose](#docker)
- [Chạy local bằng Node.js](#node)

<a id="stack"></a>
## Stack công nghệ

| Thành phần | Công nghệ | Vai trò |
| --- | --- | --- |
| Runtime | Node.js 22.17.1, npm 10.9.2 | Chạy API, CLI và kiểm thử |
| Ngôn ngữ | TypeScript 5.9 | Source trong `src/`, build ra `dist/` |
| HTTP API | NestJS 11, Express | Controller, service và tổ chức module |
| Database | PostgreSQL 17, TypeORM 0.3, `pg` | Lưu dữ liệu quan hệ và áp dụng migration |
| Validation | `class-validator`, `class-transformer` | Kiểm tra dữ liệu request |
| Lịch tác vụ | `@nestjs/schedule` | Đăng ký tác vụ theo lịch |
| Email | Brevo | Gửi email qua SMTP khi được cấu hình |
| Container local | Docker, Docker Compose v2 | Chạy API và PostgreSQL |

Các phiên bản runtime được khai báo trong [.nvmrc](./.nvmrc) và [package.json](./package.json). Chạy các lệnh bên dưới từ thư mục gốc repository.

<a id="architecture"></a>
## Kiến trúc

### Luồng request và hạ tầng

<img src="docs/eatclean-architecture.png" alt="EatClean Architecture">

### Cấu trúc xử lý trong backend

```mermaid
flowchart LR
    Request[HTTP Request]
    Controller[Controller<br/>route và HTTP]
    Service[Service<br/>nghiệp vụ]
    Repository[Repository<br/>truy vấn dữ liệu]
    ORM[TypeORM entities]
    PostgreSQL[(PostgreSQL)]

    Request --> Controller --> Service
    Service --> Repository --> ORM --> PostgreSQL
    Service --> Controller --> Response[HTTP Response]
```

Schema được quản lý bằng migration; TypeORM không tự đồng bộ schema khi API khởi động.

<a id="modules"></a>
## Module trong source code

`AppModule` đăng ký các module nghiệp vụ và `ScheduleModule`. Sơ đồ dưới đây thể hiện các quan hệ import chính trong source; mũi tên chỉ module dùng/import module khác, không phải toàn bộ quan hệ gọi hàm lúc chạy.

```mermaid
flowchart TB
    App[AppModule]

    subgraph Domain[Module nghiệp vụ]
        Auth[AuthModule]
        Account[AccountModule]
        AccountStore[AccountStoreModule]
        Catalog[CatalogModule]
        Survey[SurveyModule]
        Orders[OrdersModule]
        Support[SupportModule]
        Inventory[InventoryModule]
        Fulfillment[FulfillmentModule]
        Admin[AdminModule]
        Dashboard[DashboardModule]
        Webhooks[WebhooksModule]
        Health[HealthModule]
    end

    subgraph Shared[Module dùng chung]
        Database[DatabaseModule<br/>TypeORM và DatabaseService]
        Mail[MailModule<br/>MailService]
        Schedule[ScheduleModule]
    end

    App --> Auth
    App --> Account
    App --> Catalog
    App --> Survey
    App --> Orders
    App --> Support
    App --> Inventory
    App --> Fulfillment
    App --> Admin
    App --> Dashboard
    App --> Webhooks
    App --> Health
    App --> Schedule

    Auth --> AccountStore
    Auth --> Database
    Auth --> Mail
    Account --> AccountStore
    Account --> Catalog
    AccountStore --> Database
    Catalog --> Database
    Survey --> AccountStore
    Survey --> Catalog
    Orders --> AccountStore
    Orders --> Catalog
    Support --> AccountStore
    Inventory --> Auth
    Inventory --> Database
    Fulfillment --> AccountStore
    Fulfillment --> Auth
    Fulfillment --> Database
    Admin --> AccountStore
    Admin --> Auth
    Admin --> Catalog
    Admin --> Database
    Dashboard --> AccountStore
    Dashboard --> Auth
    Dashboard --> Database
    Webhooks --> Database
    Webhooks --> Mail
    Health --> Database
```

| Module | Trách nhiệm chính |
| --- | --- |
| `AuthModule` | Đăng nhập, session, xác thực/phân quyền và đặt lại mật khẩu |
| `AccountModule` | API hồ sơ và các chức năng tài khoản |
| `AccountStoreModule` | Service/repository dùng chung cho dữ liệu tài khoản |
| `CatalogModule` | Catalog món ăn, gói, add-on, khu vực giao hàng và báo giá |
| `SurveyModule` | Khảo sát và tính toán TDEE |
| `OrdersModule` | Đặt hàng, tra cứu đơn, thanh toán và đánh giá |
| `SupportModule` | Tư vấn, khiếu nại và hỗ trợ khách hàng |
| `InventoryModule` | Nhà cung cấp, đơn mua hàng và tồn kho |
| `FulfillmentModule` | Sản xuất, đóng gói, kiểm soát chất lượng và giao hàng |
| `AdminModule` | Quản trị người dùng, catalog và quy trình chăm sóc |
| `DashboardModule` | Dashboard và kế hoạch vận hành |
| `WebhooksModule` | Tiếp nhận webhook ngoài như SePay |
| `HealthModule` | Health check API và kết nối database |
| `DatabaseModule` | Cấu hình TypeORM và cung cấp `DatabaseService` |
| `MailModule` | Cung cấp dịch vụ gửi email |
| `ScheduleModule` | Hạ tầng lập lịch tác vụ NestJS |

<a id="docker"></a>
## Chạy local bằng Docker Compose

Cần Docker Desktop/Docker Engine và Docker Compose v2.

### 1. Cấu hình môi trường

Tạo `.env` từ [.env.example](./.env.example):

```powershell
Copy-Item .env.example .env
```

Mở `.env`, đặt giá trị riêng cho `POSTGRES_PASSWORD`. Các tích hợp SMTP/SePay có thể để trống nếu chỉ chạy các chức năng local không cần dịch vụ ngoài. Không commit `.env`.

### 2. Build, khởi động database, migration và seed

Chạy tại thư mục gốc repository:

```sh
docker compose build api
docker compose up -d --wait db
docker compose run --rm --no-deps api node dist/database/cli.js migrate
docker compose run --rm --no-deps api node dist/database/cli.js seed
docker compose up -d --wait api
```

Seed là bước khởi tạo dữ liệu mẫu và có thể bỏ qua nếu không cần. Khi đã khởi tạo database, các lần chạy tiếp theo:

```sh
docker compose up -d --wait
```

### 3. Kiểm tra và quản lý

- API health: <http://127.0.0.1:3000/api/health>
- Kết quả khỏe mong đợi: `{"status":"ok","database":"up"}`
- Trạng thái container: `docker compose ps`
- Xem log: `docker compose logs -f api db` (nhấn `Ctrl+C` để thoát)
- Kết nối psql: `docker compose exec db psql -U eatclean -d eatclean`
- Dừng các container, giữ dữ liệu: `docker compose down`

API được publish trên `127.0.0.1:3000` theo mặc định. PostgreSQL chỉ truy cập được trong mạng Compose. Volume `postgres_data` giữ dữ liệu; **không dùng `docker compose down -v` trừ khi chủ ý xóa database**.

Sau khi sửa source, build lại image rồi khởi động lại API:

```sh
docker compose build api
docker compose up -d --wait api
```

Nếu có migration mới, chạy migration bằng image vừa build trước khi khởi động API:

```sh
docker compose run --rm --no-deps api node dist/database/cli.js migrate
```

<a id="node"></a>
## Chạy local bằng Node.js

Cách này chạy API trực tiếp trên máy và cần PostgreSQL 17 đang hoạt động. Ứng dụng không tự đọc file `.env`; cần export các biến môi trường vào terminal.

### 1. Cài dependency và build

Dùng Node.js `22.17.1` và npm `10.9.2`:

```sh
npm ci
npm run build
```

### 2. Tạo database local

Kết nối psql bằng tài khoản quản trị PostgreSQL:

```sh
psql -h 127.0.0.1 -U postgres -d postgres
```

Trong psql, tạo role và database dành riêng cho local:

```sql
CREATE ROLE eatclean LOGIN;
\password eatclean
CREATE DATABASE eatclean_local_dev OWNER eatclean;
COMMENT ON DATABASE eatclean_local_dev IS 'EatClean isolated fixture';
\q
```

`\password` sẽ yêu cầu nhập mật khẩu. Nếu role `eatclean` đã tồn tại, dùng role đó và mật khẩu hiện có.

### 3. Đặt biến kết nối

PowerShell:

```powershell
$env:NODE_ENV = 'development'
$env:PGHOST = '127.0.0.1'
$env:PGPORT = '5432'
$env:PGDATABASE = 'eatclean_local_dev'
$env:PGUSER = 'eatclean'
$env:PGPASSWORD = '<mật khẩu PostgreSQL>'
$env:FRONTEND_ORIGIN = 'http://localhost:5173'
```

Bash hoặc Zsh:

```sh
export NODE_ENV=development
export PGHOST=127.0.0.1
export PGPORT=5432
export PGDATABASE=eatclean_local_dev
export PGUSER=eatclean
export PGPASSWORD='<mật khẩu PostgreSQL>'
export FRONTEND_ORIGIN=http://localhost:5173
```

Nếu không chạy frontend local, có thể bỏ qua `FRONTEND_ORIGIN`. Nếu frontend chạy ở origin khác, đặt biến này khớp giao thức, host và port của frontend.

### 4. Migration, seed và chạy API

```sh
npm run db:migrate
npm run db:seed
npm start
```

Seed có thể bỏ qua nếu chỉ cần khởi động API. Kiểm tra tại <http://localhost:3000/api/health>. `npm start` chạy mã JavaScript đã build trong `dist/`; sau khi sửa TypeScript, chạy lại:

```sh
npm run build
npm start
```

Các script database khác được khai báo trong [package.json](./package.json). Migration/seed admin và rollback có các điều kiện an toàn riêng; không trỏ các thao tác local này tới database production.

## License

Dự án được phát hành theo [giấy phép MIT](./LICENSE).
