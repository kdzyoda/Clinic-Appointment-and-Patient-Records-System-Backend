export interface SigningCertificateData {
  certificateId: number;
  doctorId: number;
  serialNumber: string;
  issuer: string;
  subjectDn: string;
  fingerprintSha256: string;
  publicCertificate: string;
  validFrom: Date;
  validUntil: Date;
  revokedAt: Date | null;
}

export interface ValidatedSigningCertificate {
  certificateId: number;
  doctorId: number;
  serialNumber: string;
  fingerprintSha256: string;
  publicCertificate: string;
  validFrom: Date;
  validUntil: Date;
  trustMode: 'academic-self-signed';
}
