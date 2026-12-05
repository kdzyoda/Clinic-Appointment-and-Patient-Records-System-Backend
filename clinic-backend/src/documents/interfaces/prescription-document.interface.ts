export interface PrescriptionDocumentPatient {
  patientId: number;
  patientNumber: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
}

export interface PrescriptionDocumentDoctor {
  doctorId: number;
  firstName: string;
  lastName: string;
  licenseNumber: string;
}

export interface PrescriptionDocumentItem {
  prescriptionId: number;
  medicationName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string | null;
}

export interface PrescriptionDocumentData {
  medicalRecordId: number;
  appointmentId: number;
  finalizedAt: string;
  patient: PrescriptionDocumentPatient;
  doctor: PrescriptionDocumentDoctor;
  prescriptions: PrescriptionDocumentItem[];
}

export interface GeneratedPrescriptionPdf {
  buffer: Buffer;
  filename: string;
  contentHash: string;
}
