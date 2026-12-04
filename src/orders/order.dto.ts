import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsObject,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator'

export class OrderShippingDto {
  @Matches(/\S/) ship_to_name!: string
  @Matches(/\S/) ship_to_address!: string
  @Matches(/\S/) ship_to_phone!: string
  @IsInt() @Min(0) @Max(3) custom_count!: number
  @IsArray() @ArrayMinSize(5) @ArrayMaxSize(5) delivery_dates!: string[]
  @IsArray() items!: unknown[]
}

class OrderLineDto {
  @IsInt() @Min(1) @Max(99) quantity!: number
}

export class OrderLinesDto {
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => OrderLineDto)
  items!: OrderLineDto[]
}
