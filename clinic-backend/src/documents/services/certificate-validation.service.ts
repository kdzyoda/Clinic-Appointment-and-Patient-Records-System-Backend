import { Injectable, ForbiddenException } from '@nestjs/common';
import { X509Certificate } from 'node:crypto';

import {
  SigningCertificateData,
  ValidatedSigningCertificate,
} from '../interfaces/signing-certificate.interface';

const ACADEMIC_CERTIFICATE_FINGERPRINT =
  '3152059442301a8768b9dea84b53b5d4a39819aa262b34158c2f556f93744238';

const ACADEMIC_DOCTOR_ID = 35;
const ACADEMIC_CLOUD_DOCTOR_ID = 1;

function resolveAcademicTrustAnchor(): {
  doctorId: number;
  fingerprint: string;
} {
  if (process.env.NODE_ENV === 'production') {
    const fingerprint =
      process.env.ACADEMIC_CLOUD_CERTIFICATE_FINGERPRINT;

    if (!fingerprint || !/^[0-9a-f]{64}$/.test(fingerprint)) {
      throw new Error('Cloud academic certificate pin is unavailable.');
    }

    return {
      doctorId: ACADEMIC_CLOUD_DOCTOR_ID,
      fingerprint,
    };
  }

  return {
    doctorId: ACADEMIC_DOCTOR_ID,
    fingerprint: ACADEMIC_CERTIFICATE_FINGERPRINT,
  };
}

@Injectable()
export class CertificateValidationService {
  validate(
    data: SigningCertificateData,
    expectedDoctorId: number,
  ): ValidatedSigningCertificate {
    try {
      const trustAnchor = resolveAcademicTrustAnchor();

      if (
        !Number.isSafeInteger(expectedDoctorId) ||
        expectedDoctorId <= 0 ||
        !Number.isSafeInteger(data.certificateId) ||
        data.certificateId <= 0 ||
        data.doctorId !== expectedDoctorId ||
        expectedDoctorId !== trustAnchor.doctorId
      ) {
        this.reject();
      }

      if (data.revokedAt !== null) {
        this.reject();
      }

      if (
        typeof data.publicCertificate !== 'string' ||
        data.publicCertificate.length > 32768
      ) {
        this.reject();
      }

      const pem = data.publicCertificate.trim();

      if (
        !/^-----BEGIN CERTIFICATE-----\r?\n[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----$/.test(
          pem,
        )
      ) {
        this.reject();
      }

      const certificate = new X509Certificate(pem);

      const fingerprint = certificate.fingerprint256
        .replace(/:/g, '')
        .toLowerCase();

      if (
        !/^[0-9a-f]{64}$/.test(data.fingerprintSha256) ||
        fingerprint !== data.fingerprintSha256 ||
        fingerprint !== trustAnchor.fingerprint
      ) {
        this.reject();
      }

      if (
        certificate.serialNumber !== data.serialNumber ||
        certificate.issuer !== data.issuer ||
        certificate.subject !== data.subjectDn
      ) {
        this.reject();
      }

      const certificateValidFrom = new Date(certificate.validFrom);

      const certificateValidUntil = new Date(certificate.validTo);

      const validFrom = data.validFrom.getTime();
      const validUntil = data.validUntil.getTime();
      const now = Date.now();

      if (
        !Number.isFinite(validFrom) ||
        !Number.isFinite(validUntil) ||
        validFrom !== certificateValidFrom.getTime() ||
        validUntil !== certificateValidUntil.getTime() ||
        validFrom >= validUntil ||
        now < validFrom ||
        now >= validUntil
      ) {
        this.reject();
      }

      if (
        certificate.ca ||
        certificate.subject !== certificate.issuer ||
        certificate.publicKey.asymmetricKeyType !== 'rsa' ||
        (certificate.publicKey.asymmetricKeyDetails?.modulusLength ?? 0) <
          3072 ||
        !certificate.verify(certificate.publicKey)
      ) {
        this.reject();
      }

      return {
        certificateId: data.certificateId,
        doctorId: data.doctorId,
        serialNumber: certificate.serialNumber,
        fingerprintSha256: fingerprint,
        publicCertificate: certificate.toString(),
        validFrom: certificateValidFrom,
        validUntil: certificateValidUntil,
        trustMode: 'academic-self-signed',
      };
    } catch {
      this.reject();
    }
  }

  private reject(): never {
    throw new ForbiddenException(
      'Certificate is not authorized for academic signing.',
    );
  }
}
