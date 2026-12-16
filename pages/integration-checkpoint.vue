<script setup lang="ts">
import { Activity, CalendarDays, CheckCircle2, RefreshCw, ShieldCheck, Stethoscope, Users } from '@lucide/vue'
import { ApiError, useClinicApi } from '~/services/clinic-api'
import { useClinicStore } from '~/stores/clinic'
import type {
  AnalyticsOverview, AppointmentStatusReport, DoctorWorkloadReport, SpecialtyDemandReport
} from '~/types/clinic'

const store = useClinicStore()
const verifying = ref(false)
const statusNote = ref('')
const analyticsError = ref('')

const overview = ref<AnalyticsOverview | null>(null)
const statusSummary = ref<AppointmentStatusReport[]>([])
const workload = ref<DoctorWorkloadReport[]>([])
const specialtyDemand = ref<SpecialtyDemandReport[]>([])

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
  try {
    const api = useClinicApi()
    const [ov, ss, dw, sd] = await Promise.all([
      api.analytics.overview(),
      api.analytics.statusSummary(),
      api.analytics.doctorsWorkload(),
      api.analytics.specialtiesDemand()
    ])
    overview.value = ov
    statusSummary.value = ss
    workload.value = dw
    specialtyDemand.value = sd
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
      eyebrow="CLINIQ · LIVE WORKSPACE"
      :title="`Authenticated as ${store.displayName}`"
      subtitle="Connected to NestJS backend using an in-memory 15-minute JWT."
    >
      <template #actions>
        <button type="button" class="btn btn-primary" :disabled="verifying" @click="reverify">
          <RefreshCw :size="16" aria-hidden="true" />
          {{ verifying ? 'Verifying...' : 'Verify /auth/me' }}
        </button>
      </template>
    </PageHeader>

    <div class="stat-grid">
      <article class="stat tone-mint">
        <span class="stat-icon"><ShieldCheck :size="20" aria-hidden="true" /></span>
        <strong class="stat-value">{{ store.role }}</strong>
        <span class="stat-label">Backend-verified role</span>
        <small>User ID #{{ store.currentUser?.userId }} · {{ store.userEmail }}</small>
      </article>

      <article class="stat tone-sky">
        <span class="stat-icon"><CheckCircle2 :size="20" aria-hidden="true" /></span>
        <strong class="stat-value">15-Min JWT</strong>
        <span class="stat-label">Tab-scoped session</span>
        <small>Expires at {{ expiresLabel }} (900s TTL)</small>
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
            <p class="muted">GET /analytics/appointments/status-summary</p>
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
            <p class="muted">GET /analytics/doctors/workload</p>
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
            <p class="muted">GET /analytics/specialties/demand</p>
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
    </div>

    <section class="card" style="margin-top: 1rem;">
      <header class="card-head">
        <div>
          <h2>Security Controls Active</h2>
          <p class="muted">
            Backend-first integration is active. Your 15-minute JWT is validated against <code>GET /auth/me</code> on reload and clears automatically on expiry, sign-out, or tab close.
          </p>
        </div>
      </header>
      <ul style="padding-left: 1.25rem; line-height: 1.7;">
        <li>Authentication uses <code>POST /auth/login</code> and <code>GET /auth/me</code> only.</li>
        <li>Manual role selection and client-side role switching are disabled.</li>
        <li>Routes are strictly gated by backend role; staff-account CRUD remains disabled per backend scope.</li>
      </ul>
    </section>
  </div>
</template>
