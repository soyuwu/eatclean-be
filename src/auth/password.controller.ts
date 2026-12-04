import { Body, Controller, Get, Header, Post } from '@nestjs/common'
import { PasswordService } from './password.service'

@Controller('auth')
export class PasswordController {
  constructor(private readonly service: PasswordService) {}

  @Post('forgot-password')
  request(@Body('email') raw: string) {
    return this.service.request(raw)
  }

  @Get('reset-password')
  @Header('content-type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  form() {
    return `<!doctype html><html lang="vi"><meta charset="utf-8"><title>Đặt lại mật khẩu EatClean</title><form method="post"><h1>Đặt lại mật khẩu EatClean</h1><label>Mật khẩu mới <input type="password" name="password" minlength="8" maxlength="256" required autocomplete="new-password"></label><input type="hidden" name="token"><button>Lưu mật khẩu</button></form><script>document.forms[0].elements.token.value=location.hash.slice(1);history.replaceState(null,'',location.pathname)</script></html>`
  }

  @Post('reset-password')
  reset(@Body() b: { password: string; token: string }) {
    return this.service.reset(b)
  }
}
