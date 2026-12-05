import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { CatalogService } from '../catalog/catalog.service'
import { AccountService } from './account.service'
import { profileFields } from './profile-fields'
import type { AddressUpsertRequest, UpdateCustomerProfileRequest, UpdateUserProfileRequest } from './types'

@Injectable()
export class AccountProfileService {
  constructor(
    private readonly accounts: AccountService,
    private readonly catalogService: CatalogService,
  ) {}

  async overview(header: string) {
    const overview = await this.accounts.readOptional('profile',
      header,
      ({ user, role, customer_profile, addresses }) => ({ user, role, customer_profile, addresses }),
      null,
    )
    return overview
  }

  update(header: string, body: UpdateUserProfileRequest) {
    if (
      typeof body.full_name !== 'string' ||
      !body.full_name.trim() ||
      (body.phone !== null && typeof body.phone !== 'string')
    )
      throw new BadRequestException()
    return this.accounts.access('profile',
      header,
      (state) => Object.assign(state.user, { full_name: body.full_name.trim(), phone: body.phone }),
      true,
    )
  }

  profile(header: string, body: UpdateCustomerProfileRequest) {
    return this.accounts.access('profile',
      header,
      (state) => Object.assign(state.customer_profile!, profileFields(body)),
      true,
    )
  }

  private async saveAddress(header: string, body: AddressUpsertRequest, id?: string) {
    if (
      !(await this.catalogService.getZones()).some((z) => z.id === body.delivery_zone_id && z.is_active) ||
      ![body.recipient_name, body.phone, body.address_line].every((v) => typeof v === 'string' && v.trim()) ||
      typeof body.is_default !== 'boolean'
    )
      throw new BadRequestException('Invalid address')
    return this.accounts.access('profile',
      header,
      (state) => {
        const existing = state.addresses.find((a) => a.id === id)
        if (id && !existing) throw new NotFoundException()
        const address = {
          id: id ?? randomUUID(),
          customer_profile_id: state.customer_profile!.id,
          delivery_zone_id: body.delivery_zone_id,
          recipient_name: body.recipient_name.trim(),
          phone: body.phone.trim(),
          address_line: body.address_line.trim(),
          is_default: body.is_default || !!existing?.is_default || !state.addresses.length,
        }
        if (address.is_default) state.addresses.forEach((a) => (a.is_default = false))
        if (existing) Object.assign(existing, address)
        else state.addresses.push(address)
        return address
      },
      true,
    )
  }

  add(h: string, b: AddressUpsertRequest) {
    return this.saveAddress(h, b)
  }

  edit(h: string, b: AddressUpsertRequest, id: string) {
    return this.saveAddress(h, b, id)
  }

  setDefault(h: string, id: string) {
    return this.accounts.access('profile',
      h,
      (state) => {
        if (!state.addresses.some((a) => a.id === id)) throw new NotFoundException()
        state.addresses.forEach((a) => (a.is_default = a.id === id))
        return state.addresses
      },
      true,
    )
  }

  remove(h: string, id: string) {
    return this.accounts.access('profile',
      h,
      (state) => {
        const index = state.addresses.findIndex((a) => a.id === id)
        if (index < 0) throw new NotFoundException()
        const [removed] = state.addresses.splice(index, 1)
        if (removed.is_default && state.addresses.length) state.addresses[0].is_default = true
      },
      true,
    )
  }

  allergies(h: string) {
    return this.accounts.readOptional('profile',h, (s) => s.allergies.map((a) => a.allergen_id), [])
  }
}
