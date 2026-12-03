import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Res,
  UnauthorizedException,
} from '@nestjs/common'
import { requestPipe } from '../validation/request-validation'
import { AuthService } from './auth.service'
import { LoginDto, RegisterDto } from './credentials.dto'

@Controller()
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Post('auth/register')
  register(@Body(requestPipe(() => new BadRequestException('Invalid registration'))) body: RegisterDto) {
    return this.service.register(body)
  }

  @Post('auth/login')
  login(@Body(requestPipe(() => new UnauthorizedException())) body: LoginDto) {
    return this.service.login(body)
  }

  @Get('auth/me')
  async me(@Headers('authorization') header: string, @Res() response: { json(value: unknown): void }) {
    response.json(await this.service.me(header))
  }

  @Post('auth/logout')
  @HttpCode(204)
  logout(@Headers('authorization') header: string) {
    return this.service.logout(header)
  }
}
