import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { UserRoleType } from '../../shared/constants';

export interface AuthenticatedUser {
  id: string;
  email: string | null;
  phone?: string | null;
  role: UserRoleType;
  name: string;
}

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRoleType[]) => SetMetadata(ROLES_KEY, roles);

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const req = ctx.switchToHttp().getRequest<{ user: AuthenticatedUser }>();
    return req.user;
  },
);
