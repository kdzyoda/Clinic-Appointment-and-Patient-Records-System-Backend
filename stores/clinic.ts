// Pinia: single source of truth for role, selected doctor, entities, booking state and feedback.
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type {
  Appointment, AppointmentStatus, AuditEntry, AuthenticatedUser, BackendRole, BookingPreset, DateStatus, Doctor,
  MedicalRecord, NewAppointment, Patient, PatientForm, Result, Role, SlotState, Specialty, StaffAccount, StaffForm, Toast
} from '~/types/clinic'
import {
  ApiError, clearSessionToken, getTokenExpiresAt, hasActiveSession, registerUnauthorizedHandler,
  setSessionToken, useClinicApi
} from '~/services/clinic-api'
import { createSeed } from '~/data/clinic'
import { useLiveClinicStore } from '~/stores/liveClinic'
import { SLOT_TIMES, clinicToday, fromISO, toMinutes } from '~/utils/schedule'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_RE = /^(09|\+639)\d{9}$/
const ok = (message: string): Result => ({ ok: true, message })
const fail = (message: string): Result => ({ ok: false, message })
const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const nowTime = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const nowStamp = () => new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

const ROLE_MAP: Record<BackendRole, Role> = {
  admin: 'Admin',
  receptionist: 'Receptionist',
  doctor: 'Doctor'
}

