import { Matches } from 'class-validator'

export class CatalogNameDto {
  @Matches(/\S/) name!: string
}

export class PackageNameDto extends CatalogNameDto {
  @Matches(/\S/) code!: string
}
