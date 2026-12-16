// Backend-first REST API client with tab-scoped 15-minute JWT session handling.
// Uses sessionStorage (cleared on tab close/logout/expiry, never localStorage).
import type {
  AnalyticsOverview, AppointmentStatusReport, AuthenticatedUser, BackendAppointment, BackendAppointmentStatus,
  BackendDoctor, BackendDoctorSchedule, BackendMedicalRecord, BackendPatient, BackendPatientDetail,
  BackendPrescription, BackendSpecialty, CreateAppointmentPayload, CreatePatientPayload, CreatePrescriptionPayload,
  DailyAppointmentReport, DoctorWorkloadReport, LifecycleAction, LoginResponse, MedicalRecordPayload,
  MonthlyAppointmentReport, PatientRegistrationReport, SpecialtyDemandReport, UpdatePatientPayload, UpdatePrescriptionPayload
} from '~/types/clinic'

const SESSION_KEY = 'cliniq_session_v1'
let accessToken: string | null = null
let tokenExpiresAt: number | null = null
let unauthorizedHandler: (() => void) | null = null

function loadFromSessionStorage(): void {
  if (accessToken || typeof window === 'undefined') return
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as { token?: unknown; expiresAt?: unknown }
    if (typeof parsed.token === 'string' && typeof parsed.expiresAt === 'number' && Date.now() < parsed.expiresAt) {
      accessToken = parsed.token
      tokenExpiresAt = parsed.expiresAt
    } else {
      window.sessionStorage.removeItem(SESSION_KEY)
    }
  } catch {
    window.sessionStorage.removeItem(SESSION_KEY)
  }
}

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
  if (typeof window !== 'undefined') {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token, expiresAt: tokenExpiresAt }))
  }
}

export function clearSessionToken(): void {
  accessToken = null
  tokenExpiresAt = null
  if (typeof window !== 'undefined') {
    window.sessionStorage.removeItem(SESSION_KEY)
  }
}

export function hasActiveSession(): boolean {
  loadFromSessionStorage()
  if (!accessToken) return false
  if (tokenExpiresAt !== null && Date.now() >= tokenExpiresAt) {
    clearSessionToken()
    return false
  }
  return true
}

