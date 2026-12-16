// Fictional prototype records. Never populate with real patient data.
import type {
  Appointment, AuditEntry, Doctor, MedicalRecord, Patient, Specialty, StaffAccount
} from '~/types/clinic'
import { addDays, addOpenDays, clinicToday, initialsOf } from '~/utils/schedule'

/** Clinic-wide synthetic baselines shown on dashboard metric cards. */
export const BASELINE = { appointments: 19, patients: 180, doctorsOnDuty: 12, audits: 43 }

export function createSeed() {
  const t = clinicToday()
  const sixDays = [1, 2, 3, 4, 5, 6] // closed on Sundays

  const mk = (
    id: string, name: string, specialty: string, shiftStart: string, shiftEnd: string,
    leave: string[], tone: Doctor['tone']
  ): Doctor => ({
    id, name, initials: initialsOf(name), specialty, shiftStart, shiftEnd,
    workDays: sixDays, leaveDates: leave, tone
  })

  const doctors: Doctor[] = [
    mk('D1', 'Dr. Charriel Ayuban', 'General Medicine', '8:00 AM', '4:00 PM', [addOpenDays(t, 2)], 'sage'),
    mk('D2', 'Dr. Ashley Buba', 'Pediatrics', '9:00 AM', '5:00 PM', [addOpenDays(t, 1), addOpenDays(t, 4)], 'coral'),
    mk('D3', 'Dr. Hazel Bojawe', 'Obstetrics & Gynecology', '10:00 AM', '6:00 PM', [addOpenDays(t, 3)], 'gold'),
    mk('D4', 'Dr. Juliana Clado', 'Cardiology', '1:00 PM', '7:00 PM', [addOpenDays(t, 2)], 'sky'),
    mk('D5', 'Dr. Jasmin Dagani', 'Dermatology', '9:00 AM', '5:00 PM', [addOpenDays(t, 5)], 'lav')
  ]

  const patients: Patient[] = [
    { id: 'P001', name: 'Maria Santos', age: 28, gender: 'Female', phone: '0912 345 6789', lastVisit: t, recordStatus: 'Up to date' },
    { id: 'P002', name: 'James Lim', age: 34, gender: 'Male', phone: '0917 886 2211', lastVisit: addDays(t, -3), recordStatus: 'Follow-up due' },
    { id: 'P003', name: 'Ana Garcia', age: 42, gender: 'Female', phone: '0927 771 4432', lastVisit: addDays(t, -7), recordStatus: 'Up to date' },
    { id: 'P004', name: 'Paolo Dela Cruz', age: 26, gender: 'Male', phone: '0998 604 6417', lastVisit: addDays(t, -21), recordStatus: 'Follow-up due' },
    { id: 'P005', name: 'Elle Reyes', age: 31, gender: 'Female', phone: '0935 222 3346', lastVisit: addDays(t, -27), recordStatus: 'Up to date' },
    { id: 'P006', name: 'Ramon Diaz', age: 45, gender: 'Male', phone: '0906 118 5520', lastVisit: null, recordStatus: 'Up to date' }
  ]

  const ap = (
    n: number, pid: string, did: string, date: string, time: string,
    status: Appointment['status'], purpose = 'Consultation'
  ): Appointment => {
    const p = patients.find((x) => x.id === pid)!
    const d = doctors.find((x) => x.id === did)!
    return { id: `A${n}`, patientId: pid, patientName: p.name, doctorId: did, specialty: d.specialty, date, time, status, purpose }
  }

  const appointments: Appointment[] = [
    ap(1, 'P001', 'D1', t, '9:00 AM', 'Confirmed'),
    ap(2, 'P002', 'D2', t, '10:30 AM', 'Pending'),
    ap(3, 'P003', 'D3', t, '1:00 PM', 'Confirmed'),
    ap(4, 'P004', 'D4', t, '2:30 PM', 'Cancelled'),
    ap(5, 'P005', 'D5', t, '4:00 PM', 'Completed'),
    ap(6, 'P003', 'D1', addOpenDays(t, 1), '9:00 AM', 'Confirmed', 'Follow-up check-up'),
    ap(7, 'P001', 'D3', addOpenDays(t, 1), '10:00 AM', 'Pending'),
    ap(8, 'P002', 'D5', addOpenDays(t, 3), '11:30 AM', 'Confirmed')
  ]

  const staff: StaffAccount[] = [
    { id: 'ST-001', name: 'Merilyn', email: 'merilyn@cliniq.ph', role: 'Admin', status: 'Active' },
    { id: 'ST-002', name: 'Jose', email: 'jose@cliniq.ph', role: 'Receptionist', status: 'Active' },
    { id: 'ST-003', name: 'Dr. Charriel Ayuban', email: 'ayuban@cliniq.ph', role: 'Doctor', status: 'Active' },
    { id: 'ST-004', name: 'Dr. Ashley Buba', email: 'buba@cliniq.ph', role: 'Doctor', status: 'Active' }
  ]

  const specialties: Specialty[] = [
    { id: 'S1', name: 'General Medicine', doctorCount: 4 },
    { id: 'S2', name: 'Pediatrics', doctorCount: 3 },
    { id: 'S3', name: 'Obstetrics & Gynecology', doctorCount: 2 },
    { id: 'S4', name: 'Cardiology', doctorCount: 2 },
    { id: 'S5', name: 'Dermatology', doctorCount: 1 }
  ]

  const audits: AuditEntry[] = [
    { id: 'L1', time: '10:42 AM', actor: 'Merilyn', action: 'Updated appointment status', record: 'James Lim · P002' },
    { id: 'L2', time: '10:18 AM', actor: 'Dr. Charriel Ayuban', action: 'Viewed patient record', record: 'Maria Santos · P001' },
    { id: 'L3', time: '9:56 AM', actor: 'Jose', action: 'Registered new patient', record: 'Ramon Diaz · P006' },
    { id: 'L4', time: '9:30 AM', actor: 'Dr. Hazel Bojawe', action: 'Saved clinical notes', record: 'Ana Garcia · P003' },
    { id: 'L5', time: '8:41 AM', actor: 'Merilyn', action: 'Created appointment', record: 'Elle Reyes · P005' }
  ]

  const rx = (id: string, medication: string, dosage: string, instructions: string, doctorName: string) => ({
    id, medication, dosage, instructions, doctorName, at: 'Recorded earlier', active: true
  })
  const empty = (): MedicalRecord => ({ history: [], notes: [], prescriptions: [] })
  const records: Record<string, MedicalRecord> = {
    P001: {
      history: [
        { label: 'Hypertension', detail: 'Diagnosed Mar 5, 2021' },
        { label: 'Allergy: Penicillin', detail: 'Recorded Apr 2, 2022' },
        { label: 'Appendectomy', detail: 'Jul 8, 2019' }
      ],
      notes: [],
      prescriptions: [
        rx('R1', 'Amlodipine', '5 mg', 'Once daily after breakfast', 'Dr. Charriel Ayuban'),
        rx('R2', 'Losartan', '50 mg', 'Once daily at night', 'Dr. Charriel Ayuban')
      ]
    },
    P002: { ...empty(), history: [{ label: 'Seasonal allergic rhinitis', detail: 'Diagnosed Jun 12, 2023' }], prescriptions: [rx('R3', 'Cetirizine', '10 mg', 'Once daily when symptomatic', 'Dr. Ashley Buba')] },
    P003: { ...empty(), history: [{ label: 'Iron-deficiency anemia', detail: 'Diagnosed Jan 20, 2024' }], prescriptions: [rx('R4', 'Folic acid', '5 mg', 'Once daily', 'Dr. Hazel Bojawe'), rx('R5', 'Ferrous sulfate', '65 mg', 'Once daily with vitamin C', 'Dr. Hazel Bojawe')] },
    P004: { ...empty(), history: [{ label: 'High cholesterol', detail: 'Diagnosed Aug 9, 2022' }], prescriptions: [rx('R6', 'Atorvastatin', '20 mg', 'Once daily at night', 'Dr. Juliana Clado')] },
    P005: { ...empty(), history: [{ label: 'Acne vulgaris', detail: 'Diagnosed Feb 3, 2025' }], prescriptions: [rx('R7', 'Tretinoin cream', '0.025%', 'Apply thin layer at night', 'Dr. Jasmin Dagani')] },
    P006: empty()
  }

  return { doctors, patients, appointments, staff, specialties, audits, records }
}
