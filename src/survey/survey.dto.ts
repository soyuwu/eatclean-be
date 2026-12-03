import { IsArray, IsIn, IsString } from 'class-validator'

export class SurveyPreferencesDto {
  @IsIn(['BALANCED', 'HIGH_PROTEIN', 'LOW_CARB', 'VEGETARIAN']) taste_preference!: string
  @IsArray() @IsString({ each: true }) allergen_ids!: string[]
}
