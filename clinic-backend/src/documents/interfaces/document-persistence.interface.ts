export interface PrescriptionDocumentDraft {
  documentId: string;
  medicalRecordId: number;
  documentNumber: string;
  version: number;
  storageKey: string;
  documentStatus: 'draft';
  createdAt: string;
}

export interface SignedPrescriptionMetadata {
  documentId: string;
  medicalRecordId: number;
  documentNumber: string;
  version: number;
  storageKey: string;
  contentHash: string;
  certificateId: number;
  certificateFingerprint: string;
  documentStatus: 'signed';
  signedAt: string;
  createdAt: string;
}

export interface RetrievedSignedPrescriptionMetadata extends SignedPrescriptionMetadata {
  certificateRevokedAt: string | null;
}

export interface StoredPrescriptionDocument {
  storageKey: string;
  contentHash: string;
  byteLength: number;
}
