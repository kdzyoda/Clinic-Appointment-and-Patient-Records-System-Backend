<script setup lang="ts">
import { Activity, CalendarDays, CheckCircle2, RefreshCw, ShieldCheck, Stethoscope, Users } from '@lucide/vue'
import { ApiError, useClinicApi } from '~/services/clinic-api'
import { useClinicStore } from '~/stores/clinic'
import type {
  AnalyticsOverview, AppointmentStatusReport, DailyAppointmentReport, DoctorWorkloadReport,
  MonthlyAppointmentReport, PatientRegistrationReport, SpecialtyDemandReport
} from '~/types/clinic'

const store = useClinicStore()
const verifying = ref(false)
const statusNote = ref('')
const analyticsError = ref('')

const overview = ref<AnalyticsOverview | null>(null)
const statusSummary = ref<AppointmentStatusReport[]>([])
const workload = ref<DoctorWorkloadReport[]>([])
const specialtyDemand = ref<SpecialtyDemandReport[]>([])
const dailyReports = ref<DailyAppointmentReport[]>([])
const monthlyReports = ref<MonthlyAppointmentReport[]>([])
const patientTrends = ref<PatientRegistrationReport[]>([])

const dateRange = reactive({
  from: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
  to: new Date().toISOString().slice(0, 10)
})

const isAdmin = computed(() => store.role === 'Admin')

const expiresLabel = computed(() => {
  if (!store.sessionExpiresAt) return 'Unknown'
  return new Date(store.sessionExpiresAt).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit'
  })
})

async function loadAdminAnalytics() {
  if (!isAdmin.value) return
  analyticsError.value = ''
  const monthFrom = `${dateRange.from.slice(0, 7)}-01`
  const monthTo = `${dateRange.to.slice(0, 7)}-01`
  try {
    const api = useClinicApi()
    const [ov, ss, dw, sd, dr, mr, pt] = await Promise.all([
      api.analytics.overview(),
      api.analytics.statusSummary(),
      api.analytics.doctorsWorkload(),
      api.analytics.specialtiesDemand(),
      api.analytics.daily(dateRange.from, dateRange.to),
      api.analytics.monthly(monthFrom, monthTo),
      api.analytics.patientRegistrationTrends(dateRange.from, dateRange.to)
    ])
    overview.value = ov
    statusSummary.value = ss
    workload.value = dw
    specialtyDemand.value = sd
    dailyReports.value = dr
    monthlyReports.value = mr
    patientTrends.value = pt
  } catch (err) {
    analyticsError.value = err instanceof ApiError ? err.message : 'Unable to load analytics.'
  }
}

async function reverify() {
  if (verifying.value) return
  verifying.value = true
  statusNote.value = ''
  try {
    const res = await store.refreshProfile()
    statusNote.value = res.ok
      ? 'Verified against GET /auth/me with in-memory Bearer JWT.'
      : res.message
    if (res.ok && isAdmin.value) await loadAdminAnalytics()
  } finally {
    verifying.value = false
  }
}

onMounted(loadAdminAnalytics)
</script>

