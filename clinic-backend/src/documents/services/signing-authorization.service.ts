import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
  HttpException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

import { DocumentDatabaseService } from '../../database/services/document-database.service';
import { CertificateValidationService } from './certificate-validation.service';

import {
  SigningCertificateData,
  ValidatedSigningCertificate,
} from '../interfaces/signing-certificate.interface';

type CertificatePayload = Omit<
  SigningCertificateData,
  'validFrom' | 'validUntil' | 'revokedAt'
> & {
  validFrom: string;
  validUntil: string;
  revokedAt: string | null;
};

interface DocumentOwnerPayload {
  doctor: {
    doctorId: number;
  };
}

@Injectable()
export class SigningAuthorizationService {
  constructor(
    private readonly database: DocumentDatabaseService,
    private readonly certificateValidation: CertificateValidationService,
  ) {}

  async authorize(
    actorId: number,
    recordId: number,
    certificateId: number,
  ): Promise<ValidatedSigningCertificate> {
    if (
      !this.isValidId(actorId) ||
      !this.isValidId(recordId) ||
      !this.isValidId(certificateId)
    ) {
      throw new BadRequestException(
        'Invalid signing authorization identifiers.',
      );
    }

    try {
      const connection = this.database.getConnection();

      return await connection.transaction('READ COMMITTED', async (manager) => {
        const documentRows: {
          payload: DocumentOwnerPayload;
        }[] = await manager.query(
          `
              SELECT clinic_api.get_prescription_document_data(
                $1::integer,
                $2::integer
              ) AS payload
            `,
          [actorId, recordId],
        );

        const doctorId = documentRows[0]?.payload?.doctor?.doctorId;

        if (!this.isValidId(doctorId)) {
          throw new InternalServerErrorException(
            'Invalid document ownership information.',
          );
        }

        const certificateRows: {
          payload: CertificatePayload;
        }[] = await manager.query(
          `
              SELECT clinic_api.get_signing_certificate(
                $1::integer,
                $2::integer,
                $3::integer
              ) AS payload
            `,
          [actorId, recordId, certificateId],
        );

        const payload = certificateRows[0]?.payload;

        if (!payload) {
          throw new NotFoundException('Signing certificate not found.');
        }

        if (payload.certificateId !== certificateId) {
          throw new ForbiddenException(
            'Signing certificate identity mismatch.',
          );
        }

        const certificate: SigningCertificateData = {
          ...payload,
          validFrom: new Date(payload.validFrom),
          validUntil: new Date(payload.validUntil),
          revokedAt:
            payload.revokedAt === null ? null : new Date(payload.revokedAt),
        };

        return this.certificateValidation.validate(certificate, doctorId);
      });
    } catch (error: unknown) {
      if (error instanceof HttpException) {
        throw error;
      }

      if (error instanceof QueryFailedError) {
        const driverError = error.driverError as {
          code?: string;
        };

        switch (driverError.code) {
          case '42501':
            throw new ForbiddenException('Signing authorization denied.');

          case 'P0002':
            throw new NotFoundException(
              'Eligible record or certificate not found.',
            );

          case '55000':
            throw new ConflictException(
              'Consultation is not eligible for signing.',
            );

          case '22023':
            throw new BadRequestException(
              'Invalid signing authorization request.',
            );
        }
      }

      throw new InternalServerErrorException(
        'Unable to validate signing authorization.',
      );
    }
  }

  private isValidId(value: unknown): value is number {
    return (
      typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value > 0 &&
      value <= 2147483647
    );
  }
}
