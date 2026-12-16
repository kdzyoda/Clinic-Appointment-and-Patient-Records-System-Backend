import type { Role } from '~/types/clinic'

export interface NavItem { label: string; path: string; icon: string }

const checkpoint: NavItem = { label: 'Overview', path: '/integration-checkpoint', icon: 'dashboard' }
const appointments: NavItem = { label: 'Appointments', path: '/appointments', icon: 'appointments' }
const patients: NavItem = { label: 'Patients', path: '/patients', icon: 'patients' }
const specialties: NavItem = { label: 'Specialties', path: '/specialties', icon: 'specialties' }
const doctors: NavItem = { label: 'Doctors', path: '/doctors', icon: 'doctors' }
const schedules: NavItem = { label: 'Schedules', path: '/schedules', icon: 'schedules' }

/**
 * Navigation matrix strictly aligned with NestJS backend @Roles() policies:
 * - Admin: catalog & directory (analytics/audit in Phase 3)
 * - Receptionist: patients, appointments, catalog & directory
 * - Doctor: appointments, catalog & directory (clinical/prescriptions in Phase 3)
 * Synthetic prototype routes (/, /staff, /records, /audits) remain locked.
 */
export const NAV: Record<Role, NavItem[]> = {
  Admin: [checkpoint, specialties, doctors, schedules],
  Receptionist: [checkpoint, appointments, patients, doctors, schedules, specialties],
  Doctor: [checkpoint, appointments, doctors, schedules, specialties]
}

export function canAccess(role: Role, path: string): boolean {
  return NAV[role].some((n) => n.path === path)
}
