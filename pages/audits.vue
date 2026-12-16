<script setup lang="ts">
import { RefreshCw, Search } from '@lucide/vue'
import { ApiError, useClinicApi } from '~/services/clinic-api'

interface AuditRow {
  audit_log_id?: number | string
  actor_user_id?: number | null
  event_type?: string
  outcome?: string
  resource_type?: string | null
  resource_id?: string | null
  occurred_at?: string
}

const events = ref<AuditRow[]>([])
const securityEvents = ref<AuditRow[]>([])
const appointmentIdInput = ref('')
const historyResult = ref<Record<string, unknown> | null>(null)
const loading = ref(false)
const error = ref('')
const secRange = reactive({
  from: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
  to: new Date().toISOString().slice(0, 10)
})

function formatTime(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-US')
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const api = useClinicApi()
    const [ev, sec] = await Promise.all([
      api.audit.events(50, 0),
      api.audit.securityEvents(secRange.from, secRange.to)
    ])
    events.value = (Array.isArray(ev) ? ev : []) as AuditRow[]
    securityEvents.value = (Array.isArray(sec) ? sec : []) as AuditRow[]
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to load audit logs.'
  } finally {
    loading.value = false
  }
}

async function lookupHistory() {
  const id = Number(appointmentIdInput.value)
  if (!Number.isSafeInteger(id) || id <= 0) {
    error.value = 'Enter a valid positive appointment ID.'
    return
  }
  error.value = ''
  historyResult.value = null
  try {
    historyResult.value = (await useClinicApi().audit.appointmentHistory(id)) as Record<string, unknown>
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Unable to load appointment history.'
  }
}

onMounted(load)
</script>

<template>
  <div>
    <PageHeader
      eyebrow="ACCOUNTABILITY"
      title="Audit & Security Logs"
      subtitle="Administrator audit trail, appointment lifecycle history, and security monitoring."
    >
      <template #actions>
        <button type="button" class="btn btn-ghost" :disabled="loading" @click="load">
          <RefreshCw :size="16" aria-hidden="true" /> Refresh
        </button>
      </template>
    </PageHeader>

    <p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>

    <section class="card" style="margin-bottom: 1rem;">
      <header class="card-head">
        <div>
          <h2>Appointment Lifecycle History</h2>
          <p class="muted">Trace status transitions and clinical milestones for any appointment</p>
        </div>
      </header>
      <form style="display: flex; gap: 0.5rem; flex-wrap: wrap;" @submit.prevent="lookupHistory">
        <input v-model="appointmentIdInput" class="input" style="max-width: 220px;" type="number" min="1" placeholder="Appointment ID" />
        <button type="submit" class="btn btn-primary">
          <Search :size="16" aria-hidden="true" /> Lookup history
        </button>
      </form>
      <pre v-if="historyResult" style="margin-top: 0.75rem; overflow: auto; font-size: 0.85rem;">{{ JSON.stringify(historyResult, null, 2) }}</pre>
    </section>

    <section class="card" style="margin-bottom: 1rem;">
      <header class="card-head">
        <div>
          <h2>Recent Audit Events ({{ events.length }})</h2>
          <p class="muted">Latest clinic and administrative activity</p>
        </div>
      </header>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th>Time</th>
              <th>Actor</th>
              <th>Event</th>
              <th>Outcome</th>
              <th>Resource</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(e, i) in events" :key="e.audit_log_id ?? i">
              <td>{{ formatTime(e.occurred_at) }}</td>
              <td>{{ e.actor_user_id ? `User #${e.actor_user_id}` : 'Anonymous' }}</td>
              <td><code>{{ e.event_type }}</code></td>
              <td><span class="badge">{{ e.outcome }}</span></td>
              <td>{{ e.resource_type ? `${e.resource_type} #${e.resource_id ?? ''}` : '—' }}</td>
            </tr>
            <tr v-if="!loading && events.length === 0">
              <td colspan="5" class="muted center">No audit events recorded.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2>Security Events ({{ securityEvents.length }})</h2>
          <p class="muted">Authentication and security activity ({{ secRange.from }} to {{ secRange.to }})</p>
        </div>
      </header>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th>Time</th>
              <th>Actor</th>
              <th>Event</th>
              <th>Outcome</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(e, i) in securityEvents" :key="e.audit_log_id ?? i">
              <td>{{ formatTime(e.occurred_at) }}</td>
              <td>{{ e.actor_user_id ? `User #${e.actor_user_id}` : 'Anonymous' }}</td>
              <td><code>{{ e.event_type }}</code></td>
              <td><span class="badge">{{ e.outcome }}</span></td>
            </tr>
            <tr v-if="!loading && securityEvents.length === 0">
              <td colspan="4" class="muted center">No security events recorded.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
