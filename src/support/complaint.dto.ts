import { Type } from 'class-transformer'
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsObject,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator'

class ComplaintLineDto {
  @IsString() order_item_id!: string
  @IsInt() @Min(1) quantity!: number
}

export class ComplaintDto {
  @Matches(/\S/) description!: string
  @IsArray()
  @ArrayNotEmpty()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ComplaintLineDto)
  items!: ComplaintLineDto[]
}
