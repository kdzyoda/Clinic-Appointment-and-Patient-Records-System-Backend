import { hasActiveSession } from '~/services/clinic-api'
import { useClinicStore } from '~/stores/clinic'
import { canAccess } from '~/utils/permissions'

// Authorization UX: validates the 15-minute JWT session via GET /auth/me on reload
// and keeps each role inside its backend-aligned route matrix.
// NOTE: Actual authorization is enforced by NestJS guards on every API call.
export default defineNuxtRouteMiddleware(async (to) => {
  const clinic = useClinicStore()

  if (!clinic.isAuthenticated && hasActiveSession()) {
    await clinic.restoreSession()
  }

  if (to.path === '/login') {
    return clinic.isAuthenticated ? navigateTo('/integration-checkpoint') : undefined
  }
  if (!clinic.isAuthenticated || !clinic.role) {
    return navigateTo('/login')
  }
  if (!canAccess(clinic.role, to.path)) {
    return navigateTo('/integration-checkpoint')
  }
})
