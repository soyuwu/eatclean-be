import { Type } from 'class-transformer'
import { IsArray, IsNumber, IsObject, IsString, Min, ValidateIf, ValidateNested } from 'class-validator'

class ReceiptLineDto {
  @IsNumber() @Min(0) received_qty!: number
  @ValidateIf((line) => line.received_qty > 0) @IsString() lot_code!: string
}

export class ReceiptDto {
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ReceiptLineDto)
  items!: ReceiptLineDto[]
}
