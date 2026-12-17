# Chạy EatClean trên EC2, S3 và CloudFront

**Để mã hóa cả kết nối tới EC2**, xem [bật HTTPS với Nginx và Let's Encrypt](HTTPS.md). Chế độ này dùng `ApiOriginProtocol=https-only`, cổng 443 và `API_BIND_ADDRESS=127.0.0.1`. Các bước HTTP dưới đây dành cho cấu hình mặc định.

Người dùng mở `https://<distribution>.cloudfront.net`. Trình duyệt gọi `/api/...` trên cùng website. CloudFront chuyển `/api/*` đến NestJS qua HTTP cổng 3000 và lấy frontend từ S3 riêng tư. PostgreSQL nằm trong mạng Docker của EC2. Không cần mua tên miền hay cài Nginx.

**Giới hạn của cấu hình này** là đoạn CloudFront đến EC2 dùng HTTP. Mật khẩu và bearer token trên đoạn đó chưa được mã hóa. Chỉ dùng dữ liệu thử nghiệm nếu chưa bật TLS cho origin. Khi phục vụ dữ liệu thật, chuyển origin sang HTTPS với chứng chỉ hợp lệ cho hostname của origin. Xem [HTTPS tới origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-https-cloudfront-to-custom-origin.html).

## 1. Chuẩn bị EC2

1. Dùng EC2 Linux có kết nối internet, Docker Engine, Compose v2 hỗ trợ `--wait-timeout` và Bash. Trên máy, kiểm tra bằng `docker info` và `docker compose up --help`. Đăng nhập bằng SSH với IP public hoặc dùng Session Manager.
2. Trong **EC2 → Instances → Details**, chép **Public IPv4 DNS**. Ví dụ `ec2-203-0-113-25.ap-southeast-1.compute.amazonaws.com`. CloudFront cần [tên DNS phân giải công khai](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DownloadDistValuesOrigin.html). Nếu trống, kiểm tra public IPv4 và hai tùy chọn DNS resolution, DNS hostnames của VPC. Nếu địa chỉ đổi sau khi stop/start, cập nhật origin hoặc dùng Elastic IP để giữ ổn định.
3. Trong **Security Groups → Inbound rules**, thêm **Custom TCP**, cổng `3000`, nguồn là prefix list `com.amazonaws.global.cloudfront.origin-facing` (IPv4). Kiểm tra tất cả group gắn vào máy để tránh rule khác mở rộng cổng 3000. Giữ SSH giới hạn cho IP quản trị nếu dùng và không mở 5432. [Prefix list AWS](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/LocationsOfEdgeServers.html) áp dụng cho mọi distribution CloudFront. Nó không xác thực riêng distribution của bạn.

## 2. Tạo hạ tầng frontend hoặc dùng tài nguyên đang có

### Khi tạo mới

[frontend.yaml](frontend.yaml) tạo bucket riêng tư, quyền đọc qua OAC, distribution, hàm rewrite cho React và IAM role để GitHub deploy. Template dùng EC2 sẵn có và không sửa Security Group. Đây là tài nguyên AWS thật và có thể phát sinh phí.

Trong **IAM → Identity providers**, nếu đã có `token.actions.githubusercontent.com` với audience `sts.amazonaws.com`, đặt `CREATE_PROVIDER=false`. Nếu chưa có provider, dùng `true`. Giữ nguyên giá trị này khi cập nhật cùng stack.

Mở **AWS CloudShell** ở region muốn đặt bucket, chọn **Actions → Upload file** để tải lên `frontend.yaml`. Chạy đoạn Bash dưới đây sau khi thay DNS. Nếu chạy từ repo backend trên máy đã đăng nhập AWS CLI, vào thư mục `infra` trước.

```bash
EC2_DNS='THAY_BANG_PUBLIC_IPV4_DNS'
CREATE_PROVIDER=true
SUB='repo:soyuwu@188343689/eatclean-FE@1475274416:ref:refs/heads/main'

aws cloudformation deploy \
  --stack-name eatclean-web --template-file frontend.yaml \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides ApiOriginDns="$EC2_DNS" GitHubSubject="$SUB" CreateGitHubProvider="$CREATE_PROVIDER"

aws cloudformation describe-stacks --stack-name eatclean-web \
  --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' --output table
```

`SUB` dùng ID GitHub của `soyuwu/eatclean-FE` theo định dạng immutable. Kiểm tra thiết lập OIDC của repo. Nếu dùng định dạng cũ, đặt `SUB='repo:soyuwu/eatclean-FE:ref:refs/heads/main'`. Khi đổi repo hoặc dùng fork, cập nhật subject cho đúng repo. Xem [định dạng sub của GitHub](https://docs.github.com/en/actions/reference/security/oidc#example-subject-claims). Không dùng wildcard cho nhánh.

Lưu lại 5 output. `Website` dùng để cấu hình backend. Bốn giá trị còn lại dùng cho GitHub. Trước lần upload đầu, truy cập trang chủ có thể nhận 403 vì bucket còn trống. Khi xóa stack, bucket và provider do stack tạo được giữ lại.

### Khi đã có S3 và CloudFront

Bỏ qua lệnh tạo stack. Áp dụng [hướng dẫn cấu hình thủ công trong repo FE](https://github.com/soyuwu/eatclean-FE/blob/main/.github/DEPLOYMENT.md) cho distribution hiện có. Bản local nằm ở `eatclean-FE/.github/DEPLOYMENT.md`. Dùng **Distribution domain name** với tiền tố `https://` làm giá trị Website. Kiểm tra behavior `/api/*` và bỏ mọi custom error response toàn distribution chuyển 403/404 thành trang React.

## 3. Chạy backend trên EC2

Đưa phiên bản backend chứa các thay đổi này lên EC2 bằng Git hoặc chép mã nguồn, gồm cả `deploy.sh` và `.dockerignore`. Giữ khóa SSH ở máy cá nhân. Trong thư mục repo trên EC2, tạo `.env` khi chưa có.

```bash
cp -n .env.example .env
chmod 600 .env
nano .env
```

Điền mật khẩu riêng cho database mới, giữ mật khẩu hiện có nếu đã có volume. Thay cả hai URL bằng output Website của bạn, thêm `/api` ở dòng cuối.

```dotenv
POSTGRES_PASSWORD=THAY_BANG_MAT_KHAU_RIENG
API_BIND_ADDRESS=0.0.0.0
FRONTEND_ORIGIN=https://dexample.cloudfront.net
PUBLIC_API_URL=https://dexample.cloudfront.net/api
```

Sao lưu database đang dùng trước khi migration. Chạy `bash deploy.sh --seed` nếu muốn khởi tạo vai trò và [dữ liệu mẫu](../README.md#seed) cho database mới. Với database đã có dữ liệu, chạy `bash deploy.sh`. Script dùng mã hiện có, vì vậy cần cập nhật mã trên EC2 trước mỗi lần deploy backend.

```bash
curl -fsS http://127.0.0.1:3000/api/health
curl -fsS https://dexample.cloudfront.net/api/health
```

Cả hai phải trả JSON `{"status":"ok","database":"up"}`. Nếu chỉ lệnh thứ hai lỗi, kiểm tra DNS hiện tại, port, Security Group và trạng thái triển khai CloudFront. Xem thêm `docker compose ps` và `docker compose logs --tail=100 api db`.

## 4. Bật CI/CD cho frontend

Trong **soyuwu/eatclean-FE → Settings → Secrets and variables → Actions → Variables**, thêm 4 **Repository variables**. Nếu cấu hình thủ công, lấy giá trị tương đương từ AWS console.

| Output CloudFormation | Repository variable |
| --- | --- |
| AwsRegion | `AWS_REGION` |
| AwsRoleArn | `AWS_ROLE_ARN` |
| S3Bucket | `S3_BUCKET` |
| CloudFrontDistributionId | `CLOUDFRONT_DISTRIBUTION_ID` |

Đưa workflow `.github/workflows/ci.yml` của frontend lên nhánh `main`. Push lên `main` sẽ tự chạy. Có thể chạy lại bằng **Actions → Frontend CI/CD → Run workflow → main**. Pull request và các nhánh khác chỉ build. Workflow đặt `VITE_API_BASE_URL=/api` và `VITE_USE_MOCK=false`. GitHub lấy quyền AWS tạm thời bằng OIDC.

Sau khi upload S3 và làm mới CloudFront, workflow so sánh trang chủ và `/admin` với bản build rồi kiểm tra JSON của `/api/health`. Nếu bước cuối lỗi, bản mới đã được upload. Kiểm tra thêm `/api/duong-dan-khong-ton-tai` phải trả 404 của API và thử đăng nhập để xác nhận header Authorization được chuyển tiếp. Để quay lại frontend cũ, revert commit lỗi trên `main`. Việc này không hoàn tác migration backend.
