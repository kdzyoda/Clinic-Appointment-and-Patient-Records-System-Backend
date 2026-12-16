// Live backend-backed clinic store (Phase 2).
// Never seeds synthetic data; clears all state on logout.
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { ApiError, useClinicApi } from '~/services/clinic-api'
import type {
  BackendAppointment, BackendAppointmentStatus, BackendDoctor, BackendDoctorSchedule,
  BackendPatient, BackendPatientDetail, BackendSpecialty, CreateAppointmentPayload,
  CreatePatientPayload, LifecycleAction, Result, UpdatePatientPayload
} from '~/types/clinic'

export const useLiveClinicStore = defineStore('liveClinic', () => {
  const specialties = ref<BackendSpecialty[]>([])
  const appointmentStatuses = ref<BackendAppointmentStatus[]>([])
  const doctors = ref<BackendDoctor[]>([])
  const schedulesByDoctor = ref<Record<number, BackendDoctorSchedule[]>>({})
  const patients = ref<BackendPatient[]>([])
  const selectedPatient = ref<BackendPatientDetail | null>(null)
  const appointments = ref<BackendAppointment[]>([])
  const loading = ref(false)

  function clearAll() {
    specialties.value = []
    appointmentStatuses.value = []
    doctors.value = []
    schedulesByDoctor.value = {}
    patients.value = []
    selectedPatient.value = null
    appointments.value = []
  }

  async function run<T>(fn: () => Promise<T>): Promise<{ data: T | null; result: Result }> {
    loading.value = true
    try {
      const data = await fn()
      return { data, result: { ok: true, message: 'OK' } }
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Unexpected error communicating with backend.'
      return { data: null, result: { ok: false, message } }
    } finally {
      loading.value = false
    }
  }

  async function fetchSpecialties(): Promise<Result> {
    const { data, result } = await run(() => useClinicApi().clinic.specialties())
    if (data) specialties.value = data
    return result
  }

  async function fetchAppointmentStatuses(): Promise<Result> {
    const { data, result } = await run(() => useClinicApi().clinic.appointmentStatuses())
    if (data) appointmentStatuses.value = data
    return result
  }

  async function fetchDoctors(): Promise<Result> {
    const { data, result } = await run(() => useClinicApi().clinic.doctors())
    if (data) doctors.value = data
    return result
  }

  async function fetchDoctorSchedules(doctorId: number): Promise<Result> {
    const { data, result } = await run(() => useClinicApi().clinic.doctorSchedules(doctorId))
    if (data) schedulesByDoctor.value = { ...schedulesByDoctor.value, [doctorId]: data }
    return result
  }

  async function fetchPatients(limit = 50, offset = 0): Promise<Result> {
    const { data, result } = await run(() => useClinicApi().clinic.patients(limit, offset))
    if (data) patients.value = Array.isArray(data) ? data : data.data
    return result
  }

  async function fetchPatientDetail(patientId: number): Promise<Result> {
    const { data, result } = await run(() => useClinicApi().clinic.getPatient(patientId))
    if (data) selectedPatient.value = data
    return result
  }

  async function createPatient(payload: CreatePatientPayload): Promise<Result> {
    const { result } = await run(() => useClinicApi().clinic.createPatient(payload))
    if (result.ok) await fetchPatients()
    return result
  }

  async function updatePatient(patientId: number, payload: UpdatePatientPayload): Promise<Result> {
    const { data, result } = await run(() => useClinicApi().clinic.updatePatient(patientId, payload))
    if (data) {
      selectedPatient.value = data
      await fetchPatients()
    }
    return result
  }

  async function fetchAppointments(limit = 50, offset = 0): Promise<Result> {
    const { data, result } = await run(() => useClinicApi().clinic.appointments(limit, offset))
    if (data) appointments.value = Array.isArray(data) ? data : data.data
    return result
  }

  async function bookAppointment(payload: CreateAppointmentPayload): Promise<Result> {
    const { result } = await run(() => useClinicApi().clinic.bookAppointment(payload))
    if (result.ok) await fetchAppointments()
    return result
  }

  async function rescheduleAppointment(appointmentId: number, scheduledAt: string): Promise<Result> {
    const { result } = await run(() => useClinicApi().clinic.rescheduleAppointment(appointmentId, scheduledAt))
    if (result.ok) await fetchAppointments()
    return result
  }

  async function transitionAppointment(appointmentId: number, action: LifecycleAction): Promise<Result> {
    const { result } = await run(() => useClinicApi().clinic.transitionAppointment(appointmentId, action))
    if (result.ok) await fetchAppointments()
    return result
  }

  return {
    specialties,
    appointmentStatuses,
    doctors,
    schedulesByDoctor,
    patients,
    selectedPatient,
    appointments,
    loading,
    clearAll,
    fetchSpecialties,
    fetchAppointmentStatuses,
    fetchDoctors,
    fetchDoctorSchedules,
    fetchPatients,
    fetchPatientDetail,
    createPatient,
    updatePatient,
    fetchAppointments,
    bookAppointment,
    rescheduleAppointment,
    transitionAppointment
  }
})
