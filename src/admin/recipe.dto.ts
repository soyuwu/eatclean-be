import { Type } from 'class-transformer'
import { IsArray, IsNumber, IsObject, IsPositive, Matches, ValidateNested } from 'class-validator'

class RecipeLineDto {
  @Matches(/\S/) ingredient_name!: string
  @Matches(/\S/) unit!: string
  @IsNumber() @IsPositive() qty_per_portion!: number
}

export class RecipeDto {
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => RecipeLineDto)
  recipe_items!: RecipeLineDto[]
}
