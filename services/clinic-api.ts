// Backend-first REST API client with private in-memory JWT storage.
// Tokens are never persisted to localStorage/sessionStorage or logged.
import type {
  AuthenticatedUser, BackendAppointment, BackendAppointmentStatus, BackendDoctor, BackendDoctorSchedule,
  BackendPatient, BackendPatientDetail, BackendSpecialty, CreateAppointmentPayload, CreatePatientPayload,
  LifecycleAction, LoginResponse, UpdatePatientPayload
} from '~/types/clinic'

let accessToken: string | null = null
let tokenExpiresAt: number | null = null
let unauthorizedHandler: (() => void) | null = null

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function setSessionToken(token: string, expiresInSeconds: number): void {
  accessToken = token
  tokenExpiresAt = Date.now() + expiresInSeconds * 1000
}

export function clearSessionToken(): void {
  accessToken = null
  tokenExpiresAt = null
}

export function hasActiveSession(): boolean {
  if (!accessToken) return false
  if (tokenExpiresAt !== null && Date.now() >= tokenExpiresAt) {
    clearSessionToken()
    return false
  }
  return true
}

export function getTokenExpiresAt(): number | null {
  return tokenExpiresAt
}

export function registerUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler
}

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE'
type Query = Record<string, string | number | undefined>

function extractErrorMessage(err: unknown): { status: number; message: string } {
  const fetchErr = err as { statusCode?: number; status?: number; data?: { message?: string | string[] }; message?: string }
  const status = fetchErr?.statusCode ?? fetchErr?.status ?? 0
  const raw = fetchErr?.data?.message

  if (status === 401) {
    return { status, message: typeof raw === 'string' ? raw : 'Invalid credentials or expired session.' }
  }
  if (status === 403) {
    return { status, message: 'You do not have permission to perform this action.' }
  }
  if (status === 404) {
    return { status, message: 'The requested resource was not found.' }
  }
  if (status === 409) {
    return { status, message: typeof raw === 'string' ? raw : 'This action conflicts with existing clinic records.' }
  }
  if (status === 429) {
    return { status, message: 'Too many requests. Please wait a minute and try again.' }
  }
  if (status === 400 || status === 422) {
    if (Array.isArray(raw)) return { status, message: raw.join('; ') }
    if (typeof raw === 'string') return { status, message: raw }
    return { status, message: 'Please check your input and try again.' }
  }
  if (status >= 500) {
    return { status, message: 'A server error occurred. Please try again later.' }
  }
  return { status, message: 'Unable to reach the backend server. Check your connection and API configuration.' }
}

export function useClinicApi() {
  const baseURL = (useRuntimeConfig().public.apiBase as string).replace(/\/+$/, '')

  async function request<T>(
    url: string,
    opts: { method?: HttpMethod; body?: object; query?: Query; auth?: boolean } = {}
  ): Promise<T> {
    const { auth = true, ...fetchOpts } = opts
    const headers: Record<string, string> = {
      Accept: 'application/json'
    }

    if (auth) {
      if (!hasActiveSession()) {
        unauthorizedHandler?.()
        throw new ApiError(401, 'Your session has expired. Please sign in again.')
      }
      headers.Authorization = `Bearer ${accessToken}`
    }

    try {
      return await $fetch<T>(url, {
        baseURL,
        ...fetchOpts,
        headers
      })
    } catch (err) {
      const { status, message } = extractErrorMessage(err)
      if (status === 401 && auth) {
        clearSessionToken()
        unauthorizedHandler?.()
      }
      throw new ApiError(status, message)
    }
  }

  return {
    auth: {
      login: (email: string, password: string) =>
        request<LoginResponse>('/auth/login', {
          method: 'POST',
          body: { email, password },
          auth: false
        }),
      me: () => request<AuthenticatedUser>('/auth/me')
    },
    clinic: {
      specialties: () => request<BackendSpecialty[]>('/clinic/specialties'),
      appointmentStatuses: () => request<BackendAppointmentStatus[]>('/clinic/appointment-statuses'),
      doctors: () => request<BackendDoctor[]>('/clinic/doctors'),
      doctorSchedules: (doctorId: number) => request<BackendDoctorSchedule[]>(`/clinic/doctors/${doctorId}/schedules`),
      patients: (limit = 50, offset = 0) =>
        request<BackendPatient[]>('/clinic/patients', { query: { limit, offset } }),
      getPatient: (patientId: number) =>
        request<BackendPatientDetail>(`/clinic/patients/${patientId}`),
      createPatient: (payload: CreatePatientPayload) =>
        request<{ patientId: number }>('/clinic/patients', { method: 'POST', body: payload }),
      updatePatient: (patientId: number, payload: UpdatePatientPayload) =>
        request<BackendPatientDetail>(`/clinic/patients/${patientId}`, { method: 'PATCH', body: payload }),
      appointments: (limit = 50, offset = 0) =>
        request<BackendAppointment[]>('/clinic/appointments', { query: { limit, offset } }),
      bookAppointment: (payload: CreateAppointmentPayload) =>
        request<{ appointmentId: number; status: string }>('/clinic/appointments', { method: 'POST', body: payload }),
      rescheduleAppointment: (appointmentId: number, scheduledAt: string) =>
        request<{ appointmentId: number; scheduledAt: string; status: string }>(
          `/clinic/appointments/${appointmentId}/reschedule`,
          { method: 'PATCH', body: { scheduledAt } }
        ),
      transitionAppointment: (appointmentId: number, action: LifecycleAction) =>
        request<{ appointmentId: number; statusId: number; status: string }>(
          `/clinic/appointments/${appointmentId}/${action}`,
          { method: 'PATCH' }
        )
    }
  }
}
