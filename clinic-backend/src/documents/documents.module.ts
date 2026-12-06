import { SignedDocumentController } from './signed-document.controller';
import { SignedDocumentRetrievalService } from './services/signed-document-retrieval.service';
import { DocumentStorageService } from './services/document-storage.service';
import { DocumentIssuanceService } from './services/document-issuance.service';
import { PdfSigningService } from './services/pdf-signing.service';
import { SigningAuthorizationService } from './services/signing-authorization.service';
import { CertificateValidationService } from './services/certificate-validation.service';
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

  controllers: [SignedDocumentController, PrescriptionDocumentController],

  providers: [
    SignedDocumentRetrievalService,
    DocumentStorageService,
    DocumentIssuanceService,
    PdfSigningService,
    SigningAuthorizationService,
    CertificateValidationService,
    PrescriptionDocumentService,
    PrescriptionPdfRenderer,
    RolesGuard,
  ],
})
export class DocumentsModule {}
