export interface PrescriptionDocumentPatient {
  patientId: number;
  patientNumber: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender?: string;
}

export interface PrescriptionDocumentDoctor {
  doctorId: number;
  firstName: string;
  lastName: string;
  licenseNumber: string;
  specialty?: string;
}

export interface PrescriptionDocumentItem {
  prescriptionId: number;
  medicationName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string | null;
  quantity?: string | null;
}

export interface PrescriptionDocumentData {
  medicalRecordId: number;
  appointmentId: number;
  finalizedAt: string;
  scheduledAt?: string;
  knownAllergies?: string | null;
  prescriptionNotes?: string | null;
  patient: PrescriptionDocumentPatient;
  doctor: PrescriptionDocumentDoctor;
  prescriptions: PrescriptionDocumentItem[];
}

export interface GeneratedPrescriptionPdf {
  buffer: Buffer;
  filename: string;
  contentHash: string;
}

export type PrescriptionRenderMode = 'preview' | 'academic-signing';
