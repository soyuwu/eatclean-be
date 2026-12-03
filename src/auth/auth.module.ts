import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { DatabaseModule } from '../database.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { AuthGuard,RolesGuard } from './authorization'
import { PasswordController } from './password.controller'
import { PasswordService } from './password.service'

@Module({
  imports: [AccountStoreModule, DatabaseModule],
  controllers: [AuthController, PasswordController],
  providers: [AuthService, PasswordService, AuthGuard, RolesGuard],
  exports: [AuthService, AuthGuard, RolesGuard],
})
export class AuthModule {}
