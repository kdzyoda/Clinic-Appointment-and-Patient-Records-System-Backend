// Shared TypeScript interfaces for CliniQ
export type Role = 'Admin' | 'Receptionist' | 'Doctor'
export type BackendRole = 'admin' | 'receptionist' | 'doctor'

export interface AuthenticatedUser {
  userId: number
  email: string
  firstName: string
  lastName: string
  role: BackendRole
}

export interface LoginResponse {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
  user: AuthenticatedUser
}

// ---------- Backend Phase 2 Clinic DTOs & Records ----------
export interface BackendSpecialty {
  specialty_id: number
  name: string
  description: string | null
}

export interface BackendAppointmentStatus {
  status_id: number
  code: string
  name: string
  description: string | null
}

export interface BackendDoctor {
  doctor_id: number
  specialty_id: number
  first_name: string
  last_name: string
  specialty_name: string
}

export interface BackendDoctorSchedule {
  schedule_id: number
  doctor_id: number
  day_of_week: number
  start_time: string
  end_time: string
  is_available: boolean
}

export interface BackendPatient {
  patient_id: number
  patient_number: string
  first_name: string
  last_name: string
  date_of_birth: string
  gender: string
}

export interface BackendPatientDetail extends BackendPatient {
  phone: string | null
  address: string | null
}

export interface CreatePatientPayload {
  firstName: string
  lastName: string
  dateOfBirth: string
  gender: string
  phone?: string | null
  address?: string | null
}

export type UpdatePatientPayload = Partial<CreatePatientPayload>

export interface BackendAppointment {
  appointment_id: number
  patient_id: number
  patient_number: string
  patient_first_name: string
  patient_last_name: string
  doctor_id: number
  doctor_first_name: string
  doctor_last_name: string
  scheduled_at: string
  status_id: number
  status_code: string
  status_name: string
}

export interface CreateAppointmentPayload {
  patientId: number
  doctorId: number
  scheduledAt: string
  reason?: string | null
}

export type LifecycleAction = 'check-in' | 'cancel' | 'start' | 'no-show' | 'complete'

// ---------- Phase 3: Clinical, Documents, Analytics, Audit ----------
export interface BackendMedicalRecord {
  medical_record_id: number
  appointment_id: number
  author_doctor_id: number
  diagnosis: string | null
  treatment: string | null
  notes: string | null
  known_allergies?: string | null
  prescription_notes?: string | null
  finalized_at: string | null
  created_at: string
  updated_at: string
}

export interface MedicalRecordPayload {
  diagnosis?: string | null
  treatment?: string | null
  notes?: string | null
  knownAllergies?: string | null
  prescriptionNotes?: string | null
}

export interface BackendPrescription {
  prescription_id: number
  medical_record_id: number
  medication_name: string
  dosage: string
  frequency: string
  duration: string
  instructions: string | null
  quantity?: string | null
  created_at: string
  updated_at: string
}

export interface CreatePrescriptionPayload {
  medicationName: string
  dosage: string
  frequency: string
  duration: string
  instructions?: string | null
  quantity?: string | null
}

export type UpdatePrescriptionPayload = Partial<CreatePrescriptionPayload>

export interface AnalyticsOverview {
  totalAppointments: number
  registeredPatients: number
  activeDoctors: number
  completedAppointments: number
}

export interface AppointmentStatusReport {
  status_id: number
  status_code: string
  status_name: string
  total_appointments: number
}

export interface DoctorWorkloadReport {
  doctor_id: number
  doctor_name: string
  specialty_name: string
  is_active: boolean
  total_appointments: number
  workload_appointments: number
  completed_appointments: number
  cancelled_appointments: number
  no_show_appointments: number
}

export interface SpecialtyDemandReport {
  specialty_id: number
  specialty_name: string
  active_doctors: number
  total_appointments: number
  demand_appointments: number
  completed_appointments: number
}

export interface DailyAppointmentReport {
  appointment_date: string
  total_appointments: number
  scheduled: number
  checked_in: number
  in_progress: number
  completed: number
  cancelled: number
  no_show: number
}

export interface MonthlyAppointmentReport {
  appointment_month: string
  total_appointments: number
  scheduled: number
  checked_in: number
  in_progress: number
  completed: number
  cancelled: number
  no_show: number
}

export interface PatientRegistrationReport {
  registration_date: string
  registered_patients: number
}
export type AppointmentStatus = 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled'
export type SlotState = 'available' | 'booked' | 'no-office'
export type DateStatus = 'available' | 'full' | 'no-office' | 'past'
export type Gender = 'Female' | 'Male' | 'Other'
export type AccountStatus = 'Active' | 'Suspended'
export type Tone = 'sage' | 'coral' | 'gold' | 'sky' | 'lav'

export interface Doctor {
  id: string
  name: string
  initials: string
  specialty: string
  shiftStart: string // e.g. "8:00 AM"
  shiftEnd: string
  workDays: number[] // 0 = Sunday … 6 = Saturday
  leaveDates: string[] // ISO dates with no office
  tone: Tone
}

export interface Patient {
  id: string
  name: string
  age: number
  gender: Gender
  phone: string
  lastVisit: string | null
  recordStatus: 'Up to date' | 'Follow-up due'
  photo?: string | null // square JPEG data URL (optional)
}

export interface Appointment {
  id: string
  patientId: string
  patientName: string
  doctorId: string
  specialty: string
  date: string // ISO yyyy-mm-dd
  time: string // "9:00 AM"
  status: AppointmentStatus
  purpose: string
}

export interface StaffAccount {
  id: string
  name: string
  email: string
  role: Role
  status: AccountStatus
}

export interface Specialty {
  id: string
  name: string
  doctorCount: number
}

export interface AuditEntry {
  id: string
  time: string
  actor: string
  action: string
  record: string
}

export interface ClinicalNote { id: string; doctorName: string; at: string; text: string }
export interface Prescription {
  id: string
  medication: string
  dosage: string
  instructions: string
  doctorName: string
  at: string
  active: boolean
}
export interface HistoryItem { label: string; detail: string }
export interface MedicalRecord {
  history: HistoryItem[]
  notes: ClinicalNote[]
  prescriptions: Prescription[]
}

export interface Toast { id: string; type: 'success' | 'error' | 'info'; message: string }
export interface BookingPreset { doctorId?: string; date?: string; time?: string }
export interface NewAppointment {
  patientId: string
  doctorId: string
  specialty: string
  date: string
  time: string
  purpose?: string
  status?: AppointmentStatus
}
export interface PatientForm { name: string; age: string | number; gender: Gender | ''; phone: string; photo: string | null; consent: boolean }
export interface StaffForm { name: string; email: string; role: Role; status: AccountStatus }
export interface Result { ok: boolean; message: string }

/** One cell of the month calendar (used by the booking and appointments calendars). */
export interface CellInfo {
  status: 'available' | 'full' | 'closed' | 'past' | 'busy' | 'none'
  label: string
  count?: number
}
