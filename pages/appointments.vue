<script setup lang="ts">
import { CalendarClock, Plus, RefreshCw } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import { useLiveClinicStore } from '~/stores/liveClinic'
import type { BackendAppointment, LifecycleAction } from '~/types/clinic'

const clinic = useClinicStore()
const live = useLiveClinicStore()
const error = ref('')
const bookOpen = ref(false)
const rescheduleTarget = ref<BackendAppointment | null>(null)
const saving = ref(false)
const statusFilter = ref<string>('all')
const searchQuery = ref('')

const isReceptionist = computed(() => clinic.role === 'Receptionist')
const isDoctor = computed(() => clinic.role === 'Doctor')

const STATUS_FILTERS = [
  { code: 'all', label: 'All' },
  { code: 'scheduled', label: 'Scheduled' },
  { code: 'checked_in', label: 'Checked In' },
  { code: 'in_progress', label: 'In Progress' },
  { code: 'completed', label: 'Completed' },
  { code: 'cancelled', label: 'Cancelled' }
]

const filteredAppointments = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return live.appointments.filter((a) => {
    if (statusFilter.value !== 'all' && a.status_code !== statusFilter.value) return false
    if (!q) return true
    return `${a.appointment_id} ${a.patient_first_name} ${a.patient_last_name} ${a.patient_number} ${a.doctor_first_name} ${a.doctor_last_name}`.toLowerCase().includes(q)
  })
})

const REASON_PRESETS = [
  'General Consultation',
  'Follow-up Check-up',
  'CBC (Complete Blood Count)',
  'Urinalysis',
  'Drug Test',
  'Annual Physical / Medical Cert'
]

const bookForm = reactive({
  patientId: 0,
  doctorId: 0,
  date: '',
  time: '09:00',
  reason: ''
})

const rescheduleForm = reactive({
  date: '',
  time: '09:00'
})

function toManilaIso(date: string, time: string): string {
  const hhmm = time.length === 5 ? `${time}:00` : time
  return `${date}T${hhmm}+08:00`
}

