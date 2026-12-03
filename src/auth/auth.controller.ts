import { Body,Controller,Get,Headers,HttpCode,Post,Res } from '@nestjs/common'
import type { LoginRequest,RegisterRequest } from '../account/types'
import { AuthService } from './auth.service'

@Controller()
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Post('auth/register')
  register(@Body() body: RegisterRequest) {
    return this.service.register(body)
  }

  @Post('auth/login')
  login(@Body() body: LoginRequest) {
    return this.service.login(body)
  }

  @Get('auth/me')
  async me(@Headers('authorization') header: string, @Res() response: {json(value: unknown): void}) {
    response.json(await this.service.me(header))
  }

  @Post('auth/logout')
  @HttpCode(204)
  logout(@Headers('authorization') header: string) {
    return this.service.logout(header)
  }

}
