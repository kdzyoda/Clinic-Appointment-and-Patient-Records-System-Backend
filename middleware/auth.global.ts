import { useClinicStore } from '~/stores/clinic'
import { canAccess } from '~/utils/permissions'

// Authorization UX: redirects guests to /login and enforces the Phase 1
// integration checkpoint so synthetic prototype data is never exposed.
// NOTE: Actual authorization is enforced by NestJS guards on every API call.
export default defineNuxtRouteMiddleware((to) => {
  const clinic = useClinicStore()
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
