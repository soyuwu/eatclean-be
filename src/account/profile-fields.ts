import { BadRequestException } from '@nestjs/common'
import type { UpdateCustomerProfileRequest } from './types'

export function profileFields(body: UpdateCustomerProfileRequest) {
  const { gender, birth_date, height_cm, weight_kg, activity_level, goal } = body
  if ((gender !== null && !['MALE','FEMALE'].includes(gender)) ||
    (birth_date !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(birth_date) || !Number.isFinite(Date.parse(birth_date)) || Date.parse(birth_date) > Date.now())) ||
    (height_cm !== null && !(Number.isFinite(height_cm) && height_cm > 0 && height_cm <= 300)) ||
    (weight_kg !== null && !(Number.isFinite(weight_kg) && weight_kg > 0 && weight_kg <= 700)) ||
    (activity_level !== null && !['SEDENTARY','LIGHT','MODERATE','ACTIVE','VERY_ACTIVE'].includes(activity_level)) ||
    (goal !== null && !['LOSE_WEIGHT','MAINTAIN','GAIN_MUSCLE'].includes(goal))) throw new BadRequestException('Invalid profile')
  return {gender,birth_date,height_cm,weight_kg,activity_level,goal}
}
