import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common'
import { randomBytes } from 'node:crypto'
import { createTransport } from 'nodemailer'
import { digest, hashPassword } from './credentials'
import { PasswordResetRepository } from './password-reset.repository'

@Injectable()
export class PasswordService {
  constructor(private readonly resets: PasswordResetRepository) {}

  async request(raw: string) {
    if (typeof raw !== 'string' || !/^\S+@\S+\.\S+$/.test(raw.trim()))
      throw new BadRequestException('Invalid email')
    if (!process.env.SMTP_HOST || !process.env.MAIL_FROM || !process.env.PUBLIC_API_URL)
      throw new ServiceUnavailableException('Chưa cấu hình SMTP hoặc PUBLIC_API_URL.')
    const email = raw.trim().toLowerCase(),
      token = randomBytes(32).toString('hex')
    const { rowCount } = await this.resets.issue(email, digest(token))
    if (rowCount) {
      const mail = createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_PORT === '465',
        requireTLS: process.env.SMTP_PORT !== '465',
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
          : undefined,
      })
      const url = process.env.PUBLIC_API_URL.replace(/\/$/, '') + '/auth/reset-password#' + token
      try {
        await mail.sendMail({
          from: process.env.MAIL_FROM,
          to: email,
          subject: 'EatClean – đặt lại mật khẩu',
          text: 'Mở liên kết trong 20 phút để đặt lại mật khẩu: ' + url,
        })
      } catch {
        await this.resets.discard(digest(token))
        throw new ServiceUnavailableException('Không thể gửi email.')
      }
    }
    return { email, message: 'Nếu tài khoản đang hoạt động, hướng dẫn sẽ được gửi qua email.' }
  }

  async reset(b: { password: string; token: string }) {
    if (
      typeof b.password !== 'string' ||
      b.password.length < 8 ||
      b.password.length > 256 ||
      !/^\w{64}$/.test(b.token)
    )
      throw new BadRequestException()
    const hash = await hashPassword(b.password)
    const { rowCount } = await this.resets.consume(digest(b.token), hash)
    if (!rowCount) throw new BadRequestException('Liên kết không hợp lệ hoặc đã hết hạn.')
    return { message: 'Đã đổi mật khẩu. Vui lòng đăng nhập lại.' }
  }
}
