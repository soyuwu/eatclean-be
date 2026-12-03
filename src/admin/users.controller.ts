import { Body,Controller,Get,Header,Headers,HttpCode,Param,Patch,Post,Put } from '@nestjs/common'
import { PasswordService,UsersService,type UserInput } from './users.service'

@Controller('admin/users')
export class UsersController {
  constructor(private readonly service: UsersService) {}

  @Post()
  create(@Headers('authorization') h:string, @Body() b:UserInput) {
    return this.service.create(h, b)
  }

  @Put(':id')
  update(@Headers('authorization') h:string, @Param('id') id:string, @Body() b:UserInput) {
    return this.service.update(h, id, b)
  }

  @Patch(':id')
  @HttpCode(204)
  permissions(@Headers('authorization') h:string, @Param('id') id:string, @Body() b:Partial<UserInput>) {
    return this.service.permissions(h, id, b)
  }
}

@Controller('auth')
export class PasswordController {
  constructor(private readonly service: PasswordService) {}

  @Post('forgot-password')
  request(@Body('email') raw:string) {
    return this.service.request(raw)
  }

  @Get('reset-password') @Header('content-type','text/html; charset=utf-8') @Header('Cache-Control','no-store')
  form(){return `<!doctype html><html lang="vi"><meta charset="utf-8"><title>Đặt lại mật khẩu EatClean</title><form method="post"><h1>Đặt lại mật khẩu EatClean</h1><label>Mật khẩu mới <input type="password" name="password" minlength="8" maxlength="256" required autocomplete="new-password"></label><input type="hidden" name="token"><button>Lưu mật khẩu</button></form><script>document.forms[0].elements.token.value=location.hash.slice(1);history.replaceState(null,'',location.pathname)</script></html>`}

  @Post('reset-password')
  reset(@Body() b:{password:string;token:string}) {
    return this.service.reset(b)
  }
}
