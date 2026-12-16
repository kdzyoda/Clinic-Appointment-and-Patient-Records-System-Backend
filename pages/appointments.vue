<script setup lang="ts">
import { CalendarOff, Plus, Search } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'
import type { AppointmentStatus, CellInfo } from '~/types/clinic'
import { formatShort, initialsOf, toMinutes } from '~/utils/schedule'

const store = useClinicStore()
const STATUSES: AppointmentStatus[] = ['Confirmed', 'Pending', 'Completed', 'Cancelled']
const q = ref('')
const selected = ref(store.today)
const statusFilter = ref('All')
const isDoctor = computed(() => store.role === 'Doctor')

/** Number of active visits per date, drawn on the calendar for every day of the month. */
const countByDate = computed(() => {
  const m = new Map<string, number>()
  store.visibleAppointments.forEach((a) => { if (a.status !== 'Cancelled') m.set(a.date, (m.get(a.date) ?? 0) + 1) })
  return m
})
function info(iso: string): CellInfo {
  const n = countByDate.value.get(iso) ?? 0
  if (n) return { status: 'busy', count: n, label: `${n} ${n === 1 ? 'visit' : 'visits'}` }
  const open = isDoctor.value ? store.hasOffice(store.selectedDoctorId, iso) : store.doctors.some((d) => store.hasOffice(d.id, iso))
  return open ? { status: 'none', label: 'no visits scheduled' } : { status: 'closed', label: 'no office' }
}

const rows = computed(() => {
  const term = q.value.trim().toLowerCase()
  return store.visibleAppointments
    .filter((a) => a.date === selected.value)
    .filter((a) => statusFilter.value === 'All' || a.status === statusFilter.value)
    .filter((a) => {
      if (!term) return true
      const doc = store.doctorById(a.doctorId)?.name ?? ''
      return [a.patientName, doc, a.specialty, a.status].some((v) => v.toLowerCase().includes(term))
    })
    .sort((a, b) => toMinutes(a.time) - toMinutes(b.time))
})
const doctorsAvailable = computed(() => store.doctors.filter((d) => store.hasOffice(d.id, selected.value)).length)
const heading = computed(() => (selected.value === store.today ? 'Today’s appointments' : `Appointments on ${formatShort(selected.value)}`))

function onStatus(id: string, e: Event) {
  store.setAppointmentStatus(id, (e.target as HTMLSelectElement).value as AppointmentStatus)
}
</script>

<template>
  <div>
    <PageHeader
      :eyebrow="isDoctor ? 'PERSONAL CLINICAL SCHEDULE' : 'OPERATIONS'"
      :title="isDoctor ? `${store.displayName}’s appointments` : 'Appointment scheduler'"
      :subtitle="isDoctor ? 'View assigned patients and update appointment outcomes.' : 'Pick any date on the calendar to see and manage its visits.'"
    >
      <template v-if="!isDoctor" #actions>
        <button type="button" class="btn btn-primary" @click="store.openBooking()"><Plus :size="16" aria-hidden="true" /> New appointment</button>
      </template>
    </PageHeader>

    <div class="appt-grid">
      <MonthCalendar v-model:date="selected" :info="info">
        <template #legend>
          <ul class="legend" aria-label="Calendar legend">
            <li><span class="swatch sw-busy">2</span> Visits scheduled</li>
            <li><span class="swatch sw-closed"><CalendarOff :size="10" /></span> No office</li>
          </ul>
        </template>
      </MonthCalendar>

      <section class="card">
        <header class="card-head">
          <div><h2>{{ heading }}</h2><p class="muted">{{ rows.length }} scheduled {{ rows.length === 1 ? 'visit' : 'visits' }}</p></div>
          <span class="tag">{{ doctorsAvailable }} {{ doctorsAvailable === 1 ? 'doctor' : 'doctors' }} available</span>
        </header>
        <div class="toolbar">
          <label class="search">
            <Search :size="16" aria-hidden="true" />
            <input v-model="q" type="search" placeholder="Search patient, doctor, specialty or status…" aria-label="Search appointments" />
          </label>
          <label class="chip chip-select">
            <span>Status</span>
            <select v-model="statusFilter" aria-label="Filter by status"><option>All</option><option v-for="s in STATUSES" :key="s">{{ s }}</option></select>
          </label>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Time</th><th>Patient</th><th>Doctor</th><th>Specialty</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              <tr v-for="a in rows" :key="a.id">
                <td>{{ a.time }}</td>
                <td><span class="person"><PatientAvatar :name="a.patientName" :photo="store.patientById(a.patientId)?.photo" />{{ a.patientName }}</span></td>
                <td>{{ store.doctorById(a.doctorId)?.name }}</td>
                <td>{{ a.specialty }}</td>
                <td><StatusBadge :status="a.status" /></td>
                <td>
                  <select class="input input-sm" :value="a.status" :aria-label="`Status for ${a.patientName} at ${a.time}`" @change="onStatus(a.id, $event)">
                    <option v-for="s in STATUSES" :key="s">{{ s }}</option>
                  </select>
                </td>
              </tr>
              <tr v-if="!rows.length"><td colspan="6" class="empty">No visits on this date. Pick another day or book a new appointment.</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </div>
</template>
