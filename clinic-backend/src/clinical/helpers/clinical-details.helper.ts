import type { EntityManager } from 'typeorm';

import type { FieldEncryptionService } from '../../security/field-encryption.service';

export interface AdditionalClinicalDetails {
  knownAllergies?: string | null;
  prescriptionNotes?: string | null;
}

export interface PrescriptionDetailsPayload {
  medicalRecordId: number;
  knownAllergies: string | null;
  prescriptionNotes: string | null;
  prescriptions: {
    prescriptionId: number;
    quantity: string | null;
  }[];
}

export class ClinicalDetailsHelper {
  constructor(private readonly encryption: FieldEncryptionService) {}

  private encrypt(
    value: string | null | undefined,
    context: string,
  ): string | null {
    if (value === null || value === undefined) {
      return null;
    }

    return this.encryption.encrypt(value, context);
  }

  private decrypt(value: string | null, context: string): string | null {
    if (value === null) {
      return null;
    }

    return this.encryption.decrypt(value, context);
  }

  async updateRecordDetails(
    manager: EntityManager,
    actorId: number,
    recordId: number,
    details: AdditionalClinicalDetails,
  ): Promise<void> {
    const setAllergies = details.knownAllergies !== undefined;

    const setPrescriptionNotes = details.prescriptionNotes !== undefined;

    if (!setAllergies && !setPrescriptionNotes) {
      return;
    }

    const rows = await manager.query<{ updated: boolean }[]>(
      `
        SELECT
          clinic_api.update_prescription_record_details(
            $1::integer,
            $2::integer,
            $3::text,
            $4::text,
            $5::boolean,
            $6::boolean
          ) AS updated
      `,
      [
        actorId,
        recordId,
        this.encrypt(details.knownAllergies, 'medical_record.known_allergies'),
        this.encrypt(
          details.prescriptionNotes,
          'medical_record.prescription_notes',
        ),
        setAllergies,
        setPrescriptionNotes,
      ],
    );

    if (rows[0]?.updated !== true) {
      throw new Error('Clinical details update was unsuccessful.');
    }
  }

  async updateQuantity(
    manager: EntityManager,
    actorId: number,
    prescriptionId: number,
    quantity: string | null | undefined,
  ): Promise<void> {
    if (quantity === undefined) {
      return;
    }

    const rows = await manager.query<{ updated: boolean }[]>(
      `
        SELECT clinic_api.update_prescription_quantity(
          $1::integer,
          $2::integer,
          $3::text
        ) AS updated
      `,
      [
        actorId,
        prescriptionId,
        this.encrypt(quantity, 'prescription.quantity'),
      ],
    );

    if (rows[0]?.updated !== true) {
      throw new Error('Prescription quantity update was unsuccessful.');
    }
  }

  async getRecordDetails(
    manager: EntityManager,
    actorId: number,
    recordId: number,
  ): Promise<PrescriptionDetailsPayload> {
    const rows = await manager.query<{ payload: PrescriptionDetailsPayload }[]>(
      `
        SELECT
          clinic_api.get_prescription_record_details(
            $1::integer,
            $2::integer
          ) AS payload
      `,
      [actorId, recordId],
    );

    const payload = rows[0]?.payload;

    if (
      !payload ||
      payload.medicalRecordId !== recordId ||
      !Array.isArray(payload.prescriptions)
    ) {
      throw new Error('Invalid clinical details retrieval result.');
    }

    return {
      medicalRecordId: payload.medicalRecordId,

      knownAllergies: this.decrypt(
        payload.knownAllergies,
        'medical_record.known_allergies',
      ),

      prescriptionNotes: this.decrypt(
        payload.prescriptionNotes,
        'medical_record.prescription_notes',
      ),

      prescriptions: payload.prescriptions.map((item) => ({
        prescriptionId: item.prescriptionId,

        quantity: this.decrypt(item.quantity, 'prescription.quantity'),
      })),
    };
  }
}
