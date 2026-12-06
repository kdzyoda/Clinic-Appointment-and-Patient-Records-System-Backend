import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';

import { createHash } from 'node:crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { SignPdf } from '@signpdf/signpdf';
import { P12Signer } from '@signpdf/signer-p12';
import { pdflibAddPlaceholder } from '@signpdf/placeholder-pdf-lib';

import { ValidatedSigningCertificate } from '../interfaces/signing-certificate.interface';

export interface AcademicSignedPdf {
  buffer: Buffer;
  contentHash: string;
  certificateId: number;
  certificateFingerprint: string;
  trustMode: 'academic-self-signed';
}

@Injectable()
export class PdfSigningService {
  async signAcademicPdf(
    unsignedPdf: Buffer,
    certificate: ValidatedSigningCertificate,
    signingBundle: Buffer,
    passphrase: string,
    mode: 'historical' | 'professional' = 'historical',
  ): Promise<AcademicSignedPdf> {
    if (
      !Buffer.isBuffer(unsignedPdf) ||
      unsignedPdf.length < 100 ||
      unsignedPdf.length > 10 * 1024 * 1024 ||
      unsignedPdf.subarray(0, 5).toString('ascii') !== '%PDF-' ||
      !Buffer.isBuffer(signingBundle) ||
      signingBundle.length === 0 ||
      signingBundle.length > 1024 * 1024 ||
      typeof passphrase !== 'string' ||
      passphrase.length === 0 ||
      certificate.trustMode !== 'academic-self-signed' ||
      (mode !== 'historical' && mode !== 'professional')
    ) {
      throw new BadRequestException('Invalid academic signing input.');
    }

    try {
      const pdfDocument = await PDFDocument.load(unsignedPdf);

      if (mode === 'professional') {
        if (pdfDocument.getTitle() !== 'CliniQ Academic Prescription') {
          throw new Error('Invalid professional signing preparation.');
        }
      }

      if (mode === 'historical') {
        const page = pdfDocument.addPage();

        const font = await pdfDocument.embedFont(StandardFonts.Helvetica);

        const bold = await pdfDocument.embedFont(StandardFonts.HelveticaBold);

        const lines = [
          'ACADEMIC SIGNATURE TEST',
          'This document is not a medical prescription for actual use.',
          'The original prescription preview is retained unchanged',
          'in appearance. A cryptographic signature is embedded',
          'for controlled academic testing only.',
          '',
          'Certificate ID: ' + certificate.certificateId,
          'Doctor ID: ' + certificate.doctorId,
          'Certificate fingerprint:',
          certificate.fingerprintSha256,
          '',
          'Trust mode: Self-signed academic certificate',
          'PNPKI-issued: No',
        ];

        let y = page.getHeight() - 65;

        for (const [index, line] of lines.entries()) {
          page.drawText(line, {
            x: 45,
            y,
            size: index === 0 ? 16 : 10,
            font: index === 0 ? bold : font,
            color: index === 0 ? rgb(0.65, 0.1, 0.1) : rgb(0.15, 0.15, 0.15),
          });

          y -= index === 0 ? 35 : 22;
        }
      }

      pdflibAddPlaceholder({
        pdfDoc: pdfDocument,
        reason:
          mode === 'professional'
            ? 'CliniQ academic prescription signature'
            : 'CliniQ academic cryptographic signing test',
        contactInfo: 'Academic development environment',
        name: 'CliniQ Synthetic Doctor 35',
        location: 'Philippines',
        signatureLength: 16384,
      });

      const preparedPdf = Buffer.from(
        await pdfDocument.save({
          useObjectStreams: false,
        }),
      );

      const signer = new P12Signer(signingBundle, {
        passphrase,
      });

      const signPdf = new SignPdf();

      const signedPdf = await signPdf.sign(preparedPdf, signer);

      if (
        !Buffer.isBuffer(signedPdf) ||
        signedPdf.subarray(0, 5).toString('ascii') !== '%PDF-'
      ) {
        throw new Error('Invalid signed PDF output.');
      }

      return {
        buffer: signedPdf,
        contentHash: createHash('sha256').update(signedPdf).digest('hex'),
        certificateId: certificate.certificateId,
        certificateFingerprint: certificate.fingerprintSha256,
        trustMode: 'academic-self-signed',
      };
    } catch {
      throw new InternalServerErrorException('Academic PDF signing failed.');
    }
  }
}
