import type { Role } from '~/types/clinic'

export interface NavItem { label: string; path: string; icon: string }

const checkpoint: NavItem = { label: 'Auth Checkpoint', path: '/integration-checkpoint', icon: 'dashboard' }

/**
 * Navigation matrix aligned with NestJS backend @Roles() policies.
 * During Phase 1, all roles land on /integration-checkpoint so synthetic
 * patient/appointment screens remain locked until wired to real endpoints.
 */
export const NAV: Record<Role, NavItem[]> = {
  Admin: [
    checkpoint
    // Phase 2+: analytics (/), specialties (/specialties), doctors (/doctors), audit logs (/audits)
  ],
  Receptionist: [
    checkpoint
    // Phase 2+: appointments (/appointments), patients (/patients), doctor schedules (/schedules)
  ],
  Doctor: [
    checkpoint
    // Phase 2+: appointments (/appointments), medical records & prescriptions (/records)
  ]
}

export function canAccess(role: Role, path: string): boolean {
  return NAV[role].some((n) => n.path === path)
}
