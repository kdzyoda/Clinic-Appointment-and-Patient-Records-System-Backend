import { Controller, Get, Header, Req, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import type { AuthenticatedRequest } from '../auth/auth.types';

@Controller('rbac')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RbacController {
  @Get('admin')
  @Header('Cache-Control', 'no-store')
  @Roles('admin')
  adminAccess(@Req() request: AuthenticatedRequest) {
    return {
      authorized: true,
      resource: 'administrative',
      user: request.user,
    };
  }

  @Get('doctor')
  @Header('Cache-Control', 'no-store')
  @Roles('doctor')
  doctorAccess(@Req() request: AuthenticatedRequest) {
    return {
      authorized: true,
      resource: 'clinical',
      user: request.user,
    };
  }

  @Get('receptionist')
  @Header('Cache-Control', 'no-store')
  @Roles('receptionist')
  receptionistAccess(@Req() request: AuthenticatedRequest) {
    return {
      authorized: true,
      resource: 'clinic-operations',
      user: request.user,
    };
  }
}
