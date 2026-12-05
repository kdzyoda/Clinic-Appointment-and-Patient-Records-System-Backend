import { Injectable } from '@nestjs/common';

import { OpsDatabaseService } from '../database/services/ops-database.service';

export interface DoctorDirectoryRecord {
  doctor_id: number;
  specialty_id: number;
  first_name: string;
  last_name: string;
  specialty_name: string;
}

export interface DoctorScheduleRecord {
  schedule_id: number;
  doctor_id: number;
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_available: boolean;
}

@Injectable()
export class DoctorDirectoryService {
  constructor(private readonly database: OpsDatabaseService) {}

  async listDoctors(): Promise<DoctorDirectoryRecord[]> {
    return this.database.getConnection().query<DoctorDirectoryRecord[]>(`
        SELECT
          doctor_id,
          specialty_id,
          first_name,
          last_name,
          specialty_name
        FROM clinic_api.list_doctors()
        ORDER BY last_name, first_name, doctor_id
      `);
  }

  async listSchedules(doctorId: number): Promise<DoctorScheduleRecord[]> {
    return this.database.getConnection().query<DoctorScheduleRecord[]>(
      `
        SELECT
          schedule_id,
          doctor_id,
          day_of_week,
          start_time,
          end_time,
          is_available
        FROM clinic_api.list_doctor_schedules($1)
        ORDER BY day_of_week, start_time, schedule_id
        `,
      [doctorId],
    );
  }
}