function formatScheduled(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

async function load() {
  error.value = ''
  const res = await live.fetchAppointments()
  if (!res.ok) error.value = res.message
}

async function openBookModal() {
  error.value = ''
  await Promise.all([live.fetchPatients(), live.fetchDoctors()])
  bookForm.patientId = live.patients[0]?.patient_id ?? 0
  bookForm.doctorId = live.doctors[0]?.doctor_id ?? 0
  bookForm.date = clinic.today
  bookForm.time = '09:00'
  bookForm.reason = ''
  bookOpen.value = true
}

async function submitBook() {
  if (saving.value || !bookForm.patientId || !bookForm.doctorId || !bookForm.date) return
  saving.value = true
  error.value = ''
  try {
    const res = await live.bookAppointment({
      patientId: bookForm.patientId,
      doctorId: bookForm.doctorId,
      scheduledAt: toManilaIso(bookForm.date, bookForm.time),
      reason: bookForm.reason.trim() || null
    })
    if (!res.ok) {
      error.value = res.message
      return
    }
    clinic.notify('success', 'Appointment booked.')
    bookOpen.value = false
  } finally {
    saving.value = false
  }
}

function openReschedule(a: BackendAppointment) {
  rescheduleTarget.value = a
  const d = new Date(a.scheduled_at)
  rescheduleForm.date = Number.isNaN(d.getTime()) ? clinic.today : d.toISOString().slice(0, 10)
  rescheduleForm.time = '09:00'
}

async function submitReschedule() {
  if (saving.value || !rescheduleTarget.value || !rescheduleForm.date) return
  saving.value = true
  error.value = ''
  try {
    const res = await live.rescheduleAppointment(
      rescheduleTarget.value.appointment_id,
      toManilaIso(rescheduleForm.date, rescheduleForm.time)
    )
    if (!res.ok) {
      error.value = res.message
      return
    }
    clinic.notify('success', 'Appointment rescheduled.')
    rescheduleTarget.value = null
  } finally {
    saving.value = false
  }
}

async function runAction(appointmentId: number, action: LifecycleAction) {
  error.value = ''
  const res = await live.transitionAppointment(appointmentId, action)
  if (!res.ok) {
    error.value = res.message
    return
  }
  clinic.notify('success', `Appointment updated (${action}).`)
}

onMounted(load)
</script>

<template>
  <div>
    <PageHeader
      eyebrow="CLINIC SCHEDULE"
      title="Appointments"
      subtitle="Manage clinic bookings, check-ins, consultations, and completion status."
    >
      <template #actions>
        <button type="button" class="btn btn-ghost" :disabled="live.loading" @click="load">
          <RefreshCw :size="16" aria-hidden="true" /> Refresh
        </button>
        <button v-if="isReceptionist" type="button" class="btn btn-primary" @click="openBookModal">
          <Plus :size="16" aria-hidden="true" /> Book appointment
        </button>
      </template>
    </PageHeader>

    <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

    <section class="card">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
        <div style="display: flex; gap: 0.35rem; flex-wrap: wrap;">
          <button
            v-for="f in STATUS_FILTERS"
            :key="f.code"
            type="button"
            class="btn"
            :class="statusFilter === f.code ? 'btn-primary' : 'btn-ghost'"
            style="padding: 0.3rem 0.65rem; font-size: 0.8rem;"
            @click="statusFilter = f.code"
          >
            {{ f.label }}
          </button>
        </div>
        <input v-model="searchQuery" class="input" style="max-width: 280px;" type="search" placeholder="Search patient, doctor, or #ID..." />
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th>ID</th>
              <th>Scheduled</th>
              <th>Patient</th>
              <th>Doctor</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in filteredAppointments" :key="a.appointment_id">
              <td>#{{ a.appointment_id }}</td>
              <td>{{ formatScheduled(a.scheduled_at) }}</td>
              <td>
                <strong>{{ a.patient_last_name }}, {{ a.patient_first_name }}</strong>
                <div class="muted small">{{ a.patient_number }}</div>
              </td>
              <td>Dr. {{ a.doctor_first_name }} {{ a.doctor_last_name }}</td>
              <td><span class="badge">{{ a.status_name }}</span></td>
              <td style="display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center;">
                <template v-if="isReceptionist">
                  <button
                    v-if="a.status_code === 'scheduled'"
                    type="button"
                    class="btn btn-primary"
                    @click="runAction(a.appointment_id, 'check-in')"
                  >
                    Check in
                  </button>
                  <button
                    v-if="a.status_code === 'scheduled' || a.status_code === 'checked_in'"
                    type="button"
                    class="btn btn-ghost"
                    @click="openReschedule(a)"
                  >
                    <CalendarClock :size="14" aria-hidden="true" /> Reschedule
                  </button>
                  <button
                    v-if="a.status_code === 'scheduled' || a.status_code === 'checked_in'"
                    type="button"
                    class="btn btn-ghost"
                    @click="runAction(a.appointment_id, 'cancel')"
                  >
                    Cancel
                  </button>
                  <span v-if="!['scheduled', 'checked_in'].includes(a.status_code)" class="muted small">
                    {{ a.status_name }}
                  </span>
                </template>
                <template v-if="isDoctor">
                  <button
                    v-if="a.status_code === 'scheduled' || a.status_code === 'checked_in'"
                    type="button"
                    class="btn btn-primary"
                    @click="runAction(a.appointment_id, 'start')"
                  >
                    Start
                  </button>
                  <NuxtLink
                    v-if="a.status_code === 'in_progress' || a.status_code === 'completed'"
                    :to="`/records?appointmentId=${a.appointment_id}`"
                    class="btn btn-primary"
                  >
                    Record &amp; Rx
                  </NuxtLink>
                  <button
                    v-if="a.status_code === 'in_progress'"
                    type="button"
                    class="btn btn-ghost"
                    @click="runAction(a.appointment_id, 'complete')"
                  >
                    Complete
                  </button>
                  <button
                    v-if="a.status_code === 'scheduled' || a.status_code === 'checked_in'"
                    type="button"
                    class="btn btn-ghost"
                    @click="runAction(a.appointment_id, 'no-show')"
                  >
                    No-show
                  </button>
                  <span v-if="a.status_code === 'cancelled' || a.status_code === 'no_show'" class="muted small">
                    {{ a.status_name }}
                  </span>
                </template>
              </td>
            </tr>
            <tr v-if="!live.loading && live.appointments.length === 0">
              <td colspan="6" class="muted center">No appointments found.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <ModalShell :open="bookOpen" title="Book Appointment" @close="bookOpen = false">
      <div v-if="live.patients.length === 0" class="stack">
        <p class="notice notice-error">No patients are registered in the database yet.</p>
        <p class="muted">A Receptionist must register a patient before booking an appointment.</p>
        <div style="display: flex; justify-content: flex-end; gap: 0.5rem;">
          <button type="button" class="btn btn-ghost" @click="bookOpen = false">Close</button>
          <NuxtLink to="/patients" class="btn btn-primary" @click="bookOpen = false">Go to Patients</NuxtLink>
        </div>
      </div>
      <form v-else class="stack" @submit.prevent="submitBook">
        <label class="field">
          <span>Patient</span>
          <select v-model.number="bookForm.patientId" class="input" required>
            <option v-for="p in live.patients" :key="p.patient_id" :value="p.patient_id">
              {{ p.last_name }}, {{ p.first_name }} ({{ p.patient_number }})
            </option>
          </select>
        </label>
        <label class="field">
          <span>Doctor</span>
          <select v-model.number="bookForm.doctorId" class="input" required>
            <option v-for="d in live.doctors" :key="d.doctor_id" :value="d.doctor_id">
              Dr. {{ d.first_name }} {{ d.last_name }} ({{ d.specialty_name }})
            </option>
          </select>
        </label>
        <label class="field">
          <span>Date</span>
          <input v-model="bookForm.date" class="input" type="date" required />
        </label>
        <label class="field">
          <span>Time (Asia/Manila)</span>
          <input v-model="bookForm.time" class="input" type="time" required />
          <small class="muted">Clinic hours: Monday – Saturday, 8:00 AM – 5:00 PM.</small>
        </label>
        <div class="field">
          <span>Visit Purpose / Test Type (quick select or type custom)</span>
          <div style="display: flex; flex-wrap: wrap; gap: 0.35rem; margin-bottom: 0.4rem;">
            <button
              v-for="preset in REASON_PRESETS"
              :key="preset"
              type="button"
              class="btn btn-ghost"
              style="padding: 0.25rem 0.6rem; font-size: 0.78rem;"
              @click="bookForm.reason = preset"
            >
              {{ preset }}
            </button>
          </div>
          <input v-model="bookForm.reason" class="input" placeholder="e.g. CBC Test, Consultation, Check-up" maxlength="1000" />
        </div>
        <div style="display: flex; justify-content: flex-end; gap: 0.5rem;">
          <button type="button" class="btn btn-ghost" @click="bookOpen = false">Cancel</button>
          <button type="submit" class="btn btn-primary" :disabled="saving">
            {{ saving ? 'Booking...' : 'Confirm booking' }}
          </button>
        </div>
      </form>
    </ModalShell>

    <ModalShell :open="Boolean(rescheduleTarget)" title="Reschedule Appointment" @close="rescheduleTarget = null">
      <form v-if="rescheduleTarget" class="stack" @submit.prevent="submitReschedule">
        <p class="muted">Appointment #{{ rescheduleTarget.appointment_id }} — {{ rescheduleTarget.patient_first_name }} {{ rescheduleTarget.patient_last_name }}</p>
        <label class="field">
          <span>New Date</span>
          <input v-model="rescheduleForm.date" class="input" type="date" required />
        </label>
        <label class="field">
          <span>New Time (Asia/Manila)</span>
          <input v-model="rescheduleForm.time" class="input" type="time" required />
          <small class="muted">Clinic hours: Monday – Saturday, 8:00 AM – 5:00 PM.</small>
        </label>
        <div style="display: flex; justify-content: flex-end; gap: 0.5rem;">
          <button type="button" class="btn btn-ghost" @click="rescheduleTarget = null">Cancel</button>
          <button type="submit" class="btn btn-primary" :disabled="saving">
            {{ saving ? 'Saving...' : 'Save new schedule' }}
          </button>
        </div>
      </form>
    </ModalShell>
  </div>
</template>
