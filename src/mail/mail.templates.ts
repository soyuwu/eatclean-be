import type { MailMessage, PasswordResetMailData, PaymentConfirmedMailData } from './mail.types'

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function formatVnd(amount: number) {
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} đ`
}

function wrapHtml(title: string, body: string) {
  return `<!doctype html>
<html lang="vi">
<body style="margin:0;padding:24px;background:#f4f7f5;font-family:Arial,Helvetica,sans-serif;color:#191c1e;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8e4;border-radius:14px;overflow:hidden;">
    <div style="background:#006b2c;color:#ffffff;padding:18px 24px;font-size:18px;font-weight:700;">
      EatClean
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;">
      <h2 style="margin:0 0 12px;font-size:18px;color:#191c1e;">${escapeHtml(title)}</h2>
      ${body}
    </div>
    <div style="padding:14px 24px;background:#f8faf9;border-top:1px solid #e2e8e4;font-size:12px;color:#63706a;">
      Email tự động từ hệ thống EatClean. Vui lòng không trả lời trực tiếp email này.
    </div>
  </div>
</body>
</html>`
}

export function passwordResetTemplate(data: PasswordResetMailData): MailMessage {
  const minutes = data.expiresInMinutes ?? 20
  const safeUrl = escapeHtml(data.resetUrl)
  return {
    to: data.to,
    subject: 'EatClean – đặt lại mật khẩu',
    text: `Mở liên kết trong ${minutes} phút để đặt lại mật khẩu: ${data.resetUrl}`,
    html: wrapHtml(
      'Yêu cầu đặt lại mật khẩu',
      `<p style="margin:0 0 14px;">Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản EatClean. Liên kết bên dưới có hiệu lực trong <strong>${minutes} phút</strong>.</p>
      <p style="margin:0 0 18px;">
        <a href="${safeUrl}" style="display:inline-block;padding:10px 18px;background:#006b2c;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">Đặt lại mật khẩu</a>
      </p>
      <p style="margin:0;font-size:12px;color:#63706a;word-break:break-all;">Nếu nút không hoạt động, hãy dán liên kết này vào trình duyệt:<br>${safeUrl}</p>`,
    ),
  }
}

export function paymentConfirmedTemplate(data: PaymentConfirmedMailData): MailMessage {
  const greeting = data.customerName?.trim() ? `Chào ${data.customerName.trim()},` : 'Chào bạn,'
  const amountText = formatVnd(data.amount)
  return {
    to: data.to,
    subject: `EatClean – xác nhận thanh toán đơn ${data.orderCode}`,
    text: [
      greeting,
      `EatClean đã nhận thanh toán thành công cho đơn hàng ${data.orderCode}.`,
      `- Gói ăn: ${data.packageName}`,
      `- Số tiền: ${amountText}`,
      `- Mã giao dịch: ${data.transactionRef}`,
      'Đơn hàng của bạn đã được xác nhận và đưa vào lịch chuẩn bị giao.',
    ].join('\n'),
    html: wrapHtml(
      'Thanh toán thành công',
      `<p style="margin:0 0 12px;">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 16px;">EatClean đã nhận được thanh toán và tự động xác nhận đơn hàng của bạn.</p>
      <table style="width:100%;border-collapse:collapse;margin:0 0 16px;font-size:14px;">
        <tr><td style="padding:8px 0;color:#63706a;border-bottom:1px solid #eef2ef;">Mã đơn hàng</td><td style="padding:8px 0;text-align:right;font-weight:700;border-bottom:1px solid #eef2ef;">${escapeHtml(data.orderCode)}</td></tr>
        <tr><td style="padding:8px 0;color:#63706a;border-bottom:1px solid #eef2ef;">Gói ăn</td><td style="padding:8px 0;text-align:right;font-weight:700;border-bottom:1px solid #eef2ef;">${escapeHtml(data.packageName)}</td></tr>
        <tr><td style="padding:8px 0;color:#63706a;border-bottom:1px solid #eef2ef;">Số tiền đã thanh toán</td><td style="padding:8px 0;text-align:right;font-weight:700;color:#006b2c;border-bottom:1px solid #eef2ef;">${escapeHtml(amountText)}</td></tr>
        <tr><td style="padding:8px 0;color:#63706a;">Mã giao dịch</td><td style="padding:8px 0;text-align:right;font-weight:700;">${escapeHtml(data.transactionRef)}</td></tr>
      </table>
      <p style="margin:0;">Cảm ơn bạn đã đồng hành cùng EatClean!</p>`,
    ),
  }
}
