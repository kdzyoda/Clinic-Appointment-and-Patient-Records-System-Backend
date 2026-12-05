import { Injectable } from '@nestjs/common';

import { OpsDatabaseService } from '../database/services/ops-database.service';

export interface SpecialtyRecord {
  specialty_id: number;
  name: string;
  description: string | null;
}

export interface AppointmentStatusRecord {
  status_id: number;
  code: string;
  name: string;
  description: string | null;
}

@Injectable()
export class ClinicService {
  constructor(private readonly database: OpsDatabaseService) {}

  async listSpecialties(): Promise<SpecialtyRecord[]> {
    return this.database.getConnection().query<SpecialtyRecord[]>(`
        SELECT
          specialty_id,
          name,
          description
        FROM clinic_api.list_specialties()
        ORDER BY name, specialty_id
      `);
  }

  async listAppointmentStatuses(): Promise<AppointmentStatusRecord[]> {
    return this.database.getConnection().query<AppointmentStatusRecord[]>(`
        SELECT
          status_id,
          code,
          name,
          description
        FROM clinic_api.list_appointment_statuses()
        ORDER BY status_id
      `);
  }
}