export function getTokenExpiresAt(): number | null {
  loadFromSessionStorage()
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
    async function requestBlob(url: string): Promise<Blob> {
    if (!hasActiveSession()) {
      unauthorizedHandler?.()
      throw new ApiError(401, 'Your session has expired. Please sign in again.')
    }
    try {
      return await $fetch<Blob>(url, {
        baseURL,
        method: 'GET',
        responseType: 'blob',
        headers: {
          Accept: 'application/pdf',
          Authorization: `Bearer ${accessToken}`
        }
      })
    } catch (err) {
      const { status, message } = extractErrorMessage(err)
      if (status === 401) {
        clearSessionToken()
        unauthorizedHandler?.()
      }
      throw new ApiError(status, message)
    }
  }

  return { status, message: typeof raw === 'string' ? raw : 'Invalid credentials or expired session.' }
  }
  if (status === 403) {
    async function requestBlob(url: string): Promise<Blob> {
    if (!hasActiveSession()) {
      unauthorizedHandler?.()
      throw new ApiError(401, 'Your session has expired. Please sign in again.')
    }
    try {
      return await $fetch<Blob>(url, {
        baseURL,
        method: 'GET',
        responseType: 'blob',
        headers: {
          Accept: 'application/pdf',
          Authorization: `Bearer ${accessToken}`
        }
      })
    } catch (err) {
      const { status, message } = extractErrorMessage(err)
      if (status === 401) {
        clearSessionToken()
        unauthorizedHandler?.()
      }
      throw new ApiError(status, message)
    }
  }

  return { status, message: 'You do not have permission to perform this action.' }
  }
  if (status === 404) {
    async function requestBlob(url: string): Promise<Blob> {
    if (!hasActiveSession()) {
      unauthorizedHandler?.()
      throw new ApiError(401, 'Your session has expired. Please sign in again.')
    }
    try {
      return await $fetch<Blob>(url, {
        baseURL,
        method: 'GET',
        responseType: 'blob',
        headers: {
          Accept: 'application/pdf',
          Authorization: `Bearer ${accessToken}`
        }
      })
    } catch (err) {
      const { status, message } = extractErrorMessage(err)
      if (status === 401) {
        clearSessionToken()
        unauthorizedHandler?.()
      }
      throw new ApiError(status, message)
    }
  }

  return { status, message: 'The requested resource was not found.' }
  }
  if (status === 409) {
    async function requestBlob(url: string): Promise<Blob> {
    if (!hasActiveSession()) {
      unauthorizedHandler?.()
      throw new ApiError(401, 'Your session has expired. Please sign in again.')
    }
    try {
      return await $fetch<Blob>(url, {
        baseURL,
        method: 'GET',
        responseType: 'blob',
        headers: {
          Accept: 'application/pdf',
          Authorization: `Bearer ${accessToken}`
        }
      })
    } catch (err) {
      const { status, message } = extractErrorMessage(err)
      if (status === 401) {
        clearSessionToken()
        unauthorizedHandler?.()
      }
      throw new ApiError(status, message)
    }
  }

  return { status, message: typeof raw === 'string' ? raw : 'This action conflicts with existing clinic records.' }
  }
  if (status === 429) {
    async function requestBlob(url: string): Promise<Blob> {
    if (!hasActiveSession()) {
      unauthorizedHandler?.()
      throw new ApiError(401, 'Your session has expired. Please sign in again.')
    }
    try {
      return await $fetch<Blob>(url, {
        baseURL,
        method: 'GET',
        responseType: 'blob',
        headers: {
          Accept: 'application/pdf',
          Authorization: `Bearer ${accessToken}`
        }
      })
    } catch (err) {
      const { status, message } = extractErrorMessage(err)
      if (status === 401) {
        clearSessionToken()
        unauthorizedHandler?.()
      }
      throw new ApiError(status, message)
    }
  }

  return { status, message: 'Too many requests. Please wait a minute and try again.' }
  }
  if (status === 400 || status === 422) {
    if (Array.isArray(raw)) return { status, message: raw.join('; ') }
    if (typeof raw === 'string') return { status, message: raw }
    async function requestBlob(url: string): Promise<Blob> {
    if (!hasActiveSession()) {
      unauthorizedHandler?.()
      throw new ApiError(401, 'Your session has expired. Please sign in again.')
    }
    try {
      return await $fetch<Blob>(url, {
        baseURL,
        method: 'GET',
        responseType: 'blob',
        headers: {
          Accept: 'application/pdf',
          Authorization: `Bearer ${accessToken}`
        }
      })
    } catch (err) {
      const { status, message } = extractErrorMessage(err)
      if (status === 401) {
        clearSessionToken()
        unauthorizedHandler?.()
      }
      throw new ApiError(status, message)
    }
  }

  return { status, message: 'Please check your input and try again.' }
  }
  if (status >= 500) {
    async function requestBlob(url: string): Promise<Blob> {
    if (!hasActiveSession()) {
      unauthorizedHandler?.()
      throw new ApiError(401, 'Your session has expired. Please sign in again.')
    }
    try {
      return await $fetch<Blob>(url, {
        baseURL,
        method: 'GET',
        responseType: 'blob',
        headers: {
          Accept: 'application/pdf',
          Authorization: `Bearer ${accessToken}`
        }
      })
    } catch (err) {
      const { status, message } = extractErrorMessage(err)
      if (status === 401) {
        clearSessionToken()
        unauthorizedHandler?.()
      }
      throw new ApiError(status, message)
    }
  }

  return { status, message: 'A server error occurred. Please try again later.' }
  }
  async function requestBlob(url: string): Promise<Blob> {
    if (!hasActiveSession()) {
      unauthorizedHandler?.()
      throw new ApiError(401, 'Your session has expired. Please sign in again.')
    }
    try {
      return await $fetch<Blob>(url, {
        baseURL,
        method: 'GET',
        responseType: 'blob',
        headers: {
          Accept: 'application/pdf',
          Authorization: `Bearer ${accessToken}`
        }
      })
    } catch (err) {
      const { status, message } = extractErrorMessage(err)
      if (status === 401) {
        clearSessionToken()
        unauthorizedHandler?.()
      }
      throw new ApiError(status, message)
    }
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

  async function requestBlob(url: string): Promise<Blob> {
    if (!hasActiveSession()) {
      unauthorizedHandler?.()
      throw new ApiError(401, 'Your session has expired. Please sign in again.')
    }
    try {
      return await $fetch<Blob>(url, {
        baseURL,
        method: 'GET',
        responseType: 'blob',
        headers: {
          Accept: 'application/pdf',
          Authorization: `Bearer ${accessToken}`
        }
      })
    } catch (err) {
      const { status, message } = extractErrorMessage(err)
      if (status === 401) {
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
        request<{ data: BackendPatient[]; limit: number; offset: number; count: number }>('/clinic/patients', {
          query: { limit, offset }
        }),
      getPatient: (patientId: number) =>
        request<BackendPatientDetail>(`/clinic/patients/${patientId}`),
      createPatient: (payload: CreatePatientPayload) =>
        request<{ patientId: number }>('/clinic/patients', { method: 'POST', body: payload }),
      updatePatient: (patientId: number, payload: UpdatePatientPayload) =>
        request<BackendPatientDetail>(`/clinic/patients/${patientId}`, { method: 'PATCH', body: payload }),
      appointments: (limit = 50, offset = 0) =>
        request<{ data: BackendAppointment[]; limit: number; offset: number; count: number }>('/clinic/appointments', {
          query: { limit, offset }
        }),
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
    },
    clinical: {
      getMedicalRecord: (appointmentId: number) =>
        request<BackendMedicalRecord>(`/clinical/appointments/${appointmentId}/medical-record`),
      createMedicalRecord: (appointmentId: number, payload: MedicalRecordPayload) =>
        request<{ medicalRecordId: number; appointmentId: number; status: string }>(
          `/clinical/appointments/${appointmentId}/medical-record`,
          { method: 'POST', body: payload }
        ),
      updateMedicalRecord: (recordId: number, payload: MedicalRecordPayload) =>
        request<{ medicalRecordId: number; status: string; updated: boolean }>(
          `/clinical/medical-records/${recordId}`,
          { method: 'PATCH', body: payload }
        ),
      finalizeMedicalRecord: (recordId: number) =>
        request<{ medicalRecordId: number; finalizedAt: string; status: string }>(
          `/clinical/medical-records/${recordId}/finalize`,
          { method: 'PATCH' }
        ),
      listPrescriptions: (recordId: number) =>
        request<{ data: BackendPrescription[]; count: number }>(`/clinical/medical-records/${recordId}/prescriptions`),
      createPrescription: (recordId: number, payload: CreatePrescriptionPayload) =>
        request<{ prescriptionId: number; medicalRecordId: number }>(
          `/clinical/medical-records/${recordId}/prescriptions`,
          { method: 'POST', body: payload }
        ),
      updatePrescription: (prescriptionId: number, payload: UpdatePrescriptionPayload) =>
        request<{ prescriptionId: number; updated: boolean }>(
          `/clinical/prescriptions/${prescriptionId}`,
          { method: 'PATCH', body: payload }
        ),
      deletePrescription: (prescriptionId: number) =>
        request<{ prescriptionId: number; deleted: boolean }>(
          `/clinical/prescriptions/${prescriptionId}`,
          { method: 'DELETE' }
        )
    },
    documents: {
      prescriptionPreview: (recordId: number) =>
        requestBlob(`/documents/medical-records/${recordId}/prescription-preview`),
      signedPrescription: (documentId: string) =>
        requestBlob(`/documents/prescriptions/${encodeURIComponent(documentId)}/download`)
    },
    analytics: {
      overview: () => request<AnalyticsOverview>('/analytics/overview'),
      daily: (from: string, to: string) =>
        request<DailyAppointmentReport[]>('/analytics/appointments/daily', { query: { from, to } }),
      monthly: (from: string, to: string) =>
        request<MonthlyAppointmentReport[]>('/analytics/appointments/monthly', { query: { from, to } }),
      statusSummary: () => request<AppointmentStatusReport[]>('/analytics/appointments/status-summary'),
      doctorsWorkload: () => request<DoctorWorkloadReport[]>('/analytics/doctors/workload'),
      specialtiesDemand: () => request<SpecialtyDemandReport[]>('/analytics/specialties/demand'),
      patientRegistrationTrends: (from: string, to: string) =>
        request<PatientRegistrationReport[]>('/analytics/patients/registration-trends', { query: { from, to } })
    },
    audit: {
      events: (limit = 50, offset = 0) =>
        request<unknown[]>('/audit/events', { query: { limit: String(limit), offset: String(offset) } }),
      appointmentHistory: (appointmentId: number) =>
        request<unknown>(`/audit/appointments/${appointmentId}/history`),
      securityEvents: (from: string, to: string) =>
        request<unknown[]>('/analytics/security-events', { query: { from, to } })
    }
  }
}
