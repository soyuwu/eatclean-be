import {
  applyDecorators,
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { RoleCode } from '../account/types'
import { AuthService } from './auth.service'

export interface Principal {
  id: string
  role: RoleCode
}

interface SessionRequest {
  headers: { authorization?: string }
  principal: Principal
}

const allowedRoles = Symbol('allowedRoles')

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly sessions: AuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<SessionRequest>()
    request.principal = await this.sessions.principal(request.headers.authorization)
    return true
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<RoleCode[]>(allowedRoles, [
      context.getHandler(),
      context.getClass(),
    ])
    const { principal } = context.switchToHttp().getRequest<SessionRequest>()
    if (!principal || !roles?.includes(principal.role)) throw new ForbiddenException()
    return true
  }
}

export const Roles = (...roles: RoleCode[]) =>
  applyDecorators(SetMetadata(allowedRoles, roles), UseGuards(AuthGuard, RolesGuard))

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<SessionRequest>().principal,
)
