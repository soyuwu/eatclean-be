import { IsString } from 'class-validator'
import type { LoginRequest, RegisterRequest } from '../account/types'

export class LoginDto implements LoginRequest {
  @IsString() email!: string
  @IsString() password!: string
}

export class RegisterDto extends LoginDto implements RegisterRequest {
  @IsString() full_name!: string
  @IsString() phone!: string
}
