import { TypeOrmModule } from '@nestjs/typeorm'
import * as entities from '../database/auth.entities'
import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { DatabaseModule } from '../database.module'
import { MailModule } from '../mail/mail.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { AuthGuard, RolesGuard } from './authorization'
import { PasswordResetRepository } from './password-reset.repository'
import { PasswordController } from './password.controller'
import { PasswordService } from './password.service'
import { SessionRepository } from './session.repository'

@Module({
  imports: [TypeOrmModule.forFeature(Object.values(entities)), AccountStoreModule, DatabaseModule, MailModule],
  controllers: [AuthController, PasswordController],
  providers: [
    SessionRepository,
    PasswordResetRepository,
    AuthService,
    PasswordService,
    AuthGuard,
    RolesGuard,
  ],
  exports: [SessionRepository, AuthService, AuthGuard, RolesGuard],
})
export class AuthModule {}
