import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Req,
  Res,
  StreamableFile,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import type { Response } from 'express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { RolesGuard } from '../auth/guards/roles.guard';

import { Roles } from '../auth/decorators/roles.decorator';

import type { AuthenticatedRequest } from '../auth/auth.types';

import { PrescriptionDocumentService } from './prescription-document.service';

@Controller('documents')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('doctor')
export class PrescriptionDocumentController {
  constructor(private readonly documents: PrescriptionDocumentService) {}

  @Get('medical-records/:recordId/prescription-preview')
  @Header('Cache-Control', 'no-store, private')
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadPreview(
    @Req() request: AuthenticatedRequest,

    @Param('recordId', ParseIntPipe)
    recordId: number,

    @Res({ passthrough: true })
    response: Response,
  ): Promise<StreamableFile> {
    if (!request.user) {
      throw new UnauthorizedException();
    }

    if (
      !Number.isSafeInteger(recordId) ||
      recordId <= 0 ||
      recordId > 2147483647
    ) {
      throw new BadRequestException('Invalid medical record ID');
    }

    const result = await this.documents.generatePreview(
      request.user.userId,
      recordId,
    );

    response.setHeader('X-Content-SHA256', result.contentHash);

    return new StreamableFile(result.buffer, {
      type: 'application/pdf',

      disposition: `attachment; filename="${result.filename}"`,

      length: result.buffer.length,
    });
  }
}
