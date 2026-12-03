import { IsOptional, IsString, Matches } from 'class-validator'

export class CatalogNameDto {
  @Matches(/\S/) name!: string
}

export class PackageNameDto extends CatalogNameDto {
  @Matches(/\S/) code!: string
}

export class SupplierDto extends CatalogNameDto {
  @IsOptional() @IsString() email?: string | null
  @IsOptional() @IsString() phone?: string | null
  @IsOptional() @IsString() address?: string | null
}
