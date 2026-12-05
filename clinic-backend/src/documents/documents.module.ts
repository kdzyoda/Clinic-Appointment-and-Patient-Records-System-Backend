import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { SecurityModule } from '../security/security.module';

import { RolesGuard } from '../auth/guards/roles.guard';

import { PrescriptionDocumentController } from './prescription-document.controller';

import { PrescriptionDocumentService } from './prescription-document.service';

import { PrescriptionPdfRenderer } from './renderers/prescription-pdf.renderer';

@Module({
  imports: [AuthModule, DatabaseModule, SecurityModule],

  controllers: [PrescriptionDocumentController],

  providers: [PrescriptionDocumentService, PrescriptionPdfRenderer, RolesGuard],
})
export class DocumentsModule {}
