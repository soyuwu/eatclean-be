import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, NotFoundException, Param, Patch, Post, Put, Res } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { AccountService } from './account.service'
import type { AddressUpsertRequest, LoginRequest, RegisterRequest, UpdateCustomerProfileRequest, UpdateUserProfileRequest } from './types'
import { CatalogService } from '../catalog/catalog.service'
import { profileFields } from './profile-fields'

@Controller()
export class AccountController {
  constructor(private readonly accounts: AccountService, private readonly catalogService: CatalogService) {}

  @Post('auth/register')
  register(@Body() body: RegisterRequest) { return this.accounts.register(body) }

  @Post('auth/login')
  login(@Body() body: LoginRequest) { return this.accounts.login(body) }

  @Get('auth/me')
  async me(@Headers('authorization') header: string, @Res() response: {json(value: unknown): void}) {
    response.json(await this.accounts.readOptional(header, ({user,role}) => ({user,role,access_token:header.slice(7)}), null))
  }

  @Post('auth/logout') @HttpCode(204)
  logout(@Headers('authorization') header: string) { return this.accounts.logout(header) }

  @Get('account/overview')
  async overview(@Headers('authorization') header: string, @Res() response: {json(value: unknown): void}) {
    const overview = await this.accounts.readOptional(header, ({user,role,customer_profile,addresses}) => ({user,role,customer_profile,addresses}), null)
    response.json(overview)
  }

  @Patch('account/profile')
  update(@Headers('authorization') header: string, @Body() body: UpdateUserProfileRequest) {
    if (!body.full_name?.trim() || (body.phone !== null && typeof body.phone !== 'string')) throw new BadRequestException()
    return this.accounts.access(header, state => Object.assign(state.user, {full_name:body.full_name.trim(), phone:body.phone}), true)
  }

  @Put('account/customer-profile')
  profile(@Headers('authorization') header: string, @Body() body: UpdateCustomerProfileRequest) {
    return this.accounts.access(header, state => Object.assign(state.customer_profile!,profileFields(body)),true)
  }

  private async saveAddress(header: string, body: AddressUpsertRequest, id?: string) {
    if (!(await this.catalogService.getZones()).some(z => z.id === body.delivery_zone_id && z.is_active) ||
      ![body.recipient_name,body.phone,body.address_line].every(v => typeof v === 'string' && v.trim()) ||
      typeof body.is_default !== 'boolean') throw new BadRequestException('Invalid address')
    return this.accounts.access(header, state => {
      const existing = state.addresses.find(a => a.id === id)
      if (id && !existing) throw new NotFoundException()
      const address = {id: id ?? randomUUID(), customer_profile_id:state.customer_profile!.id,
        delivery_zone_id: body.delivery_zone_id, recipient_name: body.recipient_name.trim(), phone: body.phone.trim(),
        address_line: body.address_line.trim(), is_default:body.is_default || !!existing?.is_default || !state.addresses.length}
      if (address.is_default) state.addresses.forEach(a => a.is_default = false)
      if (existing) Object.assign(existing,address)
      else state.addresses.push(address)
      return address
    },true)
  }

  @Post('account/addresses')
  add(@Headers('authorization') h: string,@Body() b: AddressUpsertRequest) {return this.saveAddress(h,b)}

  @Put('account/addresses/:id')
  edit(@Headers('authorization') h: string,@Body() b: AddressUpsertRequest,@Param('id') id: string) {return this.saveAddress(h,b,id)}

  @Patch('account/addresses/:id/default')
  setDefault(@Headers('authorization') h: string,@Param('id') id: string) {
    return this.accounts.access(h,state => {
      if (!state.addresses.some(a => a.id === id)) throw new NotFoundException()
      state.addresses.forEach(a => a.is_default = a.id === id)
      return state.addresses
    },true)
  }

  @Delete('account/addresses/:id') @HttpCode(204)
  remove(@Headers('authorization') h: string,@Param('id') id: string) {
    return this.accounts.access(h,state => {
      const index = state.addresses.findIndex(a => a.id === id)
      if (index < 0) throw new NotFoundException()
      const [removed] = state.addresses.splice(index,1)
      if (removed.is_default && state.addresses.length) state.addresses[0].is_default = true
    },true)
  }

  @Get('account/allergies')
  allergies(@Headers('authorization') h: string) {return this.accounts.readOptional(h,s => s.allergies.map(a => a.allergen_id), [])}

}