<template>
  <div>
    <PageHeader
      eyebrow="CLINIC OVERVIEW"
      :title="`Welcome, ${store.displayName}`"
      subtitle="Live clinic operations, schedule overview, and role workspace."
    >
      <template #actions>
        <button type="button" class="btn btn-primary" :disabled="verifying" @click="reverify">
          <RefreshCw :size="16" aria-hidden="true" />
          {{ verifying ? 'Refreshing...' : 'Refresh Overview' }}
        </button>
      </template>
    </PageHeader>

    <div class="stat-grid">
      <article class="stat tone-mint">
        <span class="stat-icon"><ShieldCheck :size="20" aria-hidden="true" /></span>
        <strong class="stat-value">{{ store.role }}</strong>
        <span class="stat-label">Active Role</span>
        <small>{{ store.userEmail }}</small>
      </article>

      <article class="stat tone-sky">
        <span class="stat-icon"><CheckCircle2 :size="20" aria-hidden="true" /></span>
        <strong class="stat-value">Active</strong>
        <span class="stat-label">Workspace Session</span>
        <small>Auto-expires at {{ expiresLabel }}</small>
      </article>

      <template v-if="isAdmin && overview">
        <article class="stat tone-coral">
          <span class="stat-icon"><CalendarDays :size="20" aria-hidden="true" /></span>
          <strong class="stat-value">{{ overview.totalAppointments }}</strong>
          <span class="stat-label">Total Appointments</span>
          <small>{{ overview.completedAppointments }} completed</small>
        </article>
        <article class="stat tone-gold">
          <span class="stat-icon"><Users :size="20" aria-hidden="true" /></span>
          <strong class="stat-value">{{ overview.registeredPatients }}</strong>
          <span class="stat-label">Registered Patients</span>
          <small>{{ overview.activeDoctors }} active doctors</small>
        </article>
      </template>
    </div>

    <p v-if="statusNote" class="notice notice-ok" role="status">{{ statusNote }}</p>
    <p v-if="analyticsError" class="notice notice-error" role="alert">{{ analyticsError }}</p>

    <div v-if="isAdmin" class="stack" style="gap: 1rem; margin-top: 1rem;">
      <section class="card">
        <header class="card-head">
          <div>
            <h2><Activity :size="16" aria-hidden="true" /> Appointment Status Summary</h2>
            <p class="muted">Distribution across current appointment lifecycle stages</p>
          </div>
        </header>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Status</th><th>Code</th><th>Total</th></tr></thead>
            <tbody>
              <tr v-for="s in statusSummary" :key="s.status_id">
                <td><strong>{{ s.status_name }}</strong></td>
                <td><code>{{ s.status_code }}</code></td>
                <td>{{ s.total_appointments }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <h2><Stethoscope :size="16" aria-hidden="true" /> Doctor Workload</h2>
            <p class="muted">Appointment volume and completion breakdown by physician</p>
          </div>
        </header>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Doctor</th><th>Specialty</th><th>Total</th><th>Completed</th><th>Cancelled</th><th>No-show</th></tr></thead>
            <tbody>
              <tr v-for="d in workload" :key="d.doctor_id">
                <td><strong>{{ d.doctor_name }}</strong></td>
                <td>{{ d.specialty_name }}</td>
                <td>{{ d.total_appointments }}</td>
                <td>{{ d.completed_appointments }}</td>
                <td>{{ d.cancelled_appointments }}</td>
                <td>{{ d.no_show_appointments }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <h2>Specialty Demand</h2>
            <p class="muted">Demand and completion metrics across medical specialties</p>
          </div>
        </header>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Specialty</th><th>Active Doctors</th><th>Total Appointments</th><th>Completed</th></tr></thead>
            <tbody>
              <tr v-for="sp in specialtyDemand" :key="sp.specialty_id">
                <td><strong>{{ sp.specialty_name }}</strong></td>
                <td>{{ sp.active_doctors }}</td>
                <td>{{ sp.total_appointments }}</td>
                <td>{{ sp.completed_appointments }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <h2>Date-Range Trends</h2>
            <p class="muted">Daily, monthly, and patient registration activity</p>
          </div>
          <form style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;" @submit.prevent="loadAdminAnalytics">
            <input v-model="dateRange.from" class="input" type="date" required />
            <input v-model="dateRange.to" class="input" type="date" required />
            <button type="submit" class="btn btn-ghost">Apply range</button>
          </form>
        </header>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem;">
          <div>
            <h3>Daily Appointments ({{ dailyReports.length }})</h3>
            <ul class="muted small" style="padding-left: 1.1rem; line-height: 1.6;">
              <li v-for="d in dailyReports" :key="d.appointment_date">
                {{ String(d.appointment_date).slice(0, 10) }}: {{ d.total_appointments }} total ({{ d.completed }} completed)
              </li>
              <li v-if="dailyReports.length === 0">No appointments in range.</li>
            </ul>
          </div>
          <div>
            <h3>Monthly Appointments ({{ monthlyReports.length }})</h3>
            <ul class="muted small" style="padding-left: 1.1rem; line-height: 1.6;">
              <li v-for="m in monthlyReports" :key="m.appointment_month">
                {{ String(m.appointment_month).slice(0, 7) }}: {{ m.total_appointments }} total ({{ m.completed }} completed)
              </li>
              <li v-if="monthlyReports.length === 0">No monthly data in range.</li>
            </ul>
          </div>
          <div>
            <h3>Patient Registrations ({{ patientTrends.length }})</h3>
            <ul class="muted small" style="padding-left: 1.1rem; line-height: 1.6;">
              <li v-for="p in patientTrends" :key="p.registration_date">
                {{ String(p.registration_date).slice(0, 10) }}: {{ p.registered_patients }} registered
              </li>
              <li v-if="patientTrends.length === 0">No registrations in range.</li>
            </ul>
          </div>
        </div>
      </section>
    </div>

    <section class="card" style="margin-top: 1rem;">
      <header class="card-head">
        <div>
          <h2>Quick Workspace Access</h2>
          <p class="muted">
            Jump directly to your primary clinic workflows. Your session automatically locks after 15 minutes of inactivity or when closing this tab.
          </p>
        </div>
      </header>
      <div style="display: flex; gap: 0.75rem; flex-wrap: wrap;">
        <NuxtLink v-if="store.role === 'Receptionist' || store.role === 'Doctor'" to="/appointments" class="btn btn-primary">
          Open Appointments
        </NuxtLink>
        <NuxtLink v-if="store.role === 'Receptionist'" to="/patients" class="btn btn-ghost">
          Patient Registry
        </NuxtLink>
        <NuxtLink v-if="store.role === 'Doctor'" to="/records" class="btn btn-ghost">
          Medical Records &amp; Rx
        </NuxtLink>
        <NuxtLink v-if="isAdmin" to="/audits" class="btn btn-primary">
          Audit &amp; Security Logs
        </NuxtLink>
        <NuxtLink to="/doctors" class="btn btn-ghost">
          Doctors Directory
        </NuxtLink>
        <NuxtLink to="/schedules" class="btn btn-ghost">
          Clinic Schedules
        </NuxtLink>
      </div>
    </section>
  </div>
</template>
