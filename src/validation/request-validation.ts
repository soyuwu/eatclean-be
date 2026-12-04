import { BadRequestException, ValidationPipe } from '@nestjs/common'
import { plainToInstance, type ClassConstructor } from 'class-transformer'
import { validateSync } from 'class-validator'

export const requestPipe = (error: () => Error) =>
  new ValidationPipe({
    transform: false,
    whitelist: false,
    exceptionFactory: error,
  })

// Apply at the original decision point for endpoints that check ownership or state first.
export function validateRequest<T extends object>(
  type: ClassConstructor<T>,
  value: unknown,
  message?: string,
) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    validateSync(plainToInstance(type, value)).length
  ) {
    throw new BadRequestException(message)
  }
}
