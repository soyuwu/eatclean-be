import { IsOptional, IsString, Matches } from 'class-validator'

export class SupplierDto {
  @Matches(/\S/) name!: string
  @IsOptional() @IsString() email?: string | null
  @IsOptional() @IsString() phone?: string | null
  @IsOptional() @IsString() address?: string | null
}
