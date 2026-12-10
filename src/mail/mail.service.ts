import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import * as nodemailer from 'nodemailer'
import { passwordResetTemplate, paymentConfirmedTemplate } from './mail.templates'
import type { MailMessage, PasswordResetMailData, PaymentConfirmedMailData } from './mail.types'

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name)

  isConfigured() {
    return Boolean(process.env.SMTP_HOST?.trim() && process.env.MAIL_FROM?.trim())
  }

  private createTransport() {
    const host = process.env.SMTP_HOST?.trim()
    const from = process.env.MAIL_FROM?.trim()
    if (!host || !from) return null

    const rawPort = process.env.SMTP_PORT?.trim()
    const port = rawPort ? Number(rawPort) : 587
    const secure = port === 465
    const user = process.env.SMTP_USER?.trim()
    const pass = process.env.SMTP_PASSWORD?.trim() ?? ''

    return {
      from,
      transport: nodemailer.createTransport({
        host,
        port,
        secure,
        requireTLS: !secure,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
        auth: user ? { user, pass } : undefined,
      }),
    }
  }

  async send(message: MailMessage): Promise<void> {
    const client = this.createTransport()
    if (!client) throw new ServiceUnavailableException('Chưa cấu hình SMTP_HOST hoặc MAIL_FROM.')
    try {
      await client.transport.sendMail({
        from: client.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      })
    } catch (error) {
      this.logger.error(
        `Failed to send email "${message.subject}" to ${message.to}: ${error instanceof Error ? error.message : String(error)}`,
      )
      throw new ServiceUnavailableException('Không thể gửi email.')
    }
  }

  async sendBestEffort(message: MailMessage, context: string): Promise<boolean> {
    const client = this.createTransport()
    if (!client) {
      this.logger.warn(`Skipping email (${context}): SMTP is not configured`)
      return false
    }
    try {
      await client.transport.sendMail({
        from: client.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      })
      return true
    } catch (error) {
      this.logger.warn(
        `Failed to send email (${context}) to ${message.to}: ${error instanceof Error ? error.message : String(error)}`,
      )
      return false
    }
  }

  sendPasswordReset(data: PasswordResetMailData) {
    return this.send(passwordResetTemplate(data))
  }

  sendPaymentConfirmed(data: PaymentConfirmedMailData) {
    return this.sendBestEffort(paymentConfirmedTemplate(data), `payment-confirmed:${data.orderCode}`)
  }
}
