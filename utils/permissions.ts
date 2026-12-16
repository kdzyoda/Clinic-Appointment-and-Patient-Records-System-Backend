import type { Role } from '~/types/clinic'

export interface NavItem { label: string; path: string; icon: string }

const overview: NavItem = { label: 'Overview', path: '/integration-checkpoint', icon: 'dashboard' }
const appointments: NavItem = { label: 'Appointments', path: '/appointments', icon: 'appointments' }
const patients: NavItem = { label: 'Patients', path: '/patients', icon: 'patients' }
const records: NavItem = { label: 'Medical Records', path: '/records', icon: 'records' }
const specialties: NavItem = { label: 'Specialties', path: '/specialties', icon: 'specialties' }
const doctors: NavItem = { label: 'Doctors', path: '/doctors', icon: 'doctors' }
const schedules: NavItem = { label: 'Schedules', path: '/schedules', icon: 'schedules' }
const audits: NavItem = { label: 'Audit Logs', path: '/audits', icon: 'audits' }

/**
 * Final navigation matrix strictly aligned with NestJS backend @Roles() policies:
 * - Admin: analytics overview, audit logs, catalog & directory (no staff CRUD, no patient/appointment CRUD)
 * - Receptionist: patients, appointments, catalog & directory
 * - Doctor: appointments, medical records & prescriptions/PDFs, catalog & directory
 * Prototype routes (/ and /staff) remain locked.
 */
export const NAV: Record<Role, NavItem[]> = {
  Admin: [overview, audits, specialties, doctors, schedules],
  Receptionist: [overview, appointments, patients, doctors, schedules, specialties],
  Doctor: [overview, appointments, records, doctors, schedules, specialties]
}

export function canAccess(role: Role, path: string): boolean {
  return NAV[role].some((n) => n.path === path)
}
