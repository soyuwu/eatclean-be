import { Body,Controller,Delete,Get,Headers,HttpCode,Param,Patch,Post,Put,Res } from '@nestjs/common'
import { AccountProfileService } from './account-profile.service'
import type { AddressUpsertRequest,LoginRequest,RegisterRequest,UpdateCustomerProfileRequest,UpdateUserProfileRequest } from './types'

@Controller()
export class AccountController {
  constructor(private readonly service: AccountProfileService) {}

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

  @Get('account/overview')
  async overview(@Headers('authorization') header: string, @Res() response: {json(value: unknown): void}) {
    response.json(await this.service.overview(header))
  }

  @Patch('account/profile')
  update(@Headers('authorization') header: string, @Body() body: UpdateUserProfileRequest) {
    return this.service.update(header, body)
  }

  @Put('account/customer-profile')
  profile(@Headers('authorization') header: string, @Body() body: UpdateCustomerProfileRequest) {
    return this.service.profile(header, body)
  }

  @Post('account/addresses')
  add(@Headers('authorization') h: string, @Body() b: AddressUpsertRequest) {
    return this.service.add(h, b)
  }

  @Put('account/addresses/:id')
  edit(@Headers('authorization') h: string, @Body() b: AddressUpsertRequest, @Param('id') id: string) {
    return this.service.edit(h, b, id)
  }

  @Patch('account/addresses/:id/default')
  setDefault(@Headers('authorization') h: string, @Param('id') id: string) {
    return this.service.setDefault(h, id)
  }

  @Delete('account/addresses/:id')
  @HttpCode(204)
  remove(@Headers('authorization') h: string, @Param('id') id: string) {
    return this.service.remove(h, id)
  }

  @Get('account/allergies')
  allergies(@Headers('authorization') h: string) {
    return this.service.allergies(h)
  }
}
