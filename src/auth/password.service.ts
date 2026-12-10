import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common'
import { randomBytes } from 'node:crypto'
import { MailService } from '../mail/mail.service'
import { digest, hashPassword } from './credentials'
import { PasswordResetRepository } from './password-reset.repository'

@Injectable()
export class PasswordService {
  constructor(
    private readonly resets: PasswordResetRepository,
    private readonly mail: MailService,
  ) {}

  async request(raw: string) {
    if (typeof raw !== 'string' || !/^\S+@\S+\.\S+$/.test(raw.trim()))
      throw new BadRequestException('Invalid email')
    const publicApiUrl = process.env.PUBLIC_API_URL?.trim()
    if (!this.mail.isConfigured() || !publicApiUrl)
      throw new ServiceUnavailableException('Chưa cấu hình SMTP hoặc PUBLIC_API_URL.')
    const email = raw.trim().toLowerCase(),
      token = randomBytes(32).toString('hex')
    const { rowCount } = await this.resets.issue(email, digest(token))
    if (rowCount) {
      const url = publicApiUrl.replace(/\/$/, '') + '/auth/reset-password#' + token
      try {
        await this.mail.sendPasswordReset({ to: email, resetUrl: url })
      } catch (error) {
        await this.resets.discard(digest(token))
        throw error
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
