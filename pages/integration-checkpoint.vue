<script setup lang="ts">
import { CheckCircle2, RefreshCw, ShieldCheck } from '@lucide/vue'
import { useClinicStore } from '~/stores/clinic'

const store = useClinicStore()
const verifying = ref(false)
const statusNote = ref('')

const expiresLabel = computed(() => {
  if (!store.sessionExpiresAt) return 'Unknown'
  return new Date(store.sessionExpiresAt).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit'
  })
})

async function reverify() {
  if (verifying.value) return
  verifying.value = true
  statusNote.value = ''
  try {
    const res = await store.refreshProfile()
    statusNote.value = res.ok
      ? 'Verified against GET /auth/me with in-memory Bearer JWT.'
      : res.message
  } finally {
    verifying.value = false
  }
}
</script>

<template>
  <div>
    <PageHeader
      eyebrow="PHASE 2 · CLINIC OPERATIONS"
      :title="`Authenticated as ${store.displayName}`"
      subtitle="Connected to NestJS /auth and /clinic endpoints using an in-memory JWT. Unmigrated prototype screens remain locked."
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
        <strong class="stat-value">In-Memory</strong>
        <span class="stat-label">JWT storage policy</span>
        <small>Expires at {{ expiresLabel }} (15-min TTL)</small>
      </article>
    </div>

    <section class="card" style="margin-top: 1rem;">
      <header class="card-head">
        <div>
          <h2>Phase 1 Security Controls Active</h2>
          <p class="muted">
            Backend-first integration is active. Refreshing the browser clears the in-memory token and requires signing in again.
          </p>
        </div>
      </header>
      <p v-if="statusNote" class="notice notice-ok" role="status">{{ statusNote }}</p>
      <ul style="padding-left: 1.25rem; line-height: 1.7;">
        <li>Authentication uses <code>POST /auth/login</code> and <code>GET /auth/me</code> only.</li>
        <li>Manual role selection and client-side role switching have been removed.</li>
        <li>Phase 2 live routes (<code>/appointments</code>, <code>/patients</code>, <code>/doctors</code>, <code>/schedules</code>, <code>/specialties</code>) are unlocked strictly by backend role.</li>
        <li>Unmigrated prototype routes (<code>/</code>, <code>/staff</code>, <code>/records</code>, <code>/audits</code>) remain blocked until Phase 3.</li>
      </ul>
    </section>
  </div>
</template>