export const useClinicStore = defineStore('clinic', () => {
  const seed = createSeed()
  const today = clinicToday()
  let expiryTimer: ReturnType<typeof setTimeout> | null = null

  // ---------- state ----------
  const currentUser = ref<AuthenticatedUser | null>(null)
  const role = ref<Role | null>(null)
  const userEmail = ref('')
  const sessionExpiresAt = ref<number | null>(null)
  const doctors = ref<Doctor[]>(seed.doctors)
  const patients = ref<Patient[]>(seed.patients)
  const appointments = ref<Appointment[]>(seed.appointments)
  const staff = ref<StaffAccount[]>(seed.staff)
  const specialties = ref<Specialty[]>(seed.specialties)
  const audits = ref<AuditEntry[]>(seed.audits)
  const records = ref<Record<string, MedicalRecord>>(seed.records)
  const selectedDoctorId = ref<string>(seed.doctors[0].id)
  const booking = ref<{ open: boolean; preset: BookingPreset | null }>({ open: false, preset: null })
  const toasts = ref<Toast[]>([])

  // ---------- getters ----------
  const selectedDoctor = computed(() => doctors.value.find((d) => d.id === selectedDoctorId.value) ?? doctors.value[0])
  const isAuthenticated = computed(() => Boolean(currentUser.value && role.value && hasActiveSession()))
  const displayName = computed(() => {
    if (currentUser.value) {
      return `${currentUser.value.firstName} ${currentUser.value.lastName}`.trim() || currentUser.value.email
    }
    return ''
  })
  /** Doctors only ever see their own appointments. */
  const visibleAppointments = computed(() =>
    role.value === 'Doctor' ? appointments.value.filter((a) => a.doctorId === selectedDoctorId.value) : appointments.value
  )

  const doctorById = (id: string) => doctors.value.find((d) => d.id === id)
  const patientById = (id: string) => patients.value.find((p) => p.id === id)
  const recordLabel = (id: string) => `${patientById(id)?.name ?? 'Unknown'} · ${id}`

  // ---------- feedback ----------
  function dismiss(id: string) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }
  function notify(type: Toast['type'], message: string) {
    const id = uid('T')
    toasts.value.push({ id, type, message })
    if (import.meta.client) setTimeout(() => dismiss(id), 4500)
  }
  function logAudit(action: string, record: string) {
    audits.value.unshift({ id: uid('L'), time: nowTime(), actor: displayName.value || 'System', action, record })
  }

  // ---------- session ----------
  function clearExpiryTimer() {
    if (expiryTimer) {
      clearTimeout(expiryTimer)
      expiryTimer = null
    }
  }

  function scheduleExpiry(expiresInSeconds: number) {
    clearExpiryTimer()
    sessionExpiresAt.value = getTokenExpiresAt()
    if (import.meta.client) {
      expiryTimer = setTimeout(() => {
        logout()
        notify('error', 'Your 15-minute session expired. Please sign in again.')
        navigateTo('/login')
      }, Math.max(1000, expiresInSeconds * 1000))
    }
  }

  registerUnauthorizedHandler(() => {
    if (currentUser.value || role.value) {
      logout()
      notify('error', 'Your session has expired. Please sign in again.')
      if (import.meta.client) navigateTo('/login')
    }
  })

  async function login(email: string, password: string): Promise<Result> {
    const normalizedEmail = email.trim().toLowerCase()
    if (!EMAIL_RE.test(normalizedEmail)) return fail('Enter a valid email address.')
    if (!password || password.length > 128) return fail('Enter your password.')

    const api = useClinicApi()
    try {
      const res = await api.auth.login(normalizedEmail, password)
      setSessionToken(res.accessToken, res.expiresIn)
      const verifiedUser = await api.auth.me()
      currentUser.value = verifiedUser
      role.value = ROLE_MAP[verifiedUser.role]
      userEmail.value = verifiedUser.email
      scheduleExpiry(res.expiresIn)
      return ok('Signed in.')
    } catch (err) {
      clearSessionToken()
      currentUser.value = null
      role.value = null
      userEmail.value = ''
      sessionExpiresAt.value = null
      if (err instanceof ApiError) return fail(err.message)
      return fail('Unable to sign in. Please try again.')
    }
  }

  async function refreshProfile(): Promise<Result> {
    if (!hasActiveSession()) {
      logout()
      return fail('Session expired. Please sign in again.')
    }
    try {
      const verifiedUser = await useClinicApi().auth.me()
      currentUser.value = verifiedUser
      role.value = ROLE_MAP[verifiedUser.role]
      userEmail.value = verifiedUser.email
      const expiresAt = getTokenExpiresAt()
      if (expiresAt) {
        const remainingSeconds = Math.max(1, Math.floor((expiresAt - Date.now()) / 1000))
        scheduleExpiry(remainingSeconds)
      }
      return ok('Session verified.')
    } catch (err) {
      logout()
      if (err instanceof ApiError) return fail(err.message)
      return fail('Unable to verify session.')
    }
  }

  async function restoreSession(): Promise<boolean> {
    if (isAuthenticated.value) return true
    if (!hasActiveSession()) return false
    const res = await refreshProfile()
    return res.ok
  }

  function logout() {
    clearExpiryTimer()
    clearSessionToken()
    currentUser.value = null
    role.value = null
    userEmail.value = ''
    sessionExpiresAt.value = null
    closeBooking()
    useLiveClinicStore().clearAll()
  }

  // ---------- scheduling ----------
  function hasOffice(doctorId: string, date: string): boolean {
    const d = doctorById(doctorId)
    if (!d) return false
    return d.workDays.includes(fromISO(date).getDay()) && !d.leaveDates.includes(date)
  }

  function isBooked(doctorId: string, date: string, time: string, ignoreId?: string): boolean {
    return appointments.value.some(
      (a) => a.id !== ignoreId && a.doctorId === doctorId && a.date === date && a.time === time && a.status !== 'Cancelled'
    )
  }

  /** available (white ✓) · booked (gray) · no-office (hatched gray) */
  function slotState(doctorId: string, date: string, time: string): SlotState {
    const d = doctorById(doctorId)
    if (!d || !date || !hasOffice(doctorId, date)) return 'no-office'
    const m = toMinutes(time)
    if (m < toMinutes(d.shiftStart) || m >= toMinutes(d.shiftEnd)) return 'no-office'
    return isBooked(doctorId, date, time) ? 'booked' : 'available'
  }

  function dateStatus(doctorId: string, date: string): DateStatus {
    if (date < today) return 'past'
    const states = SLOT_TIMES.map((t) => slotState(doctorId, date, t))
    if (states.every((s) => s === 'no-office')) return 'no-office'
    return states.includes('available') ? 'available' : 'full'
  }

  function appointmentsOn(date: string): Appointment[] {
    return visibleAppointments.value
      .filter((a) => a.date === date)
      .sort((a, b) => toMinutes(a.time) - toMinutes(b.time))
  }

  function openBooking(preset: BookingPreset | null = null) {
    booking.value = { open: true, preset }
  }
  function closeBooking() {
    booking.value = { open: false, preset: null }
  }

  /** Central duplicate validation: doctor + department + date + time. */
  function addAppointment(p: NewAppointment): Result {
    if (!p.patientId || !p.doctorId || !p.specialty || !p.date || !p.time) return fail('Complete all required fields before saving.')
    const patient = patientById(p.patientId)
    const doctor = doctorById(p.doctorId)
    if (!patient || !doctor) return fail('The selected patient or doctor could not be found.')
    if (doctor.specialty !== p.specialty) return fail('This doctor does not belong to the selected department.')
    if (p.date < today) return fail('Appointments cannot be booked in the past.')
    if (slotState(p.doctorId, p.date, p.time) === 'no-office') return fail('The doctor has no office at that date and time. Please choose another slot.')
    const conflict = appointments.value.some(
      (a) => a.doctorId === p.doctorId && a.specialty === p.specialty && a.date === p.date && a.time === p.time && a.status !== 'Cancelled'
    )
    if (conflict) return fail('This doctor already has an appointment in the same department at this date and time. Please choose another slot.')
    appointments.value.push({
      id: uid('A'), patientId: patient.id, patientName: patient.name, doctorId: doctor.id, specialty: p.specialty,
      date: p.date, time: p.time, status: p.status ?? 'Confirmed', purpose: p.purpose || 'Consultation'
    })
    logAudit('Created appointment', recordLabel(patient.id))
    notify('success', `Appointment booked for ${patient.name} with ${doctor.name}.`)
    return ok('Appointment booked.')
  }

  function setAppointmentStatus(id: string, status: AppointmentStatus): Result {
    const a = appointments.value.find((x) => x.id === id)
    if (!a) return fail('Appointment not found.')
    a.status = status
    logAudit('Updated appointment status', recordLabel(a.patientId))
    notify('success', `${a.patientName}’s appointment is now ${status}.`)
    return ok('Status updated.')
  }

  // ---------- patients ----------
  function validatePatient(f: PatientForm, ignoreId?: string): string {
    const name = f.name.trim()
    if (name.length < 2) return 'Enter the patient’s full name.'
    const age = Number(f.age)
    if (String(f.age).trim() === '' || !Number.isInteger(age) || age < 0 || age > 120) return 'Age must be a whole number from 0 to 120.'
    if (!f.gender) return 'Select a gender option.'
    const phone = f.phone.replace(/[\s-]/g, '')
    if (!PHONE_RE.test(phone)) return 'Enter a valid mobile number, such as 0912 345 6789.'
    const current = ignoreId ? patientById(ignoreId)?.photo ?? null : null
    if (f.photo && f.photo !== current && !f.consent) return 'Confirm that the patient agreed to have their photo recorded.'
    const dup = patients.value.find((p) => p.id !== ignoreId && p.name.toLowerCase() === name.toLowerCase() && p.phone.replace(/[\s-]/g, '') === phone)
    if (dup) return `A patient with the same name and phone number already exists (${dup.id}).`
    return ''
  }

  function addPatient(f: PatientForm): Result {
    const err = validatePatient(f)
    if (err) return fail(err)
    const next = Math.max(0, ...patients.value.map((p) => parseInt(p.id.slice(1), 10))) + 1
    const patient: Patient = {
      id: `P${String(next).padStart(3, '0')}`, name: f.name.trim(), age: Number(f.age), gender: f.gender as Patient['gender'],
      phone: f.phone.trim(), lastVisit: null, recordStatus: 'Up to date', photo: f.photo ?? null
    }
    patients.value.push(patient)
    records.value[patient.id] = { history: [], notes: [], prescriptions: [] }
    logAudit('Registered new patient', recordLabel(patient.id))
    notify('success', `${patient.name} was registered as ${patient.id}.`)
    return ok(patient.id)
  }

  function updatePatient(id: string, f: PatientForm): Result {
    const p = patientById(id)
    if (!p) return fail('Patient not found.')
    const err = validatePatient(f, id)
    if (err) return fail(err)
    Object.assign(p, { name: f.name.trim(), age: Number(f.age), gender: f.gender, phone: f.phone.trim(), photo: f.photo ?? null })
    appointments.value.forEach((a) => { if (a.patientId === id) a.patientName = p.name })
    logAudit('Updated patient details', recordLabel(id))
    notify('success', `${p.name}’s details were updated.`)
    return ok('Updated.')
  }

  function logPatientView(id: string) {
    logAudit('Viewed patient record', recordLabel(id))
  }

  // ---------- staff & specialties ----------
  function validateStaff(f: StaffForm, ignoreId?: string): string {
    if (f.name.trim().length < 2) return 'Enter the staff member’s full name.'
    if (!EMAIL_RE.test(f.email.trim())) return 'Enter a valid email address.'
    if (staff.value.some((s) => s.id !== ignoreId && s.email.toLowerCase() === f.email.trim().toLowerCase())) return 'Another account already uses this email address.'
    return ''
  }
  function addStaff(f: StaffForm): Result {
    const err = validateStaff(f)
    if (err) return fail(err)
    const next = Math.max(0, ...staff.value.map((s) => parseInt(s.id.slice(3), 10))) + 1
    const acct: StaffAccount = { id: `ST-${String(next).padStart(3, '0')}`, name: f.name.trim(), email: f.email.trim(), role: f.role, status: f.status }
    staff.value.push(acct)
    logAudit('Created staff account', `${acct.name} · ${acct.id}`)
    notify('success', `Staff account ${acct.id} was created.`)
    return ok(acct.id)
  }
  function updateStaff(id: string, f: StaffForm): Result {
    const s = staff.value.find((x) => x.id === id)
    if (!s) return fail('Staff account not found.')
    const err = validateStaff(f, id)
    if (err) return fail(err)
    Object.assign(s, { name: f.name.trim(), email: f.email.trim(), role: f.role, status: f.status })
    logAudit('Updated staff account', `${s.name} · ${s.id}`)
    notify('success', `Staff account ${s.id} was updated.`)
    return ok('Updated.')
  }

  function validateSpecialty(name: string, count: number | string, ignoreId?: string): string {
    if (name.trim().length < 2) return 'Enter a department name.'
    if (specialties.value.some((s) => s.id !== ignoreId && s.name.toLowerCase() === name.trim().toLowerCase())) return 'This department already exists.'
    const n = Number(count)
    if (String(count).trim() === '' || !Number.isInteger(n) || n < 0 || n > 50) return 'Doctor count must be a whole number from 0 to 50.'
    return ''
  }
  function addSpecialty(name: string): Result {
    const err = validateSpecialty(name, 0)
    if (err) return fail(err)
    specialties.value.push({ id: uid('S'), name: name.trim(), doctorCount: 0 })
    logAudit('Created specialty', name.trim())
    notify('success', `${name.trim()} was added to the departments.`)
    return ok('Added.')
  }
  function updateSpecialty(id: string, name: string, count: number | string): Result {
    const s = specialties.value.find((x) => x.id === id)
    if (!s) return fail('Department not found.')
    const err = validateSpecialty(name, count, id)
    if (err) return fail(err)
    const old = s.name
    s.name = name.trim()
    s.doctorCount = Number(count)
    if (old !== s.name) {
      doctors.value.forEach((d) => { if (d.specialty === old) d.specialty = s.name })
      appointments.value.forEach((a) => { if (a.specialty === old) a.specialty = s.name })
    }
    logAudit('Updated specialty', s.name)
    notify('success', `${s.name} was updated.`)
    return ok('Updated.')
  }

  // ---------- medical records (append-only, never silently overwritten) ----------
  function ensureRecord(patientId: string): MedicalRecord {
    if (!records.value[patientId]) records.value[patientId] = { history: [], notes: [], prescriptions: [] }
    return records.value[patientId]
  }
  function saveNote(patientId: string, text: string): Result {
    if (text.trim().length < 5) return fail('Clinical notes need at least 5 characters.')
    ensureRecord(patientId).notes.unshift({ id: uid('N'), doctorName: displayName.value, at: nowStamp(), text: text.trim() })
    logAudit('Saved clinical notes', recordLabel(patientId))
    notify('success', 'Clinical notes were saved to the patient record.')
    return ok('Saved.')
  }
  function addPrescription(patientId: string, medication: string, dosage: string, instructions: string): Result {
    if (!medication.trim() || !dosage.trim()) return fail('Enter the medication and its dosage.')
    ensureRecord(patientId).prescriptions.unshift({
      id: uid('R'), medication: medication.trim(), dosage: dosage.trim(), instructions: instructions.trim() || 'As directed',
      doctorName: displayName.value, at: nowStamp(), active: true
    })
    logAudit('Added prescription', recordLabel(patientId))
    notify('success', `${medication.trim()} was added to the prescriptions.`)
    return ok('Added.')
  }

  return {
    today, currentUser, role, userEmail, sessionExpiresAt, doctors, patients, appointments, staff, specialties, audits, records, selectedDoctorId, booking, toasts,
    selectedDoctor, isAuthenticated, displayName, visibleAppointments,
    doctorById, patientById, hasOffice, slotState, dateStatus, appointmentsOn,
    notify, dismiss, login, refreshProfile, restoreSession, logout, openBooking, closeBooking, addAppointment, setAppointmentStatus,
    addPatient, updatePatient, logPatientView, addStaff, updateStaff, addSpecialty, updateSpecialty,
    ensureRecord, saveNote, addPrescription
  }
})
