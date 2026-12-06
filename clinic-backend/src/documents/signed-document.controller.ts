import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedRequest } from '../auth/auth.types';

import {
  Controller,
  Get,
  Param,
  Req,
  Res,
  UseGuards,
  StreamableFile,
  UnauthorizedException,
} from '@nestjs/common';

import type { Response } from 'express';

import { SignedDocumentRetrievalService } from './services/signed-document-retrieval.service';

@Controller('documents/prescriptions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('doctor')
export class SignedDocumentController {
  constructor(private readonly retrieval: SignedDocumentRetrievalService) {}

  @Get(':documentId/download')
  async download(
    @Param('documentId') documentId: string,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    if (!request.user) {
      throw new UnauthorizedException('Authentication required.');
    }

    const document = await this.retrieval.retrieve(
      request.user.userId,
      documentId,
    );

    response.setHeader('Cache-Control', 'private, no-store, max-age=0');

    response.setHeader('Pragma', 'no-cache');

    response.setHeader('X-Content-Type-Options', 'nosniff');

    response.setHeader('X-Content-SHA256', document.contentHash);

    response.setHeader(
      'X-Certificate-Revoked',
      String(document.certificateRevoked),
    );

    response.setHeader('X-Signature-Trust', 'academic-self-signed');

    return new StreamableFile(document.buffer, {
      type: 'application/pdf',
      disposition: `attachment; filename="${document.filename}"`,
      length: document.buffer.length,
    });
  }
}
