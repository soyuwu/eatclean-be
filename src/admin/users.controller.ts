import { Body, Controller, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'
import { CurrentUser, Roles, type Principal } from '../auth/authorization'
import { UsersService, type CreateUserInput, type UserInput } from './users.service'

@Controller('admin/users')
export class UsersController {
  constructor(private readonly service: UsersService) {}

  @Roles('ADMIN')
  @Post()
  create(@CurrentUser() principal: Principal, @Body() b: CreateUserInput) {
    return this.service.create(principal, b)
  }

  @Roles('ADMIN')
  @Put(':id')
  update(@CurrentUser() principal: Principal, @Param('id') id: string, @Body() b: UserInput) {
    return this.service.update(principal, id, b)
  }

  @Roles('ADMIN')
  @Patch(':id')
  @HttpCode(204)
  permissions(@CurrentUser() principal: Principal, @Param('id') id: string, @Body() b: Partial<UserInput>) {
    return this.service.permissions(principal, id, b)
  }
}
