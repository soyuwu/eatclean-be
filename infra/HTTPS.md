# HTTPS từ CloudFront tới EC2 với Nginx

```text
Trình duyệt → HTTPS → xxxx.cloudfront.net
                       ├── /*      → S3 riêng tư
                       └── /api/*  → HTTPS → Nginx trên EC2:443 → 127.0.0.1:3000 → NestJS
```

Ví dụ dùng **Ubuntu với Nginx chạy trên host**, Certbot và một hostname do bạn kiểm soát. Chứng chỉ trên Nginx phải [được CloudFront tin cậy và khớp tên origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-https-cloudfront-to-custom-origin.html). Chứng chỉ mặc định của CloudFront chỉ bảo vệ đoạn từ trình duyệt tới CloudFront.

## 1. Chuẩn bị hostname và mạng

- Nếu chưa mua tên miền, đăng ký một subdomain ở [DuckDNS](https://www.duckdns.org/) và cập nhật bản ghi IPv4 tới IP public EC2. Thay `eatclean-demo.duckdns.org` trong các lệnh bằng hostname của bạn. Nếu EC2 thay IP sau khi stop/start, cần cập nhật DNS hoặc giữ IP ổn định bằng Elastic IP.
- Mở TCP 443 trong Security Group cho prefix list IPv4 `com.amazonaws.global.cloudfront.origin-facing`. Rule này cho phép nguồn từ các máy chủ CloudFront, không giới hạn riêng distribution của bạn.
- Mở TCP 80 từ `0.0.0.0/0` để Let's Encrypt [xác minh HTTP-01](https://letsencrypt.org/docs/challenge-types/) khi cấp và gia hạn. Virtual host cổng 80 trong mẫu chỉ phục vụ tệp xác minh. Nếu không thể mở 80, dùng DNS-01 với cơ chế tự cập nhật bản ghi TXT của nhà cung cấp DNS.
- Khi cài mới, không mở TCP 3000. Nếu CloudFront đang dùng HTTP 3000, giữ cách kết nối cũ cho tới khi chạy xong bước 4.

## 2. Cấp chứng chỉ trên EC2

Chạy từ thư mục gốc của backend trên EC2. Kiểm tra địa chỉ trả về khớp IP public trước khi tiếp tục.

```bash
ORIGIN=eatclean-demo.duckdns.org
getent ahostsv4 "$ORIGIN"
sudo apt-get update
sudo apt-get install -y nginx certbot
sudo mkdir -p /var/www/letsencrypt
sed "s/ORIGIN_HOST/$ORIGIN/g" infra/nginx-acme.conf | sudo tee /etc/nginx/conf.d/eatclean-acme.conf >/dev/null
sudo nginx -t && sudo systemctl enable --now nginx && sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/letsencrypt --cert-name "$ORIGIN" -d "$ORIGIN"
```

Điền email và chấp nhận điều khoản khi Certbot yêu cầu. Chỉ bật cấu hình 443 sau khi cấp chứng chỉ thành công. Đặt hook để Nginx nạp chứng chỉ mới sau khi gia hạn theo [hướng dẫn Certbot](https://eff-certbot.readthedocs.io/en/stable/using.html#renewing-certificates).

```bash
sed "s/ORIGIN_HOST/$ORIGIN/g" infra/nginx-api.conf | sudo tee /etc/nginx/conf.d/eatclean-api.conf >/dev/null
sudo nginx -t && sudo systemctl reload nginx
sudo install -d /etc/letsencrypt/renewal-hooks/deploy
printf '%s\n' '#!/bin/sh' 'nginx -t && systemctl reload nginx' | sudo tee /etc/letsencrypt/renewal-hooks/deploy/eatclean-nginx >/dev/null
sudo chmod 755 /etc/letsencrypt/renewal-hooks/deploy/eatclean-nginx
sudo systemctl enable --now certbot.timer
sudo certbot renew --dry-run
```

## 3. Cấu hình backend

Nếu cài mới, đặt `API_BIND_ADDRESS=127.0.0.1` trong `.env`. Khi đã có URL CloudFront, đặt `FRONTEND_ORIGIN=https://xxxx.cloudfront.net` và `PUBLIC_API_URL=https://xxxx.cloudfront.net/api`. Chạy [deploy.sh](../deploy.sh) như trong [hướng dẫn chung](README.md#3-chạy-backend-trên-ec2). Với hệ thống đang dùng HTTP 3000, chờ đến bước 5 mới đổi bind.

Nếu backend đã chạy, kiểm tra ngay trên EC2. `--resolve` kết nối tới loopback và vẫn kiểm tra chứng chỉ theo hostname.

```bash
curl -fsS --resolve "$ORIGIN:443:127.0.0.1" "https://$ORIGIN/api/health"
```

## 4. Chuyển CloudFront sang HTTPS

**CloudFormation**. Upload bản [frontend.yaml](frontend.yaml) mới lên CloudShell. Với stack đã có, chọn đúng region và chạy lệnh dưới đây. Các tham số không truyền lại giữ giá trị của stack hiện tại.

```bash
ORIGIN=eatclean-demo.duckdns.org
aws cloudformation deploy \
  --stack-name eatclean-web --template-file frontend.yaml \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides ApiOriginDns="$ORIGIN" ApiOriginProtocol=https-only
```

Nếu tạo stack mới, dùng lệnh ở [mục 2 của hướng dẫn chung](README.md), đặt `EC2_DNS` thành hostname của chứng chỉ và thêm `ApiOriginProtocol=https-only` ở cuối dòng `--parameter-overrides`, giữ cả `GitHubSubject` và `CreateGitHubProvider`. Sau đó hoàn tất bước 3 với URL Website từ stack.

**Nếu quản lý thủ công qua AWS console**, vào CloudFront, chọn distribution và sửa origin EC2. Dùng hostname trên làm Origin domain, để trống Origin path, chọn HTTPS only, HTTPS port 443 và TLSv1.2. Trong behavior `/api/*`, giữ CachingDisabled, cho phép cả 7 methods và đổi Origin request policy thành [AllViewerExceptHostHeader](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-origin-request-policies.html). CloudFront sẽ gửi Host của origin cùng Authorization và query string. Frontend tiếp tục gọi `/api`.

## 5. Kiểm tra và đóng cổng cũ

Chờ distribution triển khai xong và thay địa chỉ sau bằng Website thực tế.

```bash
curl -fsS https://xxxx.cloudfront.net/api/health
```

Khi thấy `{"status":"ok","database":"up"}`, gỡ rule inbound 3000 trên EC2 nếu có. Đặt `API_BIND_ADDRESS=127.0.0.1` trong `.env` nếu trước đó dùng `0.0.0.0`, chạy `docker compose up -d --no-deps --wait api` và kiểm tra lại qua CloudFront. Giữ cổng 80 cho các lần gia hạn HTTP-01.

Nếu nhận 502, kiểm tra `sudo nginx -t`, kết quả curl với `--resolve`, thời hạn chứng chỉ, chuỗi `fullchain.pem`, hostname và policy chuyển tiếp Host. Nếu timeout, kiểm tra DNS và Security Group 443. Nếu dùng CloudFormation, mọi lần cập nhật sau cần duy trì hostname của chứng chỉ và chế độ `https-only`.
