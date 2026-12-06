export type AnalyticsReportType =
  | 'overview'
  | 'daily'
  | 'monthly'
  | 'status-summary'
  | 'doctor-workload'
  | 'specialty-demand'
  | 'patient-registration';

export interface AnalyticsOverview {
  totalAppointments: number;
  registeredPatients: number;
  activeDoctors: number;
  completedAppointments: number;
}

export interface AppointmentCounts {
  total_appointments: number;
  scheduled: number;
  checked_in: number;
  in_progress: number;
  completed: number;
  cancelled: number;
  no_show: number;
}

export interface DailyAppointmentReport extends AppointmentCounts {
  appointment_date: string;
}

export interface MonthlyAppointmentReport extends AppointmentCounts {
  appointment_month: string;
}

export interface AppointmentStatusReport {
  status_id: number;
  status_code: string;
  status_name: string;
  total_appointments: number;
}

export interface DoctorWorkloadReport {
  doctor_id: number;
  doctor_name: string;
  specialty_name: string;
  is_active: boolean;
  total_appointments: number;
  workload_appointments: number;
  completed_appointments: number;
  cancelled_appointments: number;
  no_show_appointments: number;
}

export interface SpecialtyDemandReport {
  specialty_id: number;
  specialty_name: string;
  active_doctors: number;
  total_appointments: number;
  demand_appointments: number;
  completed_appointments: number;
}

export interface PatientRegistrationReport {
  registration_date: string;
  registered_patients: number;
}

export interface AnalyticsReportMap {
  overview: AnalyticsOverview;
  daily: DailyAppointmentReport[];
  monthly: MonthlyAppointmentReport[];
  'status-summary': AppointmentStatusReport[];
  'doctor-workload': DoctorWorkloadReport[];
  'specialty-demand': SpecialtyDemandReport[];
  'patient-registration': PatientRegistrationReport[];
}
